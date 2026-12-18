import { afterAll, beforeAll, describe, expect, it } from "@jest/globals";
import Database from "better-sqlite3";
import {
  buildContractionSearch,
  getLeastFrequentTokenIndex,
} from "./contractionSearchHelpers.ts";

describe("buildContractionSearch", () => {
  let db: Database.Database;

  beforeAll(() => {
    db = new Database(":memory:");

    db.exec(`
      CREATE TABLE words (
        id INTEGER PRIMARY KEY,
        utterance_id INTEGER NOT NULL,
        position INTEGER NOT NULL,
        word TEXT NOT NULL,
        lemma TEXT,
        pos TEXT,
        class TEXT,
        usas TEXT
      );
    `);

    const insert = db.prepare(`
      INSERT INTO words
        (utterance_id, position, word, lemma, pos, class)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    // Single-token contraction
    insert.run(1, 1, "wouldn't", "wouldn't", "VV0", "VERB");

    // Two-token contraction
    insert.run(2, 1, "would", "would", "VM", "VERB");
    insert.run(2, 2, "n't", "not", "XX", "ADV");

    // Three-token contraction
    insert.run(3, 1, "I", "I", "PNP", "PRON");
    insert.run(3, 2, "'d", "would", "VM", "VERB");
    insert.run(3, 3, "'ve", "have", "VHI", "VERB");

    // Non-adjacent tokens
    insert.run(4, 1, "would", "would", "VM", "VERB");
    insert.run(4, 2, "really", "really", "AV0", "ADV");
    insert.run(4, 3, "n't", "not", "XX", "ADV");

    // Contraction with incomplete grammatical annotations
    insert.run(5, 1, "she", "she", "PNP", "PRON");
    insert.run(5, 2, "'s", "be", null, null);

    // Test middle-token anchoring using a double contraction.
    insert.run(6, 1, "he", "he", "PPHS1", "PRON");
    insert.run(6, 2, "'ll", "will", "VM", "VERB");
    insert.run(6, 3, "'ve", "have", "VHI", "VERB");
    insert.run(7, 1, "he", "he", "PPHS1", "PRON");

    db.pragma("query_only = ON");
  });

  afterAll(() => {
    db.close();
  });

  it("matches a single-token contraction", () => {
    const { sql, params } = buildContractionSearch(db, [["wouldn't"]]);

    const results = db.prepare(sql).all(...params);

    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({
      utterance_id: 1,
      position: 1,
      word: "wouldn't",
      targetLength: 1,
      pos: "VV0",
    });
  });

  it("matches a two-token contraction with combined annotations", () => {
    const { sql, params } = buildContractionSearch(db, [["would", "n't"]]);

    const results = db.prepare(sql).all(...params);

    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({
      utterance_id: 2,
      position: 1,
      word: "wouldn't",
      lemma: "would + not",
      pos: "VM + XX",
      class: "VERB + ADV",
      targetLength: 2,
    });
  });

  it("matches a three-token contraction", () => {
    const { sql, params } = buildContractionSearch(db, [["I", "'d", "'ve"]]);

    const results = db.prepare(sql).all(...params);

    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({
      utterance_id: 3,
      position: 1,
      word: "I'd've",
      lemma: "I + would + have",
      pos: "PNP + VM + VHI",
      targetLength: 3,
    });
  });

  it("combines single-token and multi-token matches", () => {
    const { sql, params } = buildContractionSearch(db, [
      ["wouldn't"],
      ["would", "n't"],
    ]);

    const results = db.prepare(sql).all(...params);

    expect(results).toHaveLength(2);
  });

  it("matches regardless of query case", () => {
    const { sql, params } = buildContractionSearch(db, [["WOULD", "N'T"]]);

    const results = db.prepare(sql).all(...params);

    expect(results).toHaveLength(1);
  });

  it("excludes non-adjacent tokens", () => {
    const { sql, params } = buildContractionSearch(db, [["would", "n't"]]);

    const results = db.prepare(sql).all(...params);

    expect(results).not.toContainEqual(
      expect.objectContaining({ utterance_id: 4 }),
    );
  });

  it("returns no matches for absent contractions", () => {
    const { sql, params } = buildContractionSearch(db, [["could", "n't"]]);

    expect(db.prepare(sql).all(...params)).toEqual([]);
  });

  it("preserves available annotations when others are missing", () => {
    const { sql, params } = buildContractionSearch(db, [["she", "'s"]]);

    const results = db.prepare(sql).all(...params);

    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({
      word: "she's",
      lemma: "she + be",
      pos: "PNP + ?",
      class: "PRON + ?",
      usas: null,
      targetLength: 2,
    });
  });

  it("preserves token order and target position with a middle anchor", () => {
    const tokens = ["he", "'ll", "'ve"];

    expect(getLeastFrequentTokenIndex(db, tokens)).toBe(1);

    const { sql, params } = buildContractionSearch(db, [tokens]);
    const results = db.prepare(sql).all(...params);

    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({
      utterance_id: 6,
      position: 1,
      word: "he'll've",
      lemma: "he + will + have",
      pos: "PPHS1 + VM + VHI",
      targetLength: 3,
    });
  });

  describe("getLeastFrequentTokenIndex", () => {
    it("returns zero for a single token", () => {
      expect(getLeastFrequentTokenIndex(db, ["would"])).toBe(0);
    });

    it("selects the less frequent first token", () => {
      expect(getLeastFrequentTokenIndex(db, ["I", "would"])).toBe(0);
    });

    it("selects the less frequent second token", () => {
      expect(getLeastFrequentTokenIndex(db, ["would", "I"])).toBe(1);
    });

    it("selects the least frequent middle token", () => {
      expect(getLeastFrequentTokenIndex(db, ["would", "I", "n't"])).toBe(1);
    });

    it("selects the first token when frequencies are equal", () => {
      expect(getLeastFrequentTokenIndex(db, ["I", "'d"])).toBe(0);
    });

    it("selects a token that has no matches", () => {
      expect(getLeastFrequentTokenIndex(db, ["would", "missing"])).toBe(1);
    });
  });
});
