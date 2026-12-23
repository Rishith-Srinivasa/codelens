import { afterEach, describe, expect, it, vi } from 'vitest';
import { isBinaryBuffer, getLanguageExtension } from '../data/languages';
import { analyzeCode } from '../services/llmService';
import {
  applyDiagnosticPatch,
  parseAndValidateJson,
  stripCodeFences,
  verifyDiagnosticSnippet,
} from '../services/responseParser';
import { auditResultSchema } from '../services/schemas';
import type { ProviderConfig } from '../types/codelens';

const baseConfig: ProviderConfig = {
  provider: 'openrouter',
  apiKey: 'sk-or-test',
  model: 'test/model',
  customBaseUrl: '',
  rememberOnDevice: false,
};

const mockChat = (content: string, finishReason = 'stop') =>
  new Response(
    JSON.stringify({
      choices: [{ message: { content }, finish_reason: finishReason }],
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } }
  );

afterEach(() => {
  vi.restoreAllMocks();
});

describe('JSON parsing & Zod validation', () => {
  it('strips markdown code fences safely', () => {
    const raw = '```json\n{"detectedLanguage":"Python","healthSummary":"OK","diagnostics":[]}\n```';
    expect(stripCodeFences(raw)).toBe(
      '{"detectedLanguage":"Python","healthSummary":"OK","diagnostics":[]}'
    );

    const parsed = parseAndValidateJson(raw, auditResultSchema);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(parsed.data.diagnostics).toEqual([]);
    }
  });

  it('rejects schema-invalid JSON with clear validation errors', () => {
    const parsed = parseAndValidateJson(
      JSON.stringify({
        detectedLanguage: 'Python',
        healthSummary: 'Has issue',
        diagnostics: [{ id: 'd1', severity: 'CRITICAL', title: 'Bad severity' }],
      }),
      auditResultSchema
    );
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) {
      expect(parsed.error).toMatch(/Schema validation failed/i);
    }
  });
});

describe('analyzeCode orchestration', () => {
  it('sends exact audit prompt rules and line-numbered code, allowing empty diagnostics', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      mockChat(
        JSON.stringify({
          detectedLanguage: 'Python',
          healthSummary: 'Code is valid; comment smileys are ignored.',
          diagnostics: [],
        })
      )
    );

    const res = await analyzeCode({
      mode: 'audit',
      code: '# call f(x) :)\ndef add(a, b):\n    return a + b',
      sourceLanguageId: 'auto',
      customSourceLanguage: '',
      targetLanguageId: 'java',
      customTargetLanguage: '',
      config: baseConfig,
    });

    expect(res.mode).toBe('audit');
    if (res.mode === 'audit') {
      expect(res.result.diagnostics).toEqual([]);
    }

    const body = JSON.parse(String(fetchSpy.mock.calls[0][1]?.body)) as {
      messages: Array<{ role: string; content: string }>;
    };
    const systemMsg = body.messages[0].content;
    const userMsg = body.messages[1].content;
    expect(systemMsg).toContain(
      "Report only real, verifiable problems. Don't report style preferences as errors. If the code is correct, return an empty diagnostics array. Never invent an issue. Mention uncertainty when context is missing."
    );
    expect(userMsg).toContain('1 | # call f(x) :)');
    expect(userMsg).toContain('3 |     return a + b');
  });

  it('sends RAW code WITHOUT line numbers for translation', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      mockChat(
        JSON.stringify({
          sourceLanguage: 'Python',
          targetLanguage: 'Java',
          translatedCode: 'public class Main {\n  public static void main(String[] args) {}\n}',
          notes: ['Wrapped top-level script in Main class.'],
        })
      )
    );

    const rawCode = 'def add(a, b):\n    return a + b\n';
    const res = await analyzeCode({
      mode: 'translate',
      code: rawCode,
      sourceLanguageId: 'python',
      customSourceLanguage: '',
      targetLanguageId: 'java',
      customTargetLanguage: '',
      config: baseConfig,
    });

    expect(res.mode).toBe('translate');
    const body = JSON.parse(String(fetchSpy.mock.calls[0][1]?.body)) as {
      messages: Array<{ role: string; content: string }>;
    };
    const userMsg = body.messages[1].content;
    expect(userMsg).toContain(`<USER_CODE>\n${rawCode}\n</USER_CODE>`);
    expect(userMsg).not.toContain('1 | def add');
    expect(userMsg).not.toContain('1: def add');
  });

  it('retries once on invalid JSON and succeeds on repaired response', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(mockChat('not valid json at all'))
      .mockResolvedValueOnce(
        mockChat(
          JSON.stringify({
            detectedLanguage: 'JavaScript',
            healthSummary: 'No issues.',
            diagnostics: [],
          })
        )
      );

    const res = await analyzeCode({
      mode: 'audit',
      code: 'const x = 1;',
      sourceLanguageId: 'javascript',
      customSourceLanguage: '',
      targetLanguageId: 'python',
      customTargetLanguage: '',
      config: baseConfig,
    });

    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(res.mode).toBe('audit');
    const retryBody = JSON.parse(String(fetchSpy.mock.calls[1][1]?.body)) as {
      messages: Array<{ role: string; content: string }>;
    };
    expect(retryBody.messages[1].content).toContain('Invalid JSON');
  });

  it('throws validation error when both initial and repair responses are invalid', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(mockChat('bad json 1'))
      .mockResolvedValueOnce(mockChat('bad json 2'));

    await expect(
      analyzeCode({
        mode: 'audit',
        code: 'const x = 1;',
        sourceLanguageId: 'javascript',
        customSourceLanguage: '',
        targetLanguageId: 'python',
        customTargetLanguage: '',
        config: baseConfig,
      })
    ).rejects.toMatchObject({ kind: 'validation' });
  });

  it('throws truncated error when provider reports cut-off output', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(mockChat('{"partial":', 'length'));

    await expect(
      analyzeCode({
        mode: 'translate',
        code: 'print(1)',
        sourceLanguageId: 'python',
        customSourceLanguage: '',
        targetLanguageId: 'java',
        customTargetLanguage: '',
        config: baseConfig,
      })
    ).rejects.toMatchObject({ kind: 'truncated' });
  });
});

