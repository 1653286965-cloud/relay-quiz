import { describe, expect, it } from "vitest";

import { gradeAnswer, type Question } from "../src/lib/grading";

function question(type: Question["type"], correctKeys: string[]): Question {
  return {
    id: `test-${type}`,
    sourceId: "test",
    originalNo: 1,
    type,
    stem: "测试题",
    options: [
      { key: "A", text: "甲" },
      { key: "B", text: "乙" },
      { key: "C", text: "丙" },
      { key: "D", text: "丁" }
    ],
    correctKeys,
    analysis: "测试解析",
    location: "测试考点"
  };
}

describe("gradeAnswer", () => {
  it("marks an exactly matching single choice as correct", () => {
    expect(gradeAnswer(question("single", ["B"]), ["B"])).toEqual({
      correct: true,
      normalizedSelected: ["B"]
    });
  });

  it("marks a different single choice as wrong", () => {
    expect(gradeAnswer(question("single", ["B"]), ["C"]).correct).toBe(false);
  });

  it("does not accept a partial set for multiple choice", () => {
    expect(gradeAnswer(question("multiple", ["A", "C", "D"]), ["A", "C"]).correct).toBe(false);
  });

  it("does not accept extra selections for multiple choice", () => {
    expect(gradeAnswer(question("multiple", ["A", "C"]), ["A", "B", "C"]).correct).toBe(false);
  });

  it("accepts exact multiple-choice answers regardless of selection order", () => {
    expect(gradeAnswer(question("multiple", ["A", "C", "D"]), ["D", "A", "C"])).toEqual({
      correct: true,
      normalizedSelected: ["A", "C", "D"]
    });
  });

  it("grades judgment as a single exact key", () => {
    expect(gradeAnswer(question("judgment", ["A"]), ["A"]).correct).toBe(true);
    expect(gradeAnswer(question("judgment", ["A"]), ["B"]).correct).toBe(false);
  });
});
