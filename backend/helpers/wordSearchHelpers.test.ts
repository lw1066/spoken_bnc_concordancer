import { describe, expect, it } from "@jest/globals";
import { validateWordQuery } from "./wordSearchHelpers.ts";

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
  });
});
