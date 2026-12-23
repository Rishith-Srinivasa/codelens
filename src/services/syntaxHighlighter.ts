import type { DetectedLanguage, TargetLanguage } from '../types/codelens';

export type TokenKind =
  | 'keyword'
  | 'type'
  | 'string'
  | 'number'
  | 'comment'
  | 'function'
  | 'preprocessor'
  | 'operator'
  | 'plain';

export interface HighlightToken {
  text: string;
  kind: TokenKind;
}

type HighlightLang = DetectedLanguage | TargetLanguage;

const KEYWORDS_BY_LANG: Record<HighlightLang, Set<string>> = {
  c: new Set([
    'auto', 'break', 'case', 'const', 'continue', 'default', 'do', 'else', 'enum',
    'extern', 'for', 'goto', 'if', 'inline', 'register', 'restrict', 'return',
    'sizeof', 'static', 'struct', 'switch', 'typedef', 'union', 'volatile', 'while',
  ]),
  cpp: new Set([
    'alignas', 'alignof', 'and', 'auto', 'break', 'case', 'catch', 'class', 'const',
    'constexpr', 'continue', 'default', 'delete', 'do', 'else', 'enum', 'explicit',
    'extern', 'false', 'for', 'friend', 'if', 'inline', 'mutable', 'namespace', 'new',
    'noexcept', 'nullptr', 'operator', 'private', 'protected', 'public', 'return',
    'sizeof', 'static', 'struct', 'switch', 'template', 'this', 'throw', 'true', 'try',
    'typedef', 'typename', 'using', 'virtual', 'volatile', 'while',
  ]),
  python: new Set([
    'False', 'None', 'True', 'and', 'as', 'assert', 'async', 'await', 'break',
    'class', 'continue', 'def', 'del', 'elif', 'else', 'except', 'finally', 'for',
    'from', 'global', 'if', 'import', 'in', 'is', 'lambda', 'nonlocal', 'not', 'or',
    'pass', 'raise', 'return', 'try', 'while', 'with', 'yield',
  ]),
  javascript: new Set([
    'async', 'await', 'break', 'case', 'catch', 'class', 'const', 'continue',
    'default', 'delete', 'do', 'else', 'export', 'extends', 'false', 'finally',
    'for', 'from', 'function', 'if', 'import', 'in', 'instanceof', 'let', 'new',
    'null', 'of', 'return', 'static', 'super', 'switch', 'this', 'throw', 'true',
    'try', 'typeof', 'undefined', 'var', 'void', 'while', 'yield',
  ]),
  typescript: new Set([
    'abstract', 'as', 'async', 'await', 'break', 'case', 'catch', 'class', 'const',
    'continue', 'declare', 'default', 'do', 'else', 'enum', 'export', 'extends',
    'false', 'finally', 'for', 'from', 'function', 'if', 'implements', 'import',
    'in', 'interface', 'is', 'keyof', 'let', 'new', 'null', 'of', 'private',
    'protected', 'public', 'readonly', 'return', 'static', 'super', 'switch',
    'this', 'throw', 'true', 'try', 'type', 'typeof', 'undefined', 'var', 'while',
  ]),
  java: new Set([
    'abstract', 'assert', 'break', 'case', 'catch', 'class', 'const', 'continue',
    'default', 'do', 'else', 'enum', 'extends', 'false', 'final', 'finally', 'for',
    'if', 'implements', 'import', 'instanceof', 'interface', 'new', 'null',
    'package', 'private', 'protected', 'public', 'return', 'static', 'super',
    'switch', 'this', 'throw', 'throws', 'true', 'try', 'while',
  ]),
  go: new Set([
    'break', 'case', 'chan', 'const', 'continue', 'default', 'defer', 'else',
    'fallthrough', 'false', 'for', 'func', 'go', 'goto', 'if', 'import', 'interface',
    'map', 'nil', 'package', 'range', 'return', 'select', 'struct', 'switch', 'true',
    'type', 'var',
  ]),
  rust: new Set([
    'as', 'async', 'await', 'break', 'const', 'continue', 'crate', 'dyn', 'else',
    'enum', 'extern', 'false', 'fn', 'for', 'if', 'impl', 'in', 'let', 'loop',
    'match', 'mod', 'move', 'mut', 'pub', 'ref', 'return', 'self', 'Self', 'static',
    'struct', 'super', 'trait', 'true', 'type', 'unsafe', 'use', 'where', 'while',
  ]),
  sql: new Set([
    'ADD', 'ALL', 'ALTER', 'AND', 'AS', 'ASC', 'BETWEEN', 'BY', 'CASE', 'CREATE',
    'DELETE', 'DESC', 'DISTINCT', 'DROP', 'ELSE', 'END', 'EXISTS', 'FROM', 'GROUP',
    'HAVING', 'IN', 'INNER', 'INSERT', 'INTO', 'IS', 'JOIN', 'LEFT', 'LIKE', 'LIMIT',
    'NOT', 'NULL', 'ON', 'OR', 'ORDER', 'OUTER', 'PRIMARY', 'RIGHT', 'SELECT', 'SET',
    'TABLE', 'THEN', 'UNION', 'UPDATE', 'VALUES', 'WHEN', 'WHERE',
  ]),
  csharp: new Set([
    'abstract', 'as', 'async', 'await', 'base', 'break', 'case', 'catch', 'class',
    'const', 'continue', 'default', 'do', 'else', 'enum', 'false', 'finally', 'for',
    'foreach', 'if', 'in', 'interface', 'internal', 'is', 'namespace', 'new', 'null',
    'out', 'override', 'private', 'protected', 'public', 'readonly', 'ref', 'return',
    'static', 'struct', 'switch', 'this', 'throw', 'true', 'try', 'using', 'var',
    'virtual', 'while',
  ]),
};

