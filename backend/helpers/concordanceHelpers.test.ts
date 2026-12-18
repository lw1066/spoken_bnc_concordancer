import { describe, expect, it } from "@jest/globals";
import {
  buildTokenContext,
  type ConcordanceToken,
} from "./concordanceHelpers.ts";

function createTokens(words: string[]): ConcordanceToken[] {
  return words.map((word, index) => ({
    position: index + 1,
    word,
    lemma: null,
    pos: null,
    class: null,
    usas: null,
  }));
}

describe("buildTokenContext", () => {
  it("preserves existing single-token behaviour", () => {
    const tokens = createTokens(["I", "really", "agree"]);

    expect(buildTokenContext(tokens, 1, 5)).toEqual({
      left_context: "I",
      target: "really",
      right_context: "agree",
    });
  });

  it("combines a two-token contraction", () => {
    const tokens = createTokens(["I", "do", "n't", "know"]);

    expect(buildTokenContext(tokens, 1, 5, 2)).toEqual({
      left_context: "I",
      target: "don't",
      right_context: "know",
    });
  });

  it("combines a three-token contraction", () => {
    const tokens = createTokens(["I", "'d", "'ve", "gone"]);

    expect(buildTokenContext(tokens, 0, 5, 3)).toEqual({
      left_context: "",
      target: "I'd've",
      right_context: "gone",
    });
  });

  it("respects the context window around a contraction", () => {
    const tokens = createTokens(["I", "really", "do", "n't", "know", "why"]);

    expect(buildTokenContext(tokens, 2, 1, 2)).toEqual({
      left_context: "really",
      target: "don't",
      right_context: "know",
    });
  });

  it("handles a contraction at the end of an utterance", () => {
    const tokens = createTokens(["No", "I", "do", "n't"]);

    expect(buildTokenContext(tokens, 2, 5, 2)).toEqual({
      left_context: "No I",
      target: "don't",
      right_context: "",
    });
  });
});
