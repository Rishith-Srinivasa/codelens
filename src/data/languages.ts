export interface LanguageOption {
  id: string;
  label: string;
  extension: string;
  aliases: string[];
}

export const AUTO_LANGUAGE_ID = 'auto';
export const OTHER_LANGUAGE_ID = 'other';

export const LANGUAGES: LanguageOption[] = [
  { id: 'python', label: 'Python', extension: 'py', aliases: ['py', 'python3'] },
  { id: 'javascript', label: 'JavaScript', extension: 'js', aliases: ['js', 'node', 'mjs', 'cjs'] },
  { id: 'typescript', label: 'TypeScript', extension: 'ts', aliases: ['ts', 'tsx'] },
  { id: 'c', label: 'C', extension: 'c', aliases: ['h', 'ansi-c'] },
  { id: 'cpp', label: 'C++', extension: 'cpp', aliases: ['cc', 'cxx', 'hpp', 'cplusplus'] },
  { id: 'java', label: 'Java', extension: 'java', aliases: [] },
  { id: 'go', label: 'Go', extension: 'go', aliases: ['golang'] },
  { id: 'rust', label: 'Rust', extension: 'rs', aliases: ['rs'] },
  { id: 'csharp', label: 'C#', extension: 'cs', aliases: ['cs', 'dotnet'] },
  { id: 'sql', label: 'SQL', extension: 'sql', aliases: ['postgres', 'mysql', 'sqlite'] },
  { id: 'kotlin', label: 'Kotlin', extension: 'kt', aliases: ['kt', 'kts'] },
  { id: 'swift', label: 'Swift', extension: 'swift', aliases: [] },
  { id: 'ruby', label: 'Ruby', extension: 'rb', aliases: ['rb'] },
  { id: 'php', label: 'PHP', extension: 'php', aliases: [] },
  { id: 'scala', label: 'Scala', extension: 'scala', aliases: [] },
  { id: 'dart', label: 'Dart', extension: 'dart', aliases: ['flutter'] },
  { id: 'r', label: 'R', extension: 'R', aliases: ['rlang'] },
  { id: 'julia', label: 'Julia', extension: 'jl', aliases: ['jl'] },
  { id: 'haskell', label: 'Haskell', extension: 'hs', aliases: ['hs'] },
  { id: 'elixir', label: 'Elixir', extension: 'ex', aliases: ['ex', 'exs'] },
  { id: 'erlang', label: 'Erlang', extension: 'erl', aliases: ['erl'] },
  { id: 'ocaml', label: 'OCaml', extension: 'ml', aliases: ['ml', 'mli'] },
  { id: 'clojure', label: 'Clojure', extension: 'clj', aliases: ['clj'] },
  { id: 'lua', label: 'Lua', extension: 'lua', aliases: [] },
  { id: 'perl', label: 'Perl', extension: 'pl', aliases: ['pl'] },
  { id: 'zig', label: 'Zig', extension: 'zig', aliases: [] },
  { id: 'nim', label: 'Nim', extension: 'nim', aliases: [] },
  { id: 'bash', label: 'Bash / Shell', extension: 'sh', aliases: ['sh', 'zsh', 'shell'] },
  { id: 'powershell', label: 'PowerShell', extension: 'ps1', aliases: ['ps1'] },
  { id: 'objectivec', label: 'Objective-C', extension: 'm', aliases: ['objc'] },
  { id: 'matlab', label: 'MATLAB', extension: 'm', aliases: ['octave'] },
  { id: 'fortran', label: 'Fortran', extension: 'f90', aliases: ['f95', 'f77'] },
  { id: 'cobol', label: 'COBOL', extension: 'cob', aliases: ['cbl'] },
  { id: 'solidity', label: 'Solidity', extension: 'sol', aliases: ['sol'] },
  { id: 'groovy', label: 'Groovy', extension: 'groovy', aliases: [] },
  { id: 'fsharp', label: 'F#', extension: 'fs', aliases: ['fs', 'fsharp'] },
  { id: 'scheme', label: 'Scheme / Lisp', extension: 'scm', aliases: ['lisp', 'racket'] },
  { id: 'assembly', label: 'Assembly', extension: 'asm', aliases: ['s', 'x86', 'arm'] },
  { id: 'html', label: 'HTML', extension: 'html', aliases: ['htm'] },
  { id: 'css', label: 'CSS', extension: 'css', aliases: ['scss', 'sass'] },
  { id: 'json', label: 'JSON', extension: 'json', aliases: [] },
  { id: 'yaml', label: 'YAML', extension: 'yaml', aliases: ['yml'] },
];

