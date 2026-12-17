import { describe, expect, it } from "@jest/globals";
import { normalizeQuery, validateWordQuery } from "./validateQuery";

describe("normalizeQuery", () => {
  it.each([
    ["  work  ", "work"],
    ["don’t", "don't"],
    ["‘hello’", "'hello'"],
    ["well\u2010known", "well-known"],
    ["well\u2011known", "well-known"],
    ["café", "café"],
    ["*work*", "*work*"],
    ["really good", "really good"],
    ["   ", ""],
  ])("normalises '%s' to '%s'", (query, expected) => {
    expect(normalizeQuery(query)).toBe(expected);
  });
});

describe("validateWordQuery", () => {
  it.each([
    "work",
    "WORK",
    "don't",
    "well-known",
    "café",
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

  it("rejects empty queries", () => {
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

  it.each(["%", "_", "w_rk*", "w%k*"])(
    "rejects SQL wildcard characters in '%s'",
    (query) => {
      expect(validateWordQuery(query)).toBe(
        "The characters '%' and '_' are not supported in word searches.",
      );
    },
  );

  it.each(["work@", "hello#", "£work", "??", "w?ork"])(
    "rejects unsupported characters in '%s'",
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

  it.each([".", "..", "---", "'", "==", "*.*", "*=*"])(
    "rejects punctuation-only query '%s'",
    (query) => {
      expect(validateWordQuery(query)).toBe(
        "Your search must contain at least one letter or number.",
      );
    },
  );
});
