import type Database from "better-sqlite3";
import {
  buildWordConcordanceResults,
  type ConcordanceToken,
} from "../helpers/concordanceHelpers.ts";
import {
  getUtteranceMap,
  getUtteranceWords,
} from "../helpers/databaseHelpers.ts";
import {
  buildWordSearch,
  getContractionCandidates,
  validateWordQuery,
} from "../helpers/wordSearchHelpers.ts";

import { buildContractionSearch } from "../helpers/contractionSearchHelpers.ts";
import { normalizeQuery } from "../helpers/searchHelpers.ts";

const DEBUG_SEARCH = process.env.DEBUG_SEARCH === "true";

function logSearch(...args: unknown[]) {
  if (DEBUG_SEARCH) {
    logSearch(...args);
  }
}

interface SelectedWord {
  word: string;
  pos: string | null;
  wordClass: string | null;
}

interface UniqueWord {
  word: string;
  pos: string | null;
  wordClass: string | null;
  count: number;
}

interface CountRow {
  count: number;
}

interface MatchingWordRow {
  utterance_id: number;
  position: number;
  word: string;
  lemma: string | null;
  pos: string | null;
  class: string | null;
  usas: string | null;
  targetLength?: number;
}

interface WordSearchOptions {
  query: string;
  page: number;
  limit: number;
  window: number;
  filterWords: unknown;
}

interface WordSearchResult {
  success: true;
  total_matches: number;
  page: number;
  limit: number;
  unique_words: UniqueWord[];
  results: ReturnType<typeof buildWordConcordanceResults>;
}

interface WordSearchError {
  success: false;
  error: string;
}

function getSelectedWords(filterWords: unknown): SelectedWord[] {
  if (!filterWords) {
    return [];
  }

  try {
    const parsed =
      typeof filterWords === "string" ? JSON.parse(filterWords) : filterWords;

    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed
      .filter(
        (item): item is Record<string, unknown> =>
          item !== null && typeof item === "object",
      )
      .filter(
        (item) => typeof item.word === "string" && item.word.trim().length > 0,
      )
      .map((item) => ({
        word: (item.word as string).trim(),
        pos: typeof item.pos === "string" ? item.pos : null,
        wordClass:
          typeof item.wordClass === "string"
            ? item.wordClass
            : typeof item.class === "string"
              ? item.class
              : null,
      }));
  } catch {
    return [];
  }
}

