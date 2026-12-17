interface CorpusToken {
  word: string;
  lemma: string | null;
  pos: string | null;
  position: number;
}

interface PhraseOccurrence {
  startIndex: number;
  endIndexExclusive: number;
}

function isPunctuationToken(token: CorpusToken): boolean {
  return (
    String(token.lemma ?? "").toUpperCase() === "PUNC" ||
    String(token.pos ?? "").startsWith("Y")
  );
}

export function findPhraseOccurrenceAt(
  tokens: CorpusToken[],
  startIndex: number,
  phraseTokens: string[],
): PhraseOccurrence | null {
  let tokenIndex = startIndex;

  for (const phraseToken of phraseTokens) {
    while (
      tokenIndex < tokens.length &&
      isPunctuationToken(tokens[tokenIndex])
    ) {
      tokenIndex++;
    }

    if (
      tokenIndex >= tokens.length ||
      tokens[tokenIndex].word.toLowerCase() !== phraseToken.toLowerCase()
    ) {
      return null;
    }

    tokenIndex++;
  }

  return {
    startIndex,
    endIndexExclusive: tokenIndex,
  };
}

/**
 * Normalises and tokenises a phrase for corpus searches.
 * Preserves internal apostrophes and recognised contraction
 * suffixes with leading apostrophes.
 * Treats other punctuation as separate tokens.
 *
 * Examples:
 * "four? no" → ["four", "?", "no"]
 * "I 'm"     → ["I", "'m"]
 * "do n't"   → ["do", "n't"]
 * "don't"    → ["don't"]
 */
export function tokenizePhrase(query: string): string[] {
  return (
    normalizeQuery(query).match(
      /'(?:m|re|ve|s|d|ll)(?![\p{L}\p{N}])|[\p{L}\p{N}]+(?:'[\p{L}\p{N}]+)*|[^\s]/giu,
    ) || []
  );
}

export function normalizeQuery(query: string): string {
  return query.trim().replace(/[‘’]/g, "'").replace(/[‐‑]/g, "-");
}
