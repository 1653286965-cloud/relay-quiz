import { describe, expect, it } from "vitest";

import questionsFile from "../src/data/questions.generated.json";
import studyFile from "../src/data/study.generated.json";

describe("generated learning content", () => {
  it("contains the complete objective question bank", () => {
    expect(questionsFile.questions).toHaveLength(189);
    expect(
      Object.fromEntries(
        ["single", "multiple", "judgment"].map((type) => [
          type,
          questionsFile.questions.filter((question) => question.type === type).length
        ])
      )
    ).toEqual({ single: 106, multiple: 10, judgment: 73 });
  });

  it("keeps the agreed module counts", () => {
    expect(studyFile.fills).toHaveLength(39);
    expect(studyFile.fills.reduce((total, item) => total + item.answers.length, 0)).toBe(41);
    expect(studyFile.shorts).toHaveLength(22);
  });

  it("uses stable and globally unique identifiers", () => {
    const ids = [
      ...questionsFile.questions.map((question) => question.id),
      ...studyFile.fills.map((item) => item.id),
      ...studyFile.shorts.map((item) => item.id)
    ];
    expect(ids).toHaveLength(250);
    expect(new Set(ids).size).toBe(250);
  });

  it("keeps every objective answer aligned with its available options", () => {
    for (const question of questionsFile.questions) {
      const optionKeys = new Set(question.options.map((option) => option.key));
      expect(question.correctKeys.length).toBeGreaterThan(0);
      expect(question.correctKeys.every((key) => optionKeys.has(key))).toBe(true);
      expect(question.analysis.trim().length).toBeGreaterThan(0);
      expect(question.stem.length).toBeLessThanOrEqual(100);
    }
  });

  it("maps every fill blank to an answer token", () => {
    for (const fill of studyFile.fills) {
      expect(fill.promptParts).toHaveLength(fill.answers.length + 1);
      expect(fill.promptParts.join("____")).toBe(fill.prompt);
      expect(fill.answers.every((answer) => answer.trim().length > 0)).toBe(true);
      expect(fill.analysis.length).toBeGreaterThan(0);
    }

    const doubleBlank = studyFile.fills.find((item) => item.id === "fill:midterm:11");
    expect(doubleBlank?.answers).toEqual(["返回", "小于"]);
    expect(doubleBlank?.promptParts.join("［空］")).toBe(
      "在定时限过电流保护中，继电器返回电流与动作电流之比称为［空］系数，电磁式电流继电器的该系数一般［空］（填“大于”或“小于”）1。"
    );
  });

  it("retains structured short answers including the midterm formula and table", () => {
    expect(studyFile.shorts.filter((item) => item.sourceId === "chapter-01")).toHaveLength(20);
    expect(studyFile.shorts.filter((item) => item.sourceId === "midterm")).toHaveLength(2);
    expect(studyFile.shorts.every((item) => item.answerBlocks.length > 0)).toBe(true);

    const q18 = studyFile.shorts.find((item) => item.id === "short:midterm:18");
    const q19 = studyFile.shorts.find((item) => item.id === "short:midterm:19");
    expect(q18?.answerBlocks.some((block) => block.type === "formula")).toBe(true);
    expect(q19?.answerBlocks.some((block) => block.type === "table")).toBe(true);
  });

  it("records source hashes and accurate per-source counts", () => {
    expect(questionsFile.sources).toHaveLength(5);
    for (const source of questionsFile.sources) {
      expect(source.sha256).toMatch(/^[a-f0-9]{64}$/);
      const questionCount = questionsFile.questions.filter((question) => question.sourceId === source.id).length;
      const fillCount = studyFile.fills.filter((item) => item.sourceId === source.id).length;
      const shortCount = studyFile.shorts.filter((item) => item.sourceId === source.id).length;
      expect(questionCount).toBe(source.counts.objective);
      expect(fillCount).toBe(source.counts.fill);
      expect(shortCount).toBe(source.counts.short);
    }
  });
});