export function searchWords(
  db: Database.Database,
  options: WordSearchOptions,
): WordSearchResult | WordSearchError {
  const { query, page, limit, window, filterWords } = options;

  // TEMPORARY PERFORMANCE TIMING
  const searchStart = Date.now();

  const cleanQuery = normalizeQuery(query);

  logSearch(`\n--- Search: ${cleanQuery} ---`);

  const validationError = validateWordQuery(cleanQuery);

  if (validationError) {
    logSearch("Total:", Date.now() - searchStart, "ms");

    return {
      success: false,
      error: validationError,
    };
  }

  const candidates = getContractionCandidates(cleanQuery);
  const isContraction = candidates.length > 1;
  const isExactWord = !isContraction && !cleanQuery.includes("*");

  const contractionSearch = isContraction
    ? buildContractionSearch(db, candidates)
    : null;

  const source = contractionSearch
    ? `(${contractionSearch.sql}) AS w`
    : "words w";

  const sourceParams = contractionSearch?.params ?? [];

  const wordSearch = isContraction
    ? { sql: "1 = 1", params: [] }
    : buildWordSearch(cleanQuery);

  const selectedWords = getSelectedWords(filterWords);

  logSearch("Candidates:", candidates.length);
  logSearch("Selected variants:", selectedWords.length);

  let uniqueWords: UniqueWord[] = [];

  if (selectedWords.length === 0) {
    const variantsStart = Date.now();

    if (isExactWord) {
      // Use the covering index for exact word searches.
      const normalizedWord = cleanQuery.toLowerCase();

      uniqueWords = db
        .prepare(
          `
        SELECT
          ? AS word,
          w.pos AS pos,
          w.class AS wordClass,
          COUNT(*) AS count
        FROM words w
        WHERE LOWER(w.word) = ?
        GROUP BY w.pos, w.class
        ORDER BY count DESC
        `,
        )
        .all(normalizedWord, normalizedWord) as UniqueWord[];
    } else {
      // Wildcard and contraction searches.
      uniqueWords = db
        .prepare(
          `
        SELECT
          LOWER(w.word) AS word,
          w.pos AS pos,
          w.class AS wordClass,
          COUNT(*) AS count
        FROM ${source}
        WHERE ${wordSearch.sql}
        GROUP BY LOWER(w.word), w.pos, w.class
        ORDER BY count DESC, word ASC
        `,
        )
        .all(...sourceParams, ...wordSearch.params) as UniqueWord[];
    }

    logSearch("Variants:", Date.now() - variantsStart, "ms");
    logSearch("Variant count:", uniqueWords.length);
  }

  let resultConditions: string[];
  let resultParams: (string | null)[];

  if (selectedWords.length > 0) {
    const variantConditions = selectedWords.map(
      () => `(
        LOWER(w.word) = LOWER(?)
        AND (w.pos = ? OR (w.pos IS NULL AND ? IS NULL))
        AND (w.class = ? OR (w.class IS NULL AND ? IS NULL))
      )`,
    );

    resultConditions = [`(${variantConditions.join(" OR ")})`];

    resultParams = selectedWords.flatMap((variant) => [
      variant.word,
      variant.pos,
      variant.pos,
      variant.wordClass,
      variant.wordClass,
    ]);
  } else {
    resultConditions = [wordSearch.sql];
    resultParams = [...wordSearch.params];
  }

  const resultWhere = resultConditions.join(" AND ");

  // Measure total match counting
  const countStart = Date.now();

  let totalMatches: number;

  if (selectedWords.length === 0) {
    // Reuse existing variant frequencies for unfiltered searches.
    totalMatches = uniqueWords.reduce(
      (total, variant) => total + variant.count,
      0,
    );
  } else {
    // Filtered searches require a separate count.
    const totalRow = db
      .prepare(
        `
      SELECT COUNT(*) AS count
      FROM ${source}
      WHERE ${resultWhere}
      `,
      )
      .get(...sourceParams, ...resultParams) as CountRow | undefined;

    totalMatches = totalRow?.count ?? 0;
  }

  logSearch("Count:", Date.now() - countStart, "ms");
  logSearch("Total matches:", totalMatches);

  if (totalMatches === 0) {
    logSearch("Total:", Date.now() - searchStart, "ms");

    return {
      success: true,
      total_matches: 0,
      page,
      limit,
      unique_words: uniqueWords,
      results: [],
    };
  }

  const startIndex = (page - 1) * limit;

  // Measure matching word retrieval
  const matchesStart = Date.now();

  const matchingWords = db
    .prepare(
      `
      SELECT
        w.utterance_id,
        w.position,
        w.word,
        w.lemma,
        w.pos,
        w.class,
        w.usas,
        ${isContraction ? "w.targetLength" : "1"} AS targetLength
      FROM ${source}
      WHERE ${resultWhere}
      ORDER BY w.utterance_id, w.position
      LIMIT ? OFFSET ?
      `,
    )
    .all(
      ...sourceParams,
      ...resultParams,
      limit,
      startIndex,
    ) as MatchingWordRow[];

  logSearch("Matches:", Date.now() - matchesStart, "ms");

  if (matchingWords.length === 0) {
    logSearch("Total:", Date.now() - searchStart, "ms");

    return {
      success: true,
      total_matches: totalMatches,
      page,
      limit,
      unique_words: uniqueWords,
      results: [],
    };
  }

  // Measure context construction
  const contextStart = Date.now();

  const matchesByUtterance = new Map<number, MatchingWordRow[]>();

  for (const match of matchingWords) {
    const existingMatches = matchesByUtterance.get(match.utterance_id);

    if (existingMatches) {
      existingMatches.push(match);
    } else {
      matchesByUtterance.set(match.utterance_id, [match]);
    }
  }

  const utteranceIds = [...matchesByUtterance.keys()];
  const utteranceMap = getUtteranceMap(db, utteranceIds);

  const tokenCache = new Map<number, ConcordanceToken[]>();

  for (const utteranceId of matchesByUtterance.keys()) {
    tokenCache.set(utteranceId, getUtteranceWords(db, utteranceId));
  }

  const paginatedResults = buildWordConcordanceResults(
    matchesByUtterance,
    utteranceMap,
    tokenCache,
    window,
  );

  logSearch("Context:", Date.now() - contextStart, "ms");
  logSearch("Total:", Date.now() - searchStart, "ms");
  logSearch("-----------------------------");

  return {
    success: true,
    total_matches: totalMatches,
    page,
    limit,
    unique_words: uniqueWords,
    results: paginatedResults,
  };
}
