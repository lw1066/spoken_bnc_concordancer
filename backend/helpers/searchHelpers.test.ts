import { describe, expect, it } from "@jest/globals";
import { normalizeQuery, tokenizePhrase } from "./searchHelpers.ts";

describe("normalizeQuery", () => {
  it("removes leading and trailing whitespace", () => {
    expect(normalizeQuery("  work  ")).toBe("work");
  });

  it("preserves internal whitespace", () => {
    expect(normalizeQuery("really good")).toBe("really good");
  });

  it("converts curly apostrophes to straight apostrophes", () => {
    expect(normalizeQuery("don’t")).toBe("don't");
  });

  it("converts multiple curly apostrophes", () => {
    expect(normalizeQuery("‘hello’")).toBe("'hello'");
  });

  it("converts Unicode hyphens to standard hyphens", () => {
    expect(normalizeQuery("well\u2010known")).toBe("well-known");
  });

  it("converts non-breaking hyphens to standard hyphens", () => {
    expect(normalizeQuery("well\u2011known")).toBe("well-known");
  });

  it("preserves accented characters", () => {
    expect(normalizeQuery("café")).toBe("café");
  });

  it("preserves wildcard characters", () => {
    expect(normalizeQuery("*work*")).toBe("*work*");
  });

  it("returns an empty string for whitespace-only input", () => {
    expect(normalizeQuery("   ")).toBe("");
  });
});

describe("tokenizePhrase", () => {
  it.each([
    ["I 'm", ["I", "'m"]],
    ["you 're", ["you", "'re"]],
    ["they 've", ["they", "'ve"]],
    ["he 's", ["he", "'s"]],
    ["I 'd", ["I", "'d"]],
    ["we 'll", ["we", "'ll"]],
    ["do n't", ["do", "n't"]],
  ])("tokenises '%s' correctly", (query, expected) => {
    expect(tokenizePhrase(query as string)).toEqual(expected);
  });
});
