import { describe, expect, it } from "vitest";

import { seededRandom, shuffle, takeQuestions } from "../src/lib/random";

const source = Array.from({ length: 30 }, (_, index) => `q-${index + 1}`);

describe("random practice selection", () => {
  it("returns every item once and never mutates the source", () => {
    const snapshot = [...source];
    const result = shuffle(source, seededRandom(20261221));

    expect(result).toHaveLength(source.length);
    expect(new Set(result)).toEqual(new Set(source));
    expect(source).toEqual(snapshot);
  });

  it("is deterministic for the same seed", () => {
    expect(shuffle(source, seededRandom(7))).toEqual(shuffle(source, seededRandom(7)));
  });

  it("changes order for a different seed", () => {
    expect(shuffle(source, seededRandom(7))).not.toEqual(shuffle(source, seededRandom(8)));
  });

  it("takes a no-repeat sample of the requested size", () => {
    const result = takeQuestions(source, 20, 99);

    expect(result).toHaveLength(20);
    expect(new Set(result).size).toBe(20);
    result.forEach((item) => expect(source).toContain(item));
  });

  it("uses the whole group when the requested size exceeds its length", () => {
    const result = takeQuestions(source.slice(0, 13), 20, 99);
    expect(result).toHaveLength(13);
    expect(new Set(result).size).toBe(13);
  });
});
