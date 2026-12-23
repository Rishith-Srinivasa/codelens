import {
  LANGUAGE_LABELS,
  type AuditResult,
  type DetectedLanguage,
  type DiagnosticItem,
  type ExecutionStep,
  type ExplainResult,
  type FlowNode,
  type TargetLanguage,
  type TranslateResult,
  type VariableState,
} from '../types/codelens';

/* -------------------------------------------------------------------------- */
/*  Shared helpers                                                            */
/* -------------------------------------------------------------------------- */

function inferSimpleValue(expr: string, env: Record<string, VariableState>): { type: string; value: string } {
  const cleaned = expr.trim().replace(/;$/, '');
  if (/^["'`].*["'`]$/.test(cleaned)) {
    return { type: 'string', value: cleaned };
  }
  if (/^(true|false|True|False)$/.test(cleaned)) {
    return { type: 'bool', value: cleaned.toLowerCase() };
  }
  if (/^(null|NULL|None|nil|nullptr)$/.test(cleaned)) {
    return { type: 'null', value: cleaned };
  }
  if (/^-?\d+$/.test(cleaned)) {
    return { type: 'int', value: cleaned };
  }
  if (/^-?\d+\.\d+$/.test(cleaned)) {
    return { type: 'float', value: cleaned };
  }
  if (/^[\[{].*[\]}]$/.test(cleaned)) {
    return { type: 'array', value: cleaned.length > 28 ? cleaned.slice(0, 25) + '...' : cleaned };
  }

  // Evaluate simple binary arithmetic using known scalar env vars
  const arith = cleaned.match(/^([A-Za-z_]\w*|-?\d+)\s*([+\-*/%])\s*([A-Za-z_]\w*|-?\d+)$/);
  if (arith) {
    const resolve = (tok: string): number | null => {
      if (/^-?\d+$/.test(tok)) return Number(tok);
      const found = env[tok];
      if (found && /^-?\d+(\.\d+)?$/.test(found.value)) return Number(found.value);
      return null;
    };
    const l = resolve(arith[1]);
    const r = resolve(arith[3]);
    if (l !== null && r !== null) {
      let res: number | null = null;
      switch (arith[2]) {
        case '+': res = l + r; break;
        case '-': res = l - r; break;
        case '*': res = l * r; break;
        case '/': res = r !== 0 ? Math.trunc(l / r) : null; break;
        case '%': res = r !== 0 ? l % r : null; break;
      }
      if (res !== null) {
        return { type: 'int', value: String(res) };
      }
    }
  }

  return { type: 'expr', value: cleaned.length > 30 ? cleaned.slice(0, 27) + '...' : cleaned };
}

function cloneVars(env: Record<string, VariableState>, changedName?: string): VariableState[] {
  return Object.values(env).map((v) => ({
    ...v,
    changed: v.name === changedName,
  }));
}

/* -------------------------------------------------------------------------- */
/*  Mode 1: Step-by-Step Explanation & Visual Execution Flow                  */
/* -------------------------------------------------------------------------- */

interface LogicalBlock {
  startLine: number;
  endLine: number;
  lines: string[];
  kind: 'setup' | 'function' | 'loop' | 'condition' | 'return' | 'statement';
}

function groupIntoBlocks(lines: string[], lang: DetectedLanguage): LogicalBlock[] {
  const blocks: LogicalBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const raw = lines[i];
    const trimmed = raw.trim();

    if (!trimmed || trimmed === '{' || trimmed === '}' || trimmed.startsWith('//') || (lang === 'python' && trimmed.startsWith('#'))) {
      i++;
      continue;
    }

    // Group consecutive imports / #includes
    if (/^(#include|#define|import\s+|from\s+\w+\s+import|using\s+|package\s+)/.test(trimmed)) {
      const start = i + 1;
      const grouped: string[] = [raw];
      while (
        i + 1 < lines.length &&
        (/^(#include|#define|import\s+|from\s+\w+\s+import|using\s+|package\s+)/.test(lines[i + 1].trim()) ||
          lines[i + 1].trim() === '')
      ) {
        i++;
        if (lines[i].trim()) grouped.push(lines[i]);
      }
      blocks.push({ startLine: start, endLine: i + 1, lines: grouped, kind: 'setup' });
      i++;
      continue;
    }

    // Function signature
    if (
      /^(def\s+|fn\s+|func\s+|function\s+|async\s+function\s+|public\s+|private\s+|static\s+|(int|void|char|float|double|long|bool|size_t)\s+\w+\s*\()/.test(trimmed) &&
      !trimmed.endsWith(';')
    ) {
      blocks.push({ startLine: i + 1, endLine: i + 1, lines: [raw], kind: 'function' });
      i++;
      continue;
    }

    // Loop headers
    if (/^(for\s*\(|for\s+\w+|while\s*\(|while\s+|do\s*\{)/.test(trimmed)) {
      blocks.push({ startLine: i + 1, endLine: i + 1, lines: [raw], kind: 'loop' });
      i++;
      continue;
    }

    // Conditionals
    if (/^(if\s*\(|if\s+|else\s+if|elif\b|else\b|switch\s*\(|match\s+)/.test(trimmed)) {
      blocks.push({ startLine: i + 1, endLine: i + 1, lines: [raw], kind: 'condition' });
      i++;
      continue;
    }

    // Return / output
    if (/^(return\b|printf\s*\(|print\s*\(|console\.log\s*\(|fmt\.Print|println!|System\.out\.print|std::cout|cout\s*<<)/.test(trimmed)) {
      blocks.push({ startLine: i + 1, endLine: i + 1, lines: [raw], kind: 'return' });
      i++;
      continue;
    }

    blocks.push({ startLine: i + 1, endLine: i + 1, lines: [raw], kind: 'statement' });
    i++;
  }

  return blocks;
}

export function generateLocalExplanation(code: string, lang: DetectedLanguage): ExplainResult {
  const lines = code.split('\n');
  const blocks = groupIntoBlocks(lines, lang);
  const env: Record<string, VariableState> = {};
  const steps: ExecutionStep[] = [];
  const flowNodes: FlowNode[] = [
    {
      id: 'node-start',
      label: 'Program Entry',
      kind: 'start',
      lineRange: [1, 1],
    },
  ];

  let loopCount = 0;
  let condCount = 0;
  let hasRecursion = false;

  // Detect function names for recursion check
  const funcNames = new Set<string>();
  for (const line of lines) {
    const m = line.match(/(?:def|fn|func|function|(?:int|void|double|float|char|bool)\s+)\s*([A-Za-z_]\w*)\s*\(/);
    if (m && m[1] !== 'main' && m[1] !== 'if' && m[1] !== 'for' && m[1] !== 'while') {
      funcNames.add(m[1]);
    }
  }

  blocks.forEach((block, idx) => {
    const firstLine = block.lines[0].trim();
    const stepNum = idx + 1;
    const nodeId = `node-${stepNum}`;
    let changedVar: string | undefined;

    // Extract variable declarations & updates
    // C / C++ / Java typed declarations: int count = 0;
    const cDecl = firstLine.match(
      /^(?:const\s+|static\s+|unsigned\s+)?(int|long|float|double|char|bool|size_t|String|string|auto)\s+(\*?\w+(?:\[\])?)\s*(?:=\s*(.+?))?;?$/
    );
    // JS/TS/Rust/Go/Python assignments
    const dynAssign = firstLine.match(
      /^(?:let\s+mut\s+|let\s+|const\s+|var\s+)?([A-Za-z_]\w*)\s*(?::\s*[\w<>\[\]]+\s*)?(?::=|=)\s*(.+?);?$/
    );
    // Compound assignments: sum += arr[i]; or i++
    const compoundAssign = firstLine.match(/^([A-Za-z_]\w*)\s*(\+=|-=|\*=|\/=)\s*(.+?);?$/);
    const incAssign = firstLine.match(/^([A-Za-z_]\w*)(\+\+|--);?$/);

    // Loop variable extraction
    const forC = firstLine.match(/^for\s*\(\s*(?:int|let|var|size_t)?\s*([A-Za-z_]\w*)\s*=\s*([^;]+);/);
    const forPy = firstLine.match(/^for\s+([A-Za-z_]\w*)\s+in\s+(.+):$/);

    if (forC) {
      const varName = forC[1];
      const inferred = inferSimpleValue(forC[2], env);
      env[varName] = { name: varName, type: 'int', value: inferred.value, changed: true };
      changedVar = varName;
    } else if (forPy) {
      const varName = forPy[1];
      env[varName] = { name: varName, type: 'iter', value: `next(${forPy[2]})`, changed: true };
      changedVar = varName;
    } else if (cDecl) {
      const varType = cDecl[1];
      const varName = cDecl[2].replace(/^\*/, '');
      const val = cDecl[3] ? inferSimpleValue(cDecl[3], env).value : 'uninitialized';
      env[varName] = { name: varName, type: cDecl[2].startsWith('*') ? `${varType}*` : varType, value: val, changed: true };
      changedVar = varName;
    } else if (dynAssign && !/^(if|elif|while|for|return|assert)\b/.test(firstLine)) {
      const varName = dynAssign[1];
      const inferred = inferSimpleValue(dynAssign[2], env);
      env[varName] = { name: varName, type: env[varName]?.type ?? inferred.type, value: inferred.value, changed: true };
      changedVar = varName;
    } else if (compoundAssign) {
      const varName = compoundAssign[1];
      const op = compoundAssign[2][0];
      const inferred = inferSimpleValue(`${varName} ${op} ${compoundAssign[3]}`, env);
      env[varName] = { name: varName, type: env[varName]?.type ?? inferred.type, value: inferred.value, changed: true };
      changedVar = varName;
    } else if (incAssign) {
      const varName = incAssign[1];
      const op = incAssign[2] === '++' ? '+' : '-';
      const inferred = inferSimpleValue(`${varName} ${op} 1`, env);
      env[varName] = { name: varName, type: env[varName]?.type ?? 'int', value: inferred.value, changed: true };
      changedVar = varName;
    }

    // Check function parameters on function definitions
    if (block.kind === 'function') {
      const paramMatch = firstLine.match(/\(([^)]*)\)/);
      if (paramMatch && paramMatch[1].trim() && paramMatch[1].trim() !== 'void') {
        const params = paramMatch[1].split(',');
        params.forEach((p) => {
          const parts = p.trim().split(/[\s:]+/).filter(Boolean);
          if (parts.length >= 2) {
            const name = parts[parts.length - 1].replace(/^[*&]/, '').replace(/\[\]$/, '');
            const type = parts.slice(0, -1).join(' ');
            if (name && !env[name]) {
              env[name] = { name, type, value: '<arg>', changed: true };
              changedVar = name;
            }
          } else if (parts.length === 1 && parts[0] !== 'self') {
            env[parts[0]] = { name: parts[0], type: 'any', value: '<arg>', changed: true };
            changedVar = parts[0];
          }
        });
      }
      for (const fn of funcNames) {
        if (lines.slice(block.endLine).some((l) => new RegExp(`\\b${fn}\\s*\\(`).test(l))) {
          // check inside function body
        }
      }
    }

    // Detect recursive call inside block
    for (const fn of funcNames) {
      if (block.kind !== 'function' && new RegExp(`\\b${fn}\\s*\\(`).test(firstLine)) {
        hasRecursion = true;
      }
    }

    let title = '';
    let summary = '';
    let detail = '';
    let nodeKind: FlowNode['kind'] = 'process';
    let branchLabel: string | undefined;
    let tone: 'sand' | 'sage' = 'sage';

    switch (block.kind) {
      case 'setup':
        title = 'Dependencies & Headers';
        summary = `Loads ${block.lines.length} header/import statement${block.lines.length > 1 ? 's' : ''}.`;
        detail = `Makes external standard library symbols available before execution begins: ${block.lines.map((l) => l.trim()).join(', ')}.`;
        nodeKind = 'process';
        tone = 'sage';
        break;
      case 'function':
        title = 'Function Definition';
        summary = `Defines callable routine "${firstLine.slice(0, 48)}".`;
        detail = `Allocates a stack frame when invoked and binds incoming parameters into local scope.`;
        nodeKind = 'call';
        tone = 'sand';
        break;
      case 'loop':
        loopCount++;
        title = 'Iteration Control';
        summary = `Enters loop: ${firstLine.slice(0, 56)}`;
        detail = `Evaluates the continuation predicate before each pass. While true, the loop body executes sequentially and updates induction variables.`;
        nodeKind = 'loop';
        branchLabel = 'Iterate while true';
        tone = 'sand';
        break;
      case 'condition':
        condCount++;
        title = 'Conditional Branch';
        summary = `Evaluates branch: ${firstLine.slice(0, 56)}`;
        detail = `Routes control flow based on the boolean condition, isolating mutually exclusive execution paths.`;
        nodeKind = 'condition';
        branchLabel = /^else\b/.test(firstLine) ? 'False path' : 'True / False';
        tone = 'sand';
        break;
      case 'return':
        title = firstLine.startsWith('return') ? 'Return & Stack Unwind' : 'Standard Output';
        summary = firstLine.startsWith('return')
          ? `Returns result: ${firstLine.slice(0, 52)}`
          : `Emits output via ${firstLine.split('(')[0].trim()}`;
        detail = firstLine.startsWith('return')
          ? `Passes the computed value back to the caller and releases local stack variables.`
          : `Formats and writes runtime values to standard output.`;
        nodeKind = 'return';
        tone = 'sage';
        break;
      default:
        title = changedVar ? `Update "${changedVar}"` : 'Execute Statement';
        summary = firstLine.slice(0, 64);
        detail = changedVar
          ? `Mutates or initializes "${changedVar}" in the active memory frame (${env[changedVar]?.type ?? 'var'} = ${env[changedVar]?.value ?? 'expr'}).`
          : `Executes statement and advances the instruction pointer to the next logical block.`;
        nodeKind = 'process';
        tone = 'sage';
        break;
    }

    flowNodes.push({
      id: nodeId,
      label: firstLine.length > 34 ? firstLine.slice(0, 31) + '...' : firstLine,
      kind: nodeKind,
      lineRange: [block.startLine, block.endLine],
      branchLabel,
    });

    steps.push({
      stepNumber: stepNum,
      title,
      summary,
      detail,
      lineStart: block.startLine,
      lineEnd: block.endLine,
      highlightTone: tone,
      variables: cloneVars(env, changedVar),
      activeNodeId: nodeId,
    });
  });

  flowNodes.push({
    id: 'node-end',
    label: 'Execution Complete',
    kind: 'end',
    lineRange: [lines.length, lines.length],
  });

  let complexityNote = 'O(1) constant-time straight-line execution';
  if (loopCount >= 2) {
    complexityNote = `O(n²) estimated (${loopCount} loop constructs detected)`;
  } else if (loopCount === 1) {
    complexityNote = 'O(n) linear iteration over input bounds';
  } else if (hasRecursion) {
    complexityNote = 'Recursive call flow (stack depth proportional to input)';
  }

  return {
    detectedLanguage: lang,
    overview: `Parsed ${steps.length} logical execution step${steps.length === 1 ? '' : 's'} across ${lines.length} line${lines.length === 1 ? '' : 's'} of ${LANGUAGE_LABELS[lang]} code${condCount > 0 ? ` with ${condCount} conditional branch${condCount > 1 ? 'es' : ''}` : ''}.`,
    complexityNote,
    flowNodes,
    steps,
    engine: 'local',
  };
}

/* -------------------------------------------------------------------------- */
/*  Mode 2: Error Detection & Diagnostics                                     */
/* -------------------------------------------------------------------------- */

export function generateLocalAudit(code: string, lang: DetectedLanguage): AuditResult {
  const lines = code.split('\n');
  const diagnostics: DiagnosticItem[] = [];
  let diagIdx = 1;

  const pushDiag = (item: Omit<DiagnosticItem, 'id'>) => {
    diagnostics.push({ id: `diag-${diagIdx++}`, ...item });
  };

  // 1. Bracket / Brace / Parenthesis balance check (for brace languages & general parens)
  const stack: { ch: string; line: number }[] = [];
  const pairs: Record<string, string> = { '(': ')', '{': '}', '[': ']' };
  const closing: Record<string, string> = { ')': '(', '}': '{', ']': '[' };

  lines.forEach((line, idx) => {
    const lineNum = idx + 1;
    // Strip strings/comments naively for bracket scanning
    const stripped = line.replace(/(["'`])(?:\\.|(?!\1).)*\1/g, '""').replace(/\/\/.*$/, '');
    for (const ch of stripped) {
      if (pairs[ch]) {
        stack.push({ ch, line: lineNum });
      } else if (closing[ch]) {
        const top = stack[stack.length - 1];
        if (top && top.ch === closing[ch]) {
          stack.pop();
        } else {
          pushDiag({
            severity: 'Critical Syntax',
            title: `Unexpected closing "${ch}"`,
            lineStart: lineNum,
            lineEnd: lineNum,
            snippet: line,
            rootCause: `Found a closing "${ch}" on line ${lineNum} without a matching opening "${closing[ch]}".`,
            beforeCode: line,
            afterCode: line.replace(ch, ''),
            fixDescription: `Remove unmatched "${ch}" on line ${lineNum}.`,
          });
        }
      }
    }
  });

  if (stack.length > 0) {
    const unclosed = stack[stack.length - 1];
    const orig = lines[unclosed.line - 1] ?? '';
    const expectedClose = pairs[unclosed.ch];
    pushDiag({
      severity: 'Critical Syntax',
      title: `Unclosed "${unclosed.ch}" delimiter`,
      lineStart: unclosed.line,
      lineEnd: unclosed.line,
      snippet: orig,
      rootCause: `Delimiter "${unclosed.ch}" opened on line ${unclosed.line} is never closed with "${expectedClose}".`,
      beforeCode: orig,
      afterCode: `${orig}\n${expectedClose}`,
      fixDescription: `Close the "${unclosed.ch}" block with "${expectedClose}".`,
    });
  }

  // 2. Per-line checks tailored by language
  let loopDepth = 0;
  let seenReturnInBlock = false;
  let braceDepthAtReturn = 0;
  let currentBraceDepth = 0;
  let hasMalloc = false;
  let hasFree = false;

  lines.forEach((line, idx) => {
    const lineNum = idx + 1;
    const trimmed = line.trim();
    if (!trimmed) return;

    const opens = (trimmed.match(/\{/g) || []).length;
    const closes = (trimmed.match(/\}/g) || []).length;

    // Unreachable code check
    if (seenReturnInBlock && currentBraceDepth === braceDepthAtReturn && !trimmed.startsWith('}') && !trimmed.startsWith('else') && !trimmed.startsWith('case ') && !trimmed.startsWith('default:')) {
      pushDiag({
        severity: 'Logic Bug',
        title: 'Unreachable statement after return',
        lineStart: lineNum,
        lineEnd: lineNum,
        snippet: line,
        rootCause: 'Control flow exits the current block on the preceding return statement, so this line will never execute.',
        beforeCode: line,
        afterCode: `// Removed unreachable: ${trimmed}`,
        fixDescription: 'Comment out or relocate unreachable code before the return statement.',
      });
      seenReturnInBlock = false;
    }

    if (/^return\b/.test(trimmed) && !trimmed.includes('if')) {
      seenReturnInBlock = true;
      braceDepthAtReturn = currentBraceDepth;
    }
    if (closes > 0) {
      seenReturnInBlock = false;
    }

    currentBraceDepth += opens - closes;

    // Track loop nesting depth
    if (/^(for|while)\b/.test(trimmed)) {
      loopDepth++;
      if (loopDepth >= 2) {
        pushDiag({
          severity: 'Performance Warning',
          title: 'Nested loop (quadratic O(n²) complexity)',
          lineStart: lineNum,
          lineEnd: lineNum,
          snippet: line,
          rootCause: 'This inner loop runs inside an outer loop, scaling execution time quadratically as input size grows.',
          beforeCode: line,
          afterCode: `${line} // Consider hash map / two-pointer optimization`,
          fixDescription: 'Annotate hotspot for algorithmic optimization.',
        });
      }
    }
    if (closes > 0 && loopDepth > 0) {
      loopDepth = Math.max(0, loopDepth - closes);
    }

    // Assignment inside if/while condition: if (x = 5)
    const assignInCond = line.match(/\b(if|while)\s*\(\s*([A-Za-z_]\w*)\s*=\s*([^=][^)]*)\)/);
    if (assignInCond) {
      pushDiag({
        severity: 'Logic Bug',
        title: `Assignment "=" inside ${assignInCond[1]} condition`,
        lineStart: lineNum,
        lineEnd: lineNum,
        snippet: line,
        rootCause: `Using single "=" assigns "${assignInCond[3].trim()}" to "${assignInCond[2]}" and evaluates to that value instead of performing an equality comparison.`,
        beforeCode: line,
        afterCode: line.replace(
          new RegExp(`(${assignInCond[1]}\\s*\\(\\s*${assignInCond[2]}\\s*)=(\\s*)`),
          '$1==$2'
        ),
        fixDescription: 'Replace assignment "=" with equality comparison "==".',
      });
    }

    // Infinite loop without break/return
    if (/^\s*(while\s*\(\s*(1|true|True)\s*\)|for\s*\(\s*;\s*;\s*\))/.test(line)) {
      const lookahead = lines.slice(idx + 1, idx + 20).join('\n');
      if (!/\b(break|return|exit|abort)\b/.test(lookahead)) {
        pushDiag({
          severity: 'Logic Bug',
          title: 'Potential infinite loop without exit condition',
          lineStart: lineNum,
          lineEnd: lineNum,
          snippet: line,
          rootCause: 'Loop condition is unconditionally true and no break or return statement was detected in its immediate body.',
          beforeCode: line,
          afterCode: `${line}\n    if (/* stop condition */ 0) break;`,
          fixDescription: 'Insert an explicit guard break statement inside the loop body.',
        });
      }
    }

    // C / C++ specific checks
    if (lang === 'c' || lang === 'cpp') {
      if (/\bmalloc\s*\(/.test(trimmed)) hasMalloc = true;
      if (/\bfree\s*\(/.test(trimmed)) hasFree = true;

      // Missing semicolon on C/C++ statements
      const isPreprocessor = trimmed.startsWith('#');
      const isComment = trimmed.startsWith('//') || trimmed.startsWith('/*') || trimmed.startsWith('*');
      const isBlockEdge =
        trimmed.endsWith('{') ||
        trimmed.endsWith('}') ||
        trimmed.endsWith(':') ||
        /^(if|else|for|while|switch|struct|typedef|do)\b/.test(trimmed);
      const looksLikeFuncHeader =
        /^(int|void|char|float|double|long|bool|size_t|static|inline)\s+\w+\s*\([^;]*\)$/.test(trimmed);

      if (
        !isPreprocessor &&
        !isComment &&
        !isBlockEdge &&
        !looksLikeFuncHeader &&
        !trimmed.endsWith(';') &&
        !trimmed.endsWith(',') &&
        !/[()]$/.test(trimmed) === false
      ) {
        // statement ending with ) or identifier/number missing semicolon
        if (/[A-Za-z0-9_)"'\]]$/.test(trimmed)) {
          pushDiag({
            severity: 'Critical Syntax',
            title: 'Missing semicolon ";" at end of statement',
            lineStart: lineNum,
            lineEnd: lineNum,
            snippet: line,
            rootCause: `${LANGUAGE_LABELS[lang]} requires every expression or declaration statement to terminate with a semicolon.`,
            beforeCode: line,
            afterCode: `${line};`,
            fixDescription: 'Append missing semicolon ";" to the statement.',
          });
        }
      }

      // scanf missing & on scalar variable
      const scanfMatch = line.match(/scanf\s*\(\s*"([^"]+)"\s*,\s*([A-Za-z_]\w*)\s*\)/);
      if (scanfMatch && !/%s/.test(scanfMatch[1])) {
        pushDiag({
          severity: 'Logic Bug',
          title: 'Missing address-of "&" in scanf()',
          lineStart: lineNum,
          lineEnd: lineNum,
          snippet: line,
          rootCause: `scanf("${scanfMatch[1]}", ...) expects a pointer address, but "${scanfMatch[2]}" is passed by value, causing undefined behavior or a segmentation fault.`,
          beforeCode: line,
          afterCode: line.replace(
            new RegExp(`(scanf\\s*\\(\\s*"[^"]+"\\s*,\\s*)(${scanfMatch[2]})`),
            '$1&$2'
          ),
          fixDescription: `Pass &${scanfMatch[2]} to scanf().`,
        });
      }

      // gets() unsafe buffer overflow
      const getsMatch = line.match(/\bgets\s*\(\s*([^)]+)\s*\)/);
      if (getsMatch) {
        pushDiag({
          severity: 'Logic Bug',
          title: 'Unsafe gets() call (buffer overflow risk)',
          lineStart: lineNum,
          lineEnd: lineNum,
          snippet: line,
          rootCause: 'gets() does not check buffer bounds and was removed in C11. Prefer fgets() with an explicit buffer size.',
          beforeCode: line,
          afterCode: line.replace(
            /\bgets\s*\(\s*([^)]+)\s*\)/,
            `fgets($1, sizeof($1), stdin)`
          ),
          fixDescription: 'Replace gets() with bounds-checked fgets().',
        });
      }

      // Off-by-one <= length in C loop
      const offByOne = line.match(/for\s*\([^;]+;\s*\w+\s*<=\s*([A-Za-z_]\w*(?:len|size|n|N|count|length))\s*;/);
      if (offByOne) {
        pushDiag({
          severity: 'Logic Bug',
          title: 'Potential off-by-one loop bound ("<=")',
          lineStart: lineNum,
          lineEnd: lineNum,
          snippet: line,
          rootCause: `Using "<= ${offByOne[1]}" on 0-indexed arrays reads/writes one element past the allocated boundary (arr[${offByOne[1]}]).`,
          beforeCode: line,
          afterCode: line.replace('<=', '<'),
          fixDescription: 'Change "<=" to strict "<" upper bound.',
        });
      }
    }

    // Python specific checks
    if (lang === 'python') {
      if (/^(def|if|elif|else|for|while|class|try|except|finally)\b/.test(trimmed) && !trimmed.endsWith(':')) {
        pushDiag({
          severity: 'Critical Syntax',
          title: 'Missing trailing colon ":" on block header',
          lineStart: lineNum,
          lineEnd: lineNum,
          snippet: line,
          rootCause: 'Python compound statements (def, if, for, while, class) must end with a colon ":" before the indented suite.',
          beforeCode: line,
          afterCode: `${line}:`,
          fixDescription: 'Append ":" to the block header.',
        });
      }

      const mutDefault = line.match(/def\s+\w+\s*\([^)]*=\s*(\[\]|\{\})/);
      if (mutDefault) {
        pushDiag({
          severity: 'Logic Bug',
          title: 'Mutable default argument in function definition',
          lineStart: lineNum,
          lineEnd: lineNum,
          snippet: line,
          rootCause: 'Default mutable objects ([] or {}) are evaluated once at function definition time and shared across all calls.',
          beforeCode: line,
          afterCode: line.replace(/=\s*(\[\]|\{\})/, '=None'),
          fixDescription: 'Use "=None" as the default and initialize inside the function.',
        });
      }

      if (/==\s*None\b|!=\s*None\b/.test(line)) {
        pushDiag({
          severity: 'Performance Warning',
          title: 'Use identity check "is None" instead of "== None"',
          lineStart: lineNum,
          lineEnd: lineNum,
          snippet: line,
          rootCause: 'Comparisons to singleton None should use "is" / "is not" (PEP 8) to avoid custom __eq__ overrides.',
          beforeCode: line,
          afterCode: line.replace(/==\s*None/g, 'is None').replace(/!=\s*None/g, 'is not None'),
          fixDescription: 'Convert equality check to identity check with None.',
        });
      }

      if (/for\s+\w+\s+in\s+range\s*\(\s*len\s*\(/.test(line)) {
        pushDiag({
          severity: 'Performance Warning',
          title: 'Non-idiomatic range(len(...)) iteration',
          lineStart: lineNum,
          lineEnd: lineNum,
          snippet: line,
          rootCause: 'Iterating via range(len(seq)) is slower and less readable than enumerate(seq) or direct iteration.',
          beforeCode: line,
          afterCode: line.replace(/for\s+(\w+)\s+in\s+range\s*\(\s*len\s*\(([^)]+)\)\s*\):/, 'for $1, item in enumerate($2):'),
          fixDescription: 'Switch to enumerate() for index + value access.',
        });
      }
    }

    // JS / TS specific checks
    if (lang === 'javascript' || lang === 'typescript') {
      if (/[^=!]==[^=]/.test(line)) {
        pushDiag({
          severity: 'Logic Bug',
          title: 'Loose equality "==" allows type coercion',
          lineStart: lineNum,
          lineEnd: lineNum,
          snippet: line,
          rootCause: 'The abstract equality operator "==" coerces operands (e.g., "" == 0 is true). Prefer strict equality "===".',
          beforeCode: line,
          afterCode: line.replace(/([^=!])==([^=])/g, '$1===$2'),
          fixDescription: 'Upgrade "==" to strict equality "===".',
        });
      }

      if (/^\s*var\s+/.test(line)) {
        pushDiag({
          severity: 'Performance Warning',
          title: 'Function-scoped "var" declaration',
          lineStart: lineNum,
          lineEnd: lineNum,
          snippet: line,
          rootCause: '"var" hoists bindings to function scope and can cause subtle closure bugs. Use block-scoped "let" or "const".',
          beforeCode: line,
          afterCode: line.replace(/\bvar\b/, 'let'),
          fixDescription: 'Replace "var" with block-scoped "let".',
        });
      }
    }

    // SQL specific checks
    if (lang === 'sql') {
      if (/\bSELECT\s+\*/i.test(line)) {
        pushDiag({
          severity: 'Performance Warning',
          title: 'Wildcard "SELECT *" fetches unnecessary columns',
          lineStart: lineNum,
          lineEnd: lineNum,
          snippet: line,
          rootCause: 'Selecting all columns increases I/O and breaks covering index optimizations. List required columns explicitly.',
          beforeCode: line,
          afterCode: line.replace(/\bSELECT\s+\*/i, 'SELECT id, name'),
          fixDescription: 'Replace wildcard "*" with explicit column list.',
        });
      }
      if (/^\s*(DELETE\s+FROM|UPDATE)\b/i.test(line) && !/WHERE/i.test(code)) {
        pushDiag({
          severity: 'Logic Bug',
          title: 'Unbounded DELETE/UPDATE missing WHERE clause',
          lineStart: lineNum,
          lineEnd: lineNum,
          snippet: line,
          rootCause: 'Executing DELETE or UPDATE without a WHERE predicate mutates every row in the target table.',
          beforeCode: line,
          afterCode: `${line.replace(/;$/, '')} WHERE id = /* target_id */;`,
          fixDescription: 'Add an explicit WHERE filter.',
        });
      }
    }
  });

  // C memory leak check across whole file
  if ((lang === 'c' || lang === 'cpp') && hasMalloc && !hasFree) {
    const mallocLine = lines.findIndex((l) => /\bmalloc\s*\(/.test(l)) + 1;
    const targetLine = lines[mallocLine - 1] ?? '';
    const ptrMatch = targetLine.match(/(\w+)\s*=\s*(?:\([^)]+\))?\s*malloc/);
    const ptrName = ptrMatch ? ptrMatch[1] : 'ptr';
    pushDiag({
      severity: 'Logic Bug',
      title: 'Heap allocation with malloc() lacks matching free()',
      lineStart: mallocLine,
      lineEnd: mallocLine,
      snippet: targetLine,
      rootCause: `Memory allocated via malloc() on line ${mallocLine} is never released with free(${ptrName}), causing a memory leak.`,
      beforeCode: lines[lines.length - 1] ?? '',
      afterCode: `free(${ptrName});\n${lines[lines.length - 1] ?? ''}`,
      fixDescription: `Release allocated memory with free(${ptrName}).`,
    });
  }

  const criticalCount = diagnostics.filter((d) => d.severity === 'Critical Syntax').length;
  const logicCount = diagnostics.filter((d) => d.severity === 'Logic Bug').length;
  const perfCount = diagnostics.filter((d) => d.severity === 'Performance Warning').length;

  const healthSummary =
    diagnostics.length === 0
      ? `No syntax errors, logic bugs, or anti-patterns detected across ${lines.length} lines of ${LANGUAGE_LABELS[lang]}.`
      : `Found ${diagnostics.length} diagnostic${diagnostics.length === 1 ? '' : 's'}: ${criticalCount} Critical Syntax, ${logicCount} Logic Bug${logicCount === 1 ? '' : 's'}, ${perfCount} Performance Warning${perfCount === 1 ? '' : 's'}.`;

  return {
    detectedLanguage: lang,
    healthSummary,
    diagnostics,
    engine: 'local',
  };
}

/* -------------------------------------------------------------------------- */
/*  Mode 3: Multi-Language Code Translator                                    */
/* -------------------------------------------------------------------------- */

function convertPrintLine(expr: string, target: TargetLanguage): string {
  const clean = expr.trim();
  switch (target) {
    case 'python':
      return `print(${clean})`;
    case 'javascript':
    case 'typescript':
      return `console.log(${clean});`;
    case 'c': {
      if (/^".*"$/.test(clean)) {
        return `printf(${clean.slice(0, -1)}\\n");`;
      }
      return `printf("%d\\n", ${clean});`;
    }
    case 'cpp':
      return `std::cout << ${clean} << std::endl;`;
    case 'java':
      return `System.out.println(${clean});`;
    case 'go':
      return `fmt.Println(${clean})`;
    case 'rust':
      return /^".*"$/.test(clean) ? `println!(${clean});` : `println!("{:?}", ${clean});`;
    case 'csharp':
      return `Console.WriteLine(${clean});`;
  }
}

export function generateLocalTranslation(
  code: string,
  sourceLang: DetectedLanguage,
  targetLang: TargetLanguage
): TranslateResult {
  if ((sourceLang as string) === (targetLang as string)) {
    return {
      sourceLanguage: sourceLang,
      targetLanguage: targetLang,
      translatedCode: code,
      notes: [
        `Source and target languages are both ${LANGUAGE_LABELS[targetLang]}; returning code unchanged.`,
      ],
      engine: 'local',
    };
  }

  const lines = code.split('\n');
  const out: string[] = [];
  const observations = new Set<string>();

  const needsBraces = targetLang !== 'python';
  const usesSemicolon = ['c', 'cpp', 'java', 'csharp', 'javascript', 'typescript', 'rust'].includes(targetLang);

  // Add target boilerplate headers where idiomatic
  if (targetLang === 'c') {
    out.push('#include <stdio.h>', '#include <stdlib.h>', '#include <stdbool.h>', '');
    observations.add('Added standard C headers (<stdio.h>, <stdlib.h>, <stdbool.h>) for I/O and bool support.');
  } else if (targetLang === 'cpp') {
    out.push('#include <iostream>', '#include <vector>', '#include <string>', '');
    observations.add('Included C++ <iostream>, <vector>, and <string> headers using std:: namespace.');
  } else if (targetLang === 'go') {
    out.push('package main', '', 'import "fmt"', '');
    observations.add('Added Go package main declaration and "fmt" import for standard output.');
  } else if (targetLang === 'java') {
    out.push('import java.util.*;', '', 'public class Main {');
    observations.add('Wrapped translated logic inside a Java public class Main container.');
  } else if (targetLang === 'csharp') {
    out.push('using System;', 'using System.Collections.Generic;', '', 'class Program {');
    observations.add('Wrapped translated logic in a C# Program class with System imports.');
  }

  const baseIndent = targetLang === 'java' || targetLang === 'csharp' ? '    ' : '';

  // Track Python indent stack to emit closing braces
  const pyIndentStack: number[] = [];

  for (let idx = 0; idx < lines.length; idx++) {
    const raw = lines[idx];
    const trimmed = raw.trim();

    if (!trimmed) {
      out.push('');
      continue;
    }

    // Skip source-only headers/imports when translating across ecosystems
    if (/^(#include\s*<|using\s+namespace\s+std|package\s+main|import\s+"fmt"|import\s+java\.)/.test(trimmed)) {
      continue;
    }

    const leadingSpaces = raw.match(/^(\s*)/)?.[1].length ?? 0;
    let indent = baseIndent + ' '.repeat(leadingSpaces);

    // Close Python indent blocks when indentation shrinks
    if (sourceLang === 'python' && needsBraces) {
      while (pyIndentStack.length > 0 && leadingSpaces < pyIndentStack[pyIndentStack.length - 1]) {
        const closedIndent = pyIndentStack.pop()!;
        out.push(baseIndent + ' '.repeat(closedIndent) + '}');
      }
    }

    // Comments
    if (trimmed.startsWith('#') || trimmed.startsWith('//')) {
      const commentBody = trimmed.replace(/^(#|\/\/)\s*/, '');
      out.push(`${indent}${targetLang === 'python' ? '#' : '//'} ${commentBody}`);
      continue;
    }

    // Closing braces from brace languages -> skip in Python
    if (trimmed === '}' && targetLang === 'python') {
      continue;
    }
    if (trimmed === '}') {
      out.push(`${indent}}`);
      continue;
    }

    // Print / output normalization
    const printMatch =
      trimmed.match(/^(?:printf|print|console\.log|fmt\.Println|System\.out\.println|Console\.WriteLine|println!)\s*\((.*)\);?$/) ||
      trimmed.match(/^(?:std::)?cout\s*<<\s*(.+?)\s*(?:<<\s*(?:std::)?endl)?\s*;$/);
    if (printMatch) {
      let arg = printMatch[1].trim();
      // Strip C printf format string if simple: printf("%d\n", x) -> x
      const cFmt = arg.match(/^"[^"]*%[dfs][^"]*"\s*,\s*(.+)$/);
      if (cFmt && targetLang !== 'c') {
        arg = cFmt[1].trim();
        observations.add('Converted C printf format specifiers to native print/output expressions.');
      }
      out.push(`${indent}${convertPrintLine(arg, targetLang)}`);
      continue;
    }

    // Main entry point normalization
    if (/^(int\s+main\s*\(|fn\s+main\s*\(|func\s+main\s*\(|public\s+static\s+void\s+main|def\s+main\s*\()/.test(trimmed)) {
      if (sourceLang === 'python') pyIndentStack.push(leadingSpaces);
      switch (targetLang) {
        case 'c':
        case 'cpp':
          out.push(`${indent}int main(void) {`);
          break;
        case 'python':
          out.push(`${indent}def main():`);
          break;
        case 'javascript':
        case 'typescript':
          out.push(`${indent}function main() {`);
          break;
        case 'go':
          out.push(`${indent}func main() {`);
          break;
        case 'rust':
          out.push(`${indent}fn main() {`);
          break;
        case 'java':
          out.push(`${indent}public static void main(String[] args) {`);
          break;
        case 'csharp':
          out.push(`${indent}static void Main(string[] args) {`);
          break;
      }
      continue;
    }

    // Function definitions (non-main)
    const fnMatch = trimmed.match(
      /^(?:def|fn|func|function|public\s+static\s+\w+|int|void|double|float|bool|char\*?)\s+([A-Za-z_]\w*)\s*\(([^)]*)\)\s*(?:->\s*[\w<>]+|:\s*[\w<>]+)?\s*[:{]?$/
    );
    if (fnMatch && !/^(if|for|while|switch)$/.test(fnMatch[1])) {
      if (sourceLang === 'python') pyIndentStack.push(leadingSpaces);
      const name = fnMatch[1];
      const rawParams = fnMatch[2].trim();
      const paramsList = rawParams && rawParams !== 'void'
        ? rawParams.split(',').map((p) => {
            const clean = p.trim();
            const parts = clean.split(/[\s:]+/).filter(Boolean);
            const paramName = parts[parts.length - 1].replace(/^[*&]/, '');
            return { name: paramName, hint: parts.length > 1 ? parts[0] : 'int' };
          })
        : [];

      if (targetLang === 'python') {
        out.push(`${indent}def ${name}(${paramsList.map((p) => p.name).join(', ')}):`);
      } else if (targetLang === 'javascript') {
        out.push(`${indent}function ${name}(${paramsList.map((p) => p.name).join(', ')}) {`);
      } else if (targetLang === 'typescript') {
        out.push(`${indent}function ${name}(${paramsList.map((p) => `${p.name}: number`).join(', ')}): number {`);
      } else if (targetLang === 'go') {
        out.push(`${indent}func ${name}(${paramsList.map((p) => `${p.name} int`).join(', ')}) int {`);
      } else if (targetLang === 'rust') {
        out.push(`${indent}fn ${name}(${paramsList.map((p) => `${p.name}: i32`).join(', ')}) -> i32 {`);
      } else if (targetLang === 'java') {
        out.push(`${indent}public static int ${name}(${paramsList.map((p) => `int ${p.name}`).join(', ')}) {`);
      } else if (targetLang === 'csharp') {
        out.push(`${indent}static int ${name}(${paramsList.map((p) => `int ${p.name}`).join(', ')}) {`);
      } else {
        out.push(`${indent}int ${name}(${paramsList.map((p) => `int ${p.name}`).join(', ') || 'void'}) {`);
      }
      observations.add(`Mapped function declarations to idiomatic ${LANGUAGE_LABELS[targetLang]} signature syntax.`);
      continue;
    }

    // For loops: C-style -> target OR Python range -> target
    const cFor = trimmed.match(/^for\s*\(\s*(?:int|let|var|size_t)?\s*([A-Za-z_]\w*)\s*=\s*([^;]+);\s*\1\s*<\s*([^;]+);\s*\1\+\+\s*\)\s*\{?$/);
    const pyFor = trimmed.match(/^for\s+([A-Za-z_]\w*)\s+in\s+range\s*\(([^)]+)\)\s*:$/);
    if (cFor || pyFor) {
      if (sourceLang === 'python') pyIndentStack.push(leadingSpaces);
      const varName = cFor ? cFor[1] : pyFor![1];
      let start = cFor ? cFor[2].trim() : '0';
      let end = cFor ? cFor[3].trim() : pyFor![2].trim();
      if (pyFor && pyFor[2].includes(',')) {
        const parts = pyFor[2].split(',').map((s) => s.trim());
        start = parts[0];
        end = parts[1];
      }

      if (targetLang === 'python') {
        out.push(`${indent}for ${varName} in range(${start === '0' ? end : `${start}, ${end}`}):`);
        observations.add('Translated index-based loop into Python range() iteration.');
      } else if (targetLang === 'rust') {
        out.push(`${indent}for ${varName} in ${start}..${end} {`);
        observations.add('Converted loop bounds into a Rust half-open range expression.');
      } else if (targetLang === 'go') {
        out.push(`${indent}for ${varName} := ${start}; ${varName} < ${end}; ${varName}++ {`);
      } else if (targetLang === 'javascript' || targetLang === 'typescript') {
        out.push(`${indent}for (let ${varName} = ${start}; ${varName} < ${end}; ${varName}++) {`);
      } else {
        out.push(`${indent}for (int ${varName} = ${start}; ${varName} < ${end}; ${varName}++) {`);
      }
      continue;
    }

    // While loops
    const whileMatch = trimmed.match(/^while\s*\(?\s*(.+?)\s*\)?\s*[:{]?$/);
    if (whileMatch && trimmed.startsWith('while')) {
      if (sourceLang === 'python') pyIndentStack.push(leadingSpaces);
      const cond = whileMatch[1]
        .replace(/\bTrue\b/g, targetLang === 'c' ? '1' : 'true')
        .replace(/\bFalse\b/g, targetLang === 'c' ? '0' : 'false')
        .replace(/\band\b/g, '&&')
        .replace(/\bor\b/g, '||');
      if (targetLang === 'python') {
        out.push(`${indent}while ${cond.replace(/&&/g, 'and').replace(/\|\|/g, 'or')}:`);
      } else if (targetLang === 'go' || targetLang === 'rust') {
        out.push(`${indent}while ${cond} {`);
      } else {
        out.push(`${indent}while (${cond}) {`);
      }
      continue;
    }

    // Conditionals if / elif / else
    const ifMatch = trimmed.match(/^(if|else\s+if|elif)\s*\(?\s*(.+?)\s*\)?\s*[:{]?$/);
    if (ifMatch) {
      if (sourceLang === 'python' && ifMatch[1] === 'if') pyIndentStack.push(leadingSpaces);
      const cond = ifMatch[2]
        .replace(/\band\b/g, '&&')
        .replace(/\bor\b/g, '||')
        .replace(/\bnot\s+/g, '!');
      const kw =
        ifMatch[1] === 'if'
          ? 'if'
          : targetLang === 'python'
            ? 'elif'
            : 'else if';
      if (targetLang === 'python') {
        out.push(`${indent}${kw} ${cond.replace(/&&/g, 'and').replace(/\|\|/g, 'or')}:`);
      } else if (targetLang === 'go' || targetLang === 'rust') {
        const prefix = kw === 'else if' ? '} else if' : 'if';
        out.push(`${indent}${prefix} ${cond} {`);
      } else {
        const prefix = kw === 'else if' && sourceLang === 'python' ? '} else if' : kw;
        out.push(`${indent}${prefix} (${cond}) {`);
      }
      continue;
    }

    if (/^(else|else\s*:|\}?\s*else\s*\{?)$/.test(trimmed)) {
      if (targetLang === 'python') {
        out.push(`${indent}else:`);
      } else if (sourceLang === 'python') {
        out.push(`${indent}} else {`);
      } else {
        out.push(`${indent}else {`);
      }
      continue;
    }

    // Variable declarations & assignments
    const varDecl = trimmed.match(
      /^(?:const\s+|let\s+mut\s+|let\s+|var\s+|int\s+|long\s+|float\s+|double\s+|bool\s+|char\s+|String\s+|string\s+|auto\s+)?([A-Za-z_]\w*)\s*(?::=|=)\s*(.+?);?$/
    );
    if (varDecl && !trimmed.startsWith('return')) {
      const varName = varDecl[1];
      let val = varDecl[2].trim();
      const isNewDecl = /^(const|let|var|int|long|float|double|bool|char|String|string|auto)\b/.test(trimmed) || trimmed.includes(':=');

      if (targetLang === 'python') {
        val = val.replace(/\btrue\b/g, 'True').replace(/\bfalse\b/g, 'False').replace(/\b(null|NULL|nullptr)\b/g, 'None');
        out.push(`${indent}${varName} = ${val}`);
      } else if (targetLang === 'go') {
        out.push(`${indent}${varName} ${isNewDecl ? ':=' : '='} ${val}`);
      } else if (targetLang === 'rust') {
        out.push(`${indent}${isNewDecl ? 'let mut ' : ''}${varName} = ${val};`);
      } else if (targetLang === 'javascript' || targetLang === 'typescript') {
        out.push(`${indent}${isNewDecl ? 'let ' : ''}${varName} = ${val};`);
      } else {
        const inferredType = /^"/.test(val)
          ? targetLang === 'c'
            ? 'const char*'
            : targetLang === 'cpp'
              ? 'std::string'
              : 'String'
          : /\d+\.\d+/.test(val)
            ? 'double'
            : /^(true|false|True|False)$/.test(val)
              ? 'bool'
              : 'int';
        out.push(`${indent}${isNewDecl ? `${inferredType} ` : ''}${varName} = ${val};`);
      }
      continue;
    }

    // Return statements
    if (trimmed.startsWith('return')) {
      let body = trimmed.replace(/;$/, '');
      if (targetLang === 'python') {
        body = body.replace(/\btrue\b/g, 'True').replace(/\bfalse\b/g, 'False');
        out.push(`${indent}${body}`);
      } else {
        out.push(`${indent}${body}${usesSemicolon ? ';' : ''}`);
      }
      continue;
    }

    // Fallback statement translation
    let normalized = trimmed.replace(/;$/, '');
    if (targetLang === 'python') {
      normalized = normalized.replace(/;$/, '').replace(/\{$/, ':');
      out.push(`${indent}${normalized}`);
    } else {
      out.push(`${indent}${normalized}${usesSemicolon && !normalized.endsWith('{') ? ';' : ''}`);
    }
  }

  // Close remaining Python blocks
  if (sourceLang === 'python' && needsBraces) {
    while (pyIndentStack.length > 0) {
      const closedIndent = pyIndentStack.pop()!;
      out.push(baseIndent + ' '.repeat(closedIndent) + '}');
    }
  }

  if (targetLang === 'java' || targetLang === 'csharp') {
    out.push('}');
  }

  if (observations.size < 2) {
    observations.add(
      `Adapted statement termination and block delimiters from ${LANGUAGE_LABELS[sourceLang]} to ${LANGUAGE_LABELS[targetLang]} conventions.`
    );
  }
  if (observations.size < 3) {
    observations.add(
      `Preserved variable bindings and control-flow structure while normalizing ${LANGUAGE_LABELS[targetLang]} type annotations.`
    );
  }

  return {
    sourceLanguage: sourceLang,
    targetLanguage: targetLang,
    translatedCode: out.join('\n').replace(/\n{3,}/g, '\n\n').trim(),
    notes: Array.from(observations).slice(0, 3),
    engine: 'local',
  };
}

