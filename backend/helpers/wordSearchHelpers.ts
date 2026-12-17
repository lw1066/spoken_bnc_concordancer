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
