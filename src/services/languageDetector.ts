import type { DetectedLanguage, SourceLanguage } from '../types/codelens';

/**
 * Deterministically detects the most likely programming language for arbitrary pasted code.
 * Prioritizes explicit C vs C++ vs Java vs Rust vs Go vs TS vs JS vs Python vs SQL signals.
 */
export function detectLanguage(
  code: string,
  selected: SourceLanguage = 'auto'
): DetectedLanguage {
  if (selected !== 'auto') {
    return selected;
  }

  const trimmed = code.trim();
  if (!trimmed) {
    return 'c';
  }

  const scores: Record<DetectedLanguage, number> = {
    c: 0,
    cpp: 0,
    python: 0,
    javascript: 0,
    typescript: 0,
    java: 0,
    go: 0,
    rust: 0,
    sql: 0,
  };

  // SQL signals
  if (/\b(SELECT|INSERT\s+INTO|UPDATE\s+\w+\s+SET|DELETE\s+FROM|CREATE\s+TABLE|ALTER\s+TABLE)\b/i.test(trimmed)) {
    scores.sql += 6;
  }
  if (/\b(FROM|WHERE|GROUP\s+BY|ORDER\s+BY|INNER\s+JOIN|LEFT\s+JOIN)\b/i.test(trimmed)) {
    scores.sql += 3;
  }

  // Python signals
  if (/^\s*def\s+\w+\s*\(/m.test(trimmed)) scores.python += 5;
  if (/^\s*elif\b/m.test(trimmed)) scores.python += 4;
  if (/\b(print\s*\(|len\s*\(|range\s*\(|self\.)/m.test(trimmed)) scores.python += 3;
  if (/^\s*(from\s+\w+\s+import|import\s+\w+\s*$)/m.test(trimmed)) scores.python += 3;
  if (/\b(None|True|False)\b/.test(trimmed)) scores.python += 2;
  if (/:\s*$/m.test(trimmed) && !/[{};]/.test(trimmed)) scores.python += 3;

  // C & C++ shared preprocessor
  if (/^\s*#include\s*[<"]/m.test(trimmed)) {
    scores.c += 4;
    scores.cpp += 4;
  }

  // Strong C-specific signals
  if (/#include\s*<(stdio|stdlib|string|math|stdbool|ctype|stdint)\.h>/.test(trimmed)) {
    scores.c += 6;
  }
  if (/\b(printf|scanf|fprintf|fscanf|malloc|calloc|realloc|free|sizeof)\s*\(/.test(trimmed)) {
    scores.c += 4;
    scores.cpp += 1;
  }
  if (/\b(typedef\s+struct|struct\s+\w+\s*\{|int\s+main\s*\()/.test(trimmed)) {
    scores.c += 3;
    scores.cpp += 1;
  }

  // Strong C++-specific signals
  if (/#include\s*<(iostream|vector|string|algorithm|map|unordered_map|memory)>/.test(trimmed)) {
    scores.cpp += 7;
  }
  if (/\b(std::|cout\s*<<|cin\s*>>|using\s+namespace\s+std|nullptr|template\s*<)/.test(trimmed)) {
    scores.cpp += 7;
  }
  if (/\b(vector|string|map|set|unique_ptr|shared_ptr)\s*</.test(trimmed)) {
    scores.cpp += 4;
  }

  // Java signals
  if (/\bpublic\s+(class|interface|enum)\s+\w+/.test(trimmed)) scores.java += 6;
  if (/\bpublic\s+static\s+void\s+main\s*\(/.test(trimmed)) scores.java += 7;
  if (/\bSystem\.out\.print(ln)?\s*\(/.test(trimmed)) scores.java += 6;
  if (/^\s*import\s+java\./m.test(trimmed)) scores.java += 6;

  // Go signals
  if (/^\s*package\s+\w+/m.test(trimmed)) scores.go += 6;
  if (/^\s*func\s+\w+\s*\(/m.test(trimmed)) scores.go += 5;
  if (/\bfmt\.(Print|Println|Printf|Sprintf)\s*\(/.test(trimmed)) scores.go += 6;
  if (/:=/.test(trimmed)) scores.go += 4;
  if (/\bdefer\s+/.test(trimmed)) scores.go += 3;

  // Rust signals
  if (/\bfn\s+\w+\s*\(/.test(trimmed)) scores.rust += 5;
  if (/\blet\s+mut\s+/.test(trimmed)) scores.rust += 6;
  if (/\b(println!|vec!|format!|eprintln!)\s*\(/.test(trimmed)) scores.rust += 6;
  if (/\b(impl\s+\w+|match\s+\w+|Option<|Result<|&str\b)/.test(trimmed)) scores.rust += 5;

  // TypeScript vs JavaScript
  if (/\b(interface|type)\s+\w+\s*(\{|=)/.test(trimmed)) scores.typescript += 5;
  if (/:\s*(string|number|boolean|void|any|unknown|never|Record<|Array<)\b/.test(trimmed)) {
    scores.typescript += 5;
  }
  if (/\b(const|let|var)\s+\w+/.test(trimmed)) {
    scores.javascript += 3;
    scores.typescript += 2;
  }
  if (/=>/.test(trimmed)) {
    scores.javascript += 3;
    scores.typescript += 2;
  }
  if (/\bconsole\.(log|error|warn)\s*\(/.test(trimmed)) {
    scores.javascript += 4;
    scores.typescript += 2;
  }
  if (/\bfunction\s+\w+\s*\(/.test(trimmed)) {
    scores.javascript += 3;
    scores.typescript += 2;
  }
  if (/===|!==/.test(trimmed)) {
    scores.javascript += 2;
    scores.typescript += 2;
  }

  let best: DetectedLanguage = 'c';
  let bestScore = -1;
  (Object.keys(scores) as DetectedLanguage[]).forEach((lang) => {
    if (scores[lang] > bestScore) {
      bestScore = scores[lang];
      best = lang;
    }
  });

  return bestScore > 0 ? best : 'javascript';
}

