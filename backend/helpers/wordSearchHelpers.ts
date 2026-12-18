export interface WordSearchCondition {
  sql: string;
  params: string[];
}

/**
 * Builds a SQL condition from a normalised and validated word query.
 * Call validateWordQuery() before using this function.
 */
export function buildWordSearch(query: string): WordSearchCondition {
  const value = query.toLowerCase();

  if (!value.includes("*")) {
    return {
      sql: "LOWER(w.word) = ?",
      params: [value],
    };
  }

  return {
    sql: "LOWER(w.word) LIKE ?",
    params: [value.replace(/\*/g, "%")],
  };
}

export function validateWordQuery(query: string): string | null {
  if (!query) {
    return "Please enter a search word.";
  }

  if (/\s/.test(query)) {
    return "Word search accepts only one word.";
  }

  if (query === "?" || query === "=") {
    return null;
  }

  if (/[%_]/.test(query)) {
    return "The characters '%' and '_' are not supported in word searches.";
  }

  if (/[^\p{L}0-9'.=*-]/u.test(query)) {
    return "Your search contains unsupported characters.";
  }

  if (!/^\*?[^*]+\*?$/.test(query)) {
    return "Invalid wildcard pattern. Use word*, *word or *word*.";
  }

  if (!/[\p{L}0-9]/u.test(query)) {
    return "Your search must contain at least one letter or number.";
  }

  return null;
}

/**
 * Generates possible corpus token sequences for a word.
 * Preserves the original word and progressively separates
 * recognised contraction suffixes from right to left.
 */
export function getContractionCandidates(query: string): string[][] {
  const candidates: string[][] = [[query]];

  if (query.includes("*")) {
    return candidates;
  }

  const suffixPattern = /(?:n't|'re|'ve|'ll|'m|'s|'d)$/i;
  const maxTokens = 3;

  let remaining = query;
  const suffixes: string[] = [];

  while (suffixes.length < maxTokens - 1) {
    const match = remaining.match(suffixPattern);

    if (!match || match.index === 0) {
      break;
    }

    const suffix = match[0];

    remaining = remaining.slice(0, -suffix.length);
    suffixes.unshift(suffix);

    candidates.push([remaining, ...suffixes]);
  }

  return candidates;
}