describe('Snippet verification & Apply/Undo patch integrity', () => {
  const sampleCode = [
    'def greet(name):',
    '    if name = "world":',
    '        return "hi"',
    '    return "bye"',
  ].join('\n');

  it('applies only the matched line range and preserves surrounding indentation', () => {
    const diag = {
      lineStart: 2,
      lineEnd: 2,
      originalSnippet: '    if name = "world":',
      replacement: '    if name == "world":',
    };

    expect(verifyDiagnosticSnippet(sampleCode, diag)).toBe(true);
    const patched = applyDiagnosticPatch(sampleCode, diag);
    expect(patched).toBe(
      [
        'def greet(name):',
        '    if name == "world":',
        '        return "hi"',
        '    return "bye"',
      ].join('\n')
    );

    // Undo restores exact original string
    const undone = applyDiagnosticPatch(patched!, {
      lineStart: 2,
      lineEnd: 2,
      originalSnippet: '    if name == "world":',
      replacement: '    if name = "world":',
    });
    expect(undone).toBe(sampleCode);
  });

  it('refuses to apply when originalSnippet does not match target lines verbatim', () => {
    const mismatched = {
      lineStart: 2,
      lineEnd: 2,
      originalSnippet: 'if name = "other":',
      replacement: 'if name == "other":',
    };
    expect(verifyDiagnosticSnippet(sampleCode, mismatched)).toBe(false);
    expect(applyDiagnosticPatch(sampleCode, mismatched)).toBeNull();
  });

  it('handles out-of-bounds line ranges safely', () => {
    expect(
      verifyDiagnosticSnippet(sampleCode, {
        lineStart: 10,
        lineEnd: 12,
        originalSnippet: 'anything',
      })
    ).toBe(false);
  });
});

describe('Language extensions and binary file detection', () => {
  it('maps languages to expected download extensions', () => {
    expect(getLanguageExtension('Python')).toBe('py');
    expect(getLanguageExtension('java')).toBe('java');
    expect(getLanguageExtension('C++')).toBe('cpp');
    expect(getLanguageExtension('rust')).toBe('rs');
    expect(getLanguageExtension('unknown-lang')).toBe('txt');
  });

  it('detects binary buffers containing null bytes', () => {
    const textBytes = new TextEncoder().encode('int main() { return 0; }').buffer;
    const binBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x00, 0x01]).buffer;
    expect(isBinaryBuffer(textBytes)).toBe(false);
    expect(isBinaryBuffer(binBytes)).toBe(true);
  });
});