export function resolveLanguageLabel(id: string, customText: string): string {
  if (id === AUTO_LANGUAGE_ID) return 'Auto-detect';
  if (id === OTHER_LANGUAGE_ID) return customText.trim() || 'Other';
  return LANGUAGES.find((l) => l.id === id)?.label ?? id;
}

export function getLanguageExtension(idOrLabel: string): string {
  const lower = idOrLabel.trim().toLowerCase();
  const match = LANGUAGES.find(
    (l) =>
      l.id.toLowerCase() === lower ||
      l.label.toLowerCase() === lower ||
      l.aliases.some((a) => a.toLowerCase() === lower)
  );
  return match?.extension ?? 'txt';
}

export const LARGE_FILE_CHAR_THRESHOLD = 30_000;
export const VERY_LARGE_FILE_CHAR_THRESHOLD = 100_000;

export interface FileValidationResult {
  ok: boolean;
  error?: string;
  warning?: string;
  content?: string;
}

/**
 * Checks whether raw bytes look like a binary file (null byte or high ratio of non-text control bytes).
 */
export function isBinaryBuffer(buffer: ArrayBuffer): boolean {
  const bytes = new Uint8Array(buffer);
  const sampleLen = Math.min(bytes.length, 8192);
  if (sampleLen === 0) return false;

  let suspicious = 0;
  for (let i = 0; i < sampleLen; i++) {
    const b = bytes[i];
    if (b === 0) return true;
    // Control characters other than tab (9), LF (10), VT (11), FF (12), CR (13)
    if (b < 9 || (b > 13 && b < 32)) {
      suspicious++;
    }
  }
  return suspicious / sampleLen > 0.1;
}

export async function readAndValidateCodeFile(file: File): Promise<FileValidationResult> {
  if (file.size === 0) {
    return { ok: false, error: `"${file.name}" is empty and cannot be analyzed.` };
  }

  // Hard sanity guard against huge binary drops (5 MB)
  if (file.size > 5 * 1024 * 1024) {
    return {
      ok: false,
      error: `"${file.name}" is larger than 5 MB. Please upload a smaller source file.`,
    };
  }

  const buffer = await file.arrayBuffer();
  if (isBinaryBuffer(buffer)) {
    return {
      ok: false,
      error: `"${file.name}" appears to be a binary file. Please upload a plain-text source file.`,
    };
  }

  let content: string;
  try {
    const decoder = new TextDecoder('utf-8', { fatal: true });
    content = decoder.decode(buffer);
  } catch {
    return {
      ok: false,
      error: `"${file.name}" could not be decoded as UTF-8 text. Please upload a plain-text source file.`,
    };
  }

  if (content.trim().length === 0) {
    return { ok: false, error: `"${file.name}" contains only whitespace.` };
  }

  const warning =
    content.length >= VERY_LARGE_FILE_CHAR_THRESHOLD
      ? `"${file.name}" is very large (${content.length.toLocaleString()} chars). Sending it may exceed model context limits, increase latency/cost, or cause truncated output.`
      : content.length >= LARGE_FILE_CHAR_THRESHOLD
        ? `"${file.name}" is large (${content.length.toLocaleString()} chars). Review before sending to avoid extra token cost or truncation.`
        : undefined;

  return { ok: true, content, warning };
}
