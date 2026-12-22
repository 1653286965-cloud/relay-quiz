import { describe, expect, it } from "vitest";

import questionsFile from "../src/data/questions.generated.json";
import studyFile from "../src/data/study.generated.json";
import pptFile from "../src/data/ppt.generated.json";

describe("verified PPT references", () => {
  it("indexes all five chapter PDFs", () => {
    expect(pptFile.sources.map((source) => source.id)).toEqual([
      "chapter-01",
      "chapter-02",
      "chapter-03",
      "chapter-04",
      "chapter-05"
    ]);
    expect(Object.fromEntries(pptFile.sources.map((source) => [source.id, source.pageCount]))).toEqual({
      "chapter-01": 9,
      "chapter-02": 200,
      "chapter-03": 114,
      "chapter-04": 101,
      "chapter-05": 67
    });
    expect(pptFile.sources.every((source) => /^[a-f0-9]{64}$/.test(source.sha256))).toBe(true);
  });

  it("merges verified direct references into the three learning modules", () => {
    const allItems = [
      ...questionsFile.questions,
      ...studyFile.fills,
      ...studyFile.shorts
    ] as { id: string; pptRefs?: { chapterId: string; page: number; evidence: string }[] }[];
    expect(allItems).toHaveLength(250);
    const mapped = allItems.filter((item) => item.pptRefs && item.pptRefs.length > 0);
    expect(mapped.length).toBeGreaterThan(0);

    for (const item of mapped) {
      expect(new Set(item.pptRefs!.map((ref) => `${ref.chapterId}:${ref.page}`)).size).toBe(item.pptRefs!.length);
      for (const ref of item.pptRefs!) {
        expect(ref.page).toBeGreaterThanOrEqual(1);
        expect(ref.evidence.trim().length).toBeGreaterThan(3);
      }
    }
  });

  it("keeps known direct answer evidence on the correct PPT pages", () => {
    const objective = questionsFile.questions.find((item) => item.id === "q:chapter-02:single:35");
    expect(objective?.pptRefs).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          chapterId: "chapter-02",
          page: 23,
          evidence: expect.stringContaining("末端故障时可能的最大短路电流")
        })
      ])
    );

    const fill = studyFile.fills.find((item) => item.id === "fill:chapter-02:24");
    expect(fill?.pptRefs?.[0]).toMatchObject({ chapterId: "chapter-02", page: 152 });

    const short = studyFile.shorts.find((item) => item.id === "short:midterm:19");
    expect(short?.pptRefs).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ chapterId: "chapter-02", page: 62 })
      ])
    );
  });

  it("reports audited coverage without inventing a reference for every item", () => {
    const refs = new Set(Object.keys(pptFile.referencesByItem));
    expect(refs.size).toBeGreaterThan(20);
    expect(refs.size).toBeLessThan(250);
    expect(pptFile.coverage.total).toBe(250);
    expect(pptFile.coverage.mapped).toBe(refs.size);
    expect(pptFile.coverage.unmapped).toBe(250 - refs.size);
  });
});
