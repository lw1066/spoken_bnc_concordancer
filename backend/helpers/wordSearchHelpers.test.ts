import { describe, expect, it } from "@jest/globals";
import {
  buildWordSearch,
  validateWordQuery,
  getContractionCandidates,
} from "./wordSearchHelpers.ts";

describe("validateWordQuery", () => {
  describe("valid queries", () => {
    it.each([
      "work",
      "WORK",
      "don't",
      "well-known",
      "café",
      "Häagen-Dazs",
      "123",
      "Made.com",
      "will.i.am",
      "?",
      "=",
      "work*",
      "*work",
      "*work*",
    ])("accepts '%s'", (query) => {
      expect(validateWordQuery(query)).toBeNull();
    });
  });

  describe("invalid queries", () => {
    it("rejects an empty query", () => {
      expect(validateWordQuery("")).toBe("Please enter a search word.");
    });

    it.each(["really good", "two words", "word\tword"])(
      "rejects multiple words in '%s'",
      (query) => {
        expect(validateWordQuery(query)).toBe(
          "Word search accepts only one word.",
        );
      },
    );

    it.each(["%", "_", "w_rk*", "w%k*", "re_l*"])(
      "rejects SQL wildcard characters in '%s'",
      (query) => {
        expect(validateWordQuery(query)).toBe(
          "The characters '%' and '_' are not supported in word searches.",
        );
      },
    );

    it.each(["work@", "hello#", "£work", "word!", "a/b"])(
      "rejects unsupported characters in '%s'",
      (query) => {
        expect(validateWordQuery(query)).toBe(
          "Your search contains unsupported characters.",
        );
      },
    );

    it.each([".", "..", "...", "-", "---", "'", "==", "*.*", "*=*"])(
      "rejects punctuation-only query '%s'",
      (query) => {
        expect(validateWordQuery(query)).toBe(
          "Your search must contain at least one letter or number.",
        );
      },
    );

    it.each(["??", "w?ork", "*?*", "work?"])(
      "rejects non-standalone question marks in '%s'",
      (query) => {
        expect(validateWordQuery(query)).toBe(
          "Your search contains unsupported characters.",
        );
      },
    );

    it.each(["*", "**", "***", "wo*rk", "work**", "**work"])(
      "rejects invalid wildcard pattern '%s'",
      (query) => {
        expect(validateWordQuery(query)).toBe(
          "Invalid wildcard pattern. Use word*, *word or *word*.",
        );
      },
    );
  });
});

describe("buildWordSearch", () => {
  it.each([
    ["work", "=", "work"],
    ["WORK", "=", "work"],
    ["Work", "=", "work"],
    ["work*", "LIKE", "work%"],
    ["*work", "LIKE", "%work"],
    ["*work*", "LIKE", "%work%"],
    ["*WORK*", "LIKE", "%work%"],
    ["don't", "=", "don't"],
    ["well-known", "=", "well-known"],
    ["?", "=", "?"],
    ["=", "=", "="],
  ])(
    "builds the correct SQL condition for '%s'",
    (query, operator, parameter) => {
      expect(buildWordSearch(query)).toEqual({
        sql: `LOWER(w.word) ${operator} ?`,
        params: [parameter],
      });
    },
  );
});

describe("getContractionCandidates", () => {
  it.each([
    "work",
    "hello",
    "o'clock",
    "O'Leary",
    "ma'am",
    "well-known",
    "n't",
    "'ve",
    "'s",
    "?",
    "=",
  ])("preserves '%s' as a single token", (query) => {
    expect(getContractionCandidates(query)).toEqual([[query]]);
  });

  it.each([
    ["don't", "do", "n't"],
    ["can't", "ca", "n't"],
    ["won't", "wo", "n't"],
    ["isn't", "is", "n't"],
    ["I'm", "I", "'m"],
    ["you're", "you", "'re"],
    ["they've", "they", "'ve"],
    ["he's", "he", "'s"],
    ["I'd", "I", "'d"],
    ["we'll", "we", "'ll"],
    ["let's", "let", "'s"],
  ])("generates candidates for '%s'", (query, first, second) => {
    expect(getContractionCandidates(query)).toEqual([[query], [first, second]]);
  });

  it.each([
    ["wouldn't've", "wouldn't", "would", "n't", "'ve"],
    ["couldn't've", "couldn't", "could", "n't", "'ve"],
    ["shouldn't've", "shouldn't", "should", "n't", "'ve"],
    ["I'd've", "I'd", "I", "'d", "'ve"],
    ["he'll've", "he'll", "he", "'ll", "'ve"],
  ])(
    "generates double contraction candidates for '%s'",
    (query, combined, first, second, third) => {
      expect(getContractionCandidates(query)).toEqual([
        [query],
        [combined, third],
        [first, second, third],
      ]);
    },
  );

  it("limits contraction candidates to three tokens", () => {
    const candidates = getContractionCandidates("I'd've've've");

    expect(candidates).toHaveLength(3);

    expect(candidates.every((candidate) => candidate.length <= 3)).toBe(true);
  });

  it.each(["wouldn't*", "*don't", "*he's*"])(
    "preserves wildcard query '%s' without splitting",
    (query) => {
      expect(getContractionCandidates(query)).toEqual([[query]]);
    },
  );
});