const TYPES_BY_LANG: Record<HighlightLang, Set<string>> = {
  c: new Set([
    'void', 'char', 'short', 'int', 'long', 'float', 'double', 'signed', 'unsigned',
    'size_t', 'ssize_t', 'uint8_t', 'uint16_t', 'uint32_t', 'uint64_t', 'int32_t',
    'int64_t', 'bool', 'FILE', 'NULL',
  ]),
  cpp: new Set([
    'void', 'char', 'short', 'int', 'long', 'float', 'double', 'bool', 'size_t',
    'string', 'vector', 'map', 'unordered_map', 'set', 'pair', 'unique_ptr',
    'shared_ptr', 'std',
  ]),
  python: new Set(['int', 'float', 'str', 'bool', 'list', 'dict', 'set', 'tuple', 'object']),
  javascript: new Set(['Array', 'Object', 'String', 'Number', 'Boolean', 'Map', 'Set', 'Promise', 'Math', 'JSON']),
  typescript: new Set(['string', 'number', 'boolean', 'void', 'any', 'unknown', 'never', 'Array', 'Record', 'Promise', 'Partial']),
  java: new Set(['void', 'boolean', 'byte', 'char', 'short', 'int', 'long', 'float', 'double', 'String', 'Integer', 'List', 'ArrayList', 'Map', 'HashMap']),
  go: new Set(['bool', 'byte', 'complex64', 'complex128', 'error', 'float32', 'float64', 'int', 'int8', 'int16', 'int32', 'int64', 'rune', 'string', 'uint', 'uintptr']),
  rust: new Set(['bool', 'char', 'f32', 'f64', 'i8', 'i16', 'i32', 'i64', 'isize', 'str', 'String', 'u8', 'u16', 'u32', 'u64', 'usize', 'Vec', 'Option', 'Result', 'Some', 'None', 'Ok', 'Err']),
  sql: new Set(['INT', 'INTEGER', 'VARCHAR', 'TEXT', 'BOOLEAN', 'DATE', 'TIMESTAMP', 'FLOAT', 'DECIMAL', 'SERIAL']),
  csharp: new Set(['void', 'bool', 'byte', 'char', 'decimal', 'double', 'float', 'int', 'long', 'object', 'short', 'string', 'List', 'Dictionary', 'Task']),
};

