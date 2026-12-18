import type Database from "better-sqlite3";

export interface ContractionSearchQuery {
  sql: string;
  params: string[];
}

/**
 * Returns the index of the least frequent token in a candidate.
 * Starting with this token reduces the number of database lookups
 * required to identify matching sequences.
 */
export function getLeastFrequentTokenIndex(
  db: Database.Database,
  tokens: string[],
): number {
  if (tokens.length <= 1) {
    return 0;
  }

  const countToken = db.prepare(`
    SELECT COUNT(*) AS count
    FROM words
    WHERE LOWER(word) = ?
  `);

  let lowestCount = Infinity;
  let lowestIndex = 0;

  for (const [index, token] of tokens.entries()) {
    const result = countToken.get(token.toLowerCase()) as {
      count: number;
    };

    if (result.count < lowestCount) {
      lowestCount = result.count;
      lowestIndex = index;
    }

    if (lowestCount === 0) {
      break;
    }
  }

  return lowestIndex;
}

export function buildContractionSearch(
  db: Database.Database,
  candidates: string[][],
): ContractionSearchQuery {
  const queries: string[] = [];
  const params: string[] = [];

  for (const candidate of candidates) {
    const aliases = candidate.map((_, index) => `w${index + 1}`);

    const anchorIndex = getLeastFrequentTokenIndex(db, candidate);
    const anchorAlias = aliases[anchorIndex];

    const joins = aliases
      .filter((alias) => alias !== anchorAlias)
      .map((alias) => `CROSS JOIN words ${alias}`);

    const positionConditions = aliases.flatMap((alias, index) => {
      if (index === anchorIndex) {
        return [];
      }

      const offset = index - anchorIndex;

      return [
        `${alias}.utterance_id = ${anchorAlias}.utterance_id`,
        `${alias}.position = ${anchorAlias}.position + (${offset})`,
      ];
    });

    const conditions = aliases.map((alias) => `LOWER(${alias}.word) = ?`);

    const word = aliases.map((alias) => `${alias}.word`).join(" || ");

    const combineAnnotations = (column: string) => {
      const allNull = aliases
        .map((alias) => `${alias}.${column} IS NULL`)
        .join(" AND ");

      const combined = aliases
        .map((alias) => `COALESCE(${alias}.${column}, '?')`)
        .join(" || ' + ' || ");

      return `
        CASE
          WHEN ${allNull} THEN NULL
          ELSE ${combined}
        END
      `;
    };

    queries.push(`
      SELECT
        w1.utterance_id,
        w1.position,
        ${word} AS word,
        ${combineAnnotations("lemma")} AS lemma,
        ${combineAnnotations("pos")} AS pos,
        ${combineAnnotations("class")} AS class,
        ${combineAnnotations("usas")} AS usas,
        ${candidate.length} AS targetLength
      FROM words ${anchorAlias}
      ${joins.join("\n")}
      WHERE ${[...conditions, ...positionConditions].join(" AND ")}
    `);

    params.push(...candidate.map((token) => token.toLowerCase()));
  }

  return {
    sql: queries.join("\nUNION ALL\n"),
    params,
  };
}