export function tokenizeLine(line: string, lang: HighlightLang): HighlightToken[] {
  const tokens: HighlightToken[] = [];
  if (!line) return [{ text: '', kind: 'plain' }];

  const trimmed = line.trimStart();

  // Preprocessor directives for C / C++
  if ((lang === 'c' || lang === 'cpp') && trimmed.startsWith('#')) {
    return [{ text: line, kind: 'preprocessor' }];
  }

  // Whole-line comments
  if (
    (lang === 'python' && trimmed.startsWith('#')) ||
    (lang === 'sql' && trimmed.startsWith('--')) ||
    trimmed.startsWith('//')
  ) {
    return [{ text: line, kind: 'comment' }];
  }

  const keywords = KEYWORDS_BY_LANG[lang] ?? KEYWORDS_BY_LANG.javascript;
  const types = TYPES_BY_LANG[lang] ?? TYPES_BY_LANG.javascript;

  let i = 0;
  const len = line.length;

  while (i < len) {
    const ch = line[i];

    // Inline comments
    if (
      (lang !== 'python' && lang !== 'sql' && ch === '/' && line[i + 1] === '/') ||
      (lang === 'python' && ch === '#') ||
      (lang === 'sql' && ch === '-' && line[i + 1] === '-')
    ) {
      tokens.push({ text: line.slice(i), kind: 'comment' });
      break;
    }

    // Block comment snippet on same line
    if (lang !== 'python' && ch === '/' && line[i + 1] === '*') {
      const endIdx = line.indexOf('*/', i + 2);
      if (endIdx !== -1) {
        tokens.push({ text: line.slice(i, endIdx + 2), kind: 'comment' });
        i = endIdx + 2;
        continue;
      } else {
        tokens.push({ text: line.slice(i), kind: 'comment' });
        break;
      }
    }

    // Strings
    if (ch === '"' || ch === "'" || ch === '`') {
      const quote = ch;
      let j = i + 1;
      while (j < len) {
        if (line[j] === '\\') {
          j += 2;
          continue;
        }
        if (line[j] === quote) {
          j++;
          break;
        }
        j++;
      }
      tokens.push({ text: line.slice(i, j), kind: 'string' });
      i = j;
      continue;
    }

    // Numbers
    if (/[0-9]/.test(ch) && (i === 0 || !/[A-Za-z0-9_]/.test(line[i - 1]))) {
      let j = i;
      while (j < len && /[0-9a-fA-FxXbB._]/.test(line[j])) j++;
      tokens.push({ text: line.slice(i, j), kind: 'number' });
      i = j;
      continue;
    }

    // Identifiers / Keywords / Types / Functions
    if (/[A-Za-z_]/.test(ch)) {
      let j = i;
      while (j < len && /[A-Za-z0-9_!]/.test(line[j])) j++;
      const word = line.slice(i, j);
      const lookup = lang === 'sql' ? word.toUpperCase() : word;

      if (keywords.has(lookup)) {
        tokens.push({ text: word, kind: 'keyword' });
      } else if (types.has(lookup) || types.has(word)) {
        tokens.push({ text: word, kind: 'type' });
      } else if (line[j] === '(') {
        tokens.push({ text: word, kind: 'function' });
      } else {
        tokens.push({ text: word, kind: 'plain' });
      }
      i = j;
      continue;
    }

    // Operators & punctuation
    if (/[+\-*/%=<>!&|^~?:]/.test(ch)) {
      let j = i + 1;
      while (j < len && /[+\-*/%=<>!&|^~?:]/.test(line[j])) j++;
      tokens.push({ text: line.slice(i, j), kind: 'operator' });
      i = j;
      continue;
    }

    // Whitespace or other punctuation
    let j = i + 1;
    while (j < len && !/[A-Za-z0-9_"'`+\-*/%=<>!&|^~?:#]/.test(line[j])) {
      j++;
    }
    tokens.push({ text: line.slice(i, j), kind: 'plain' });
    i = j;
  }

  return tokens;
}

export const TOKEN_CLASS_MAP: Record<TokenKind, string> = {
  keyword: 'text-[#334155] dark:text-[#93C5FD] font-semibold',
  type: 'text-[#0F766E] dark:text-[#5EEAD4]',
  string: 'text-[#3F6212] dark:text-[#A3E635]',
  number: 'text-[#B45309] dark:text-[#FBBF24]',
  comment: 'text-[#64748B] dark:text-[#64748B] italic',
  function: 'text-[#1D4ED8] dark:text-[#7DD3FC]',
  preprocessor: 'text-[#9A3412] dark:text-[#FCA5A5]',
  operator: 'text-[#475569] dark:text-[#94A3B8]',
  plain: 'text-[#1E293B] dark:text-[#E2E8F0]',
};

