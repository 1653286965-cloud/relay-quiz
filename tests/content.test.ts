import { describe, expect, it } from "vitest";

import questionsFile from "../src/data/questions.generated.json";
import studyFile from "../src/data/study.generated.json";
import { FORMULA_SHEETS } from "../src/data/formula-sheets";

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
    expect(studyFile.fills).toHaveLength(48);
    expect(studyFile.fills.reduce((total, item) => total + item.answers.length, 0)).toBe(61);
    expect(studyFile.shorts).toHaveLength(32);
  });

  it("provides separate formula sheets for calculation questions 20 and 21", () => {
    expect(FORMULA_SHEETS.map((sheet) => sheet.id)).toEqual(["q20", "q21"]);
    expect(FORMULA_SHEETS.map((sheet) => sheet.number)).toEqual([20, 21]);

    const items = FORMULA_SHEETS.flatMap((sheet) => sheet.sections.flatMap((section) => section.items));
    expect(items.length).toBeGreaterThanOrEqual(20);
    expect(new Set(items.map((item) => item.id)).size).toBe(items.length);
    expect(items.every((item) => item.label && item.expression && item.note)).toBe(true);

    const q20 = JSON.stringify(FORMULA_SHEETS.find((sheet) => sheet.id === "q20"));
    expect(q20).toContain("K<sub>ss</sub>");
    expect(q20).toContain("5.25");
    expect(q20).toContain("K<sub>sen.近</sub>");
    expect(q20).toContain("K<sub>sen.远</sub>");

    const q21 = JSON.stringify(FORMULA_SHEETS.find((sheet) => sheet.id === "q21"));
    expect(q21).toContain("K<sub>b.min</sub>");
    expect(q21).toContain("Z<sub>set.1</sub><sup>Ⅱ</sup>");
    expect(q21).toContain("1.25");
    expect(q21).toContain("Z<sub>m</sub>");

    const renderedMath = items.flatMap((item) => [item.expression, item.example ?? ""]).join(" ");
    expect(renderedMath).not.toContain("÷");
    expect(items.filter((item) => item.expression.includes('class="frac"')).length).toBeGreaterThanOrEqual(10);
    expect(items.filter((item) => item.example?.includes('class="frac"')).length).toBeGreaterThanOrEqual(8);
  });

  it("uses stable and globally unique identifiers", () => {
    const ids = [
      ...questionsFile.questions.map((question) => question.id),
      ...studyFile.fills.map((item) => item.id),
      ...studyFile.shorts.map((item) => item.id)
    ];
    expect(ids).toHaveLength(269);
    expect(new Set(ids).size).toBe(269);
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

  it("includes all nine classroom-slide fill questions with reviewed answers and analysis", () => {
    const classroomFills = studyFile.fills.filter((item) => item.sourceId === "classroom-01");
    expect(classroomFills.map((item) => item.originalNo)).toEqual([1, 2, 3, 4, 6, 7, 8, 9, 10]);
    expect(classroomFills.map((item) => item.answers)).toEqual([
      ["选择性", "速动性", "灵敏性", "可靠性"],
      ["三相完全星形接线", "两相不完全星形接线", "两相电流差接线"],
      ["零序电流滤过器", "零序电流互感器"],
      ["复变数"],
      ["短路点", "中性点"],
      ["从线路流向母线", "从母线流向线路"],
      ["零", "√3Uₚₕ"],
      ["Σ3I₀−3I₀", "3I₀"],
      ["信号", "跳闸"]
    ]);
    expect(classroomFills.reduce((total, item) => total + item.answers.length, 0)).toBe(20);
    expect(classroomFills.every((item) => item.analysis.length > 30 && item.location.length > 0)).toBe(true);
    expect(classroomFills.every((item) => item.pptRefs?.length === 0)).toBe(true);
  });

  it("uses concise teacher-standard short answers for chapters 1 and 2", () => {
    expect(studyFile.shorts.filter((item) => item.sourceId === "chapter-01")).toHaveLength(20);
    expect(studyFile.shorts.filter((item) => item.sourceId === "chapter-02")).toHaveLength(10);
    expect(studyFile.shorts.filter((item) => item.sourceId === "midterm")).toHaveLength(2);
    expect(studyFile.shorts.every((item) => item.answerBlocks.length > 0)).toBe(true);

    const currentChapterShorts = studyFile.shorts.filter(
      (item) => item.sourceId === "chapter-01" || item.sourceId === "chapter-02"
    );
    for (const item of currentChapterShorts) {
      expect(item.answerBlocks).toHaveLength(1);
      expect(item.answerBlocks[0]).toMatchObject({ type: "paragraph" });
      expect(item.detailBlocks).toEqual([]);
    }

    const q81 = studyFile.shorts.find((item) => item.id === "short:chapter-01:81");
    expect(q81?.answerBlocks[0]).toEqual({
      type: "paragraph",
      text: "①可靠性：不需要动作时不误动（安全性），应动作时不拒动（信赖性）。②选择性：在必要的最小范围内切除故障，尽可能保留非故障部分供电。③速动性：尽快切除故障以限制损坏、低电压持续时间和稳定性风险。④灵敏性：能反映规定范围内各种规定条件下的故障或异常。"
    });

    const q1 = studyFile.shorts.find((item) => item.id === "short:chapter-02:1");
    expect(q1?.answerBlocks[0]).toEqual({
      type: "paragraph",
      text: "①上级Ⅱ段动作电流按下级Ⅰ段定值乘配合可靠系数；有分支时按定义正确引入Kb并取不利值。②动作时间比下级Ⅰ段增加一个级差。③按最小方式本线末端两相短路检验灵敏度。④不足时可考虑与下级Ⅱ段配合、降低动作定值扩大范围，并相应延长时间，重新核验选择性。"
    });

    const q5 = studyFile.shorts.find((item) => item.id === "short:chapter-02:5");
    expect(q5?.answerBlocks[0]).toMatchObject({ type: "paragraph" });
    expect("text" in q5!.answerBlocks[0] ? q5!.answerBlocks[0].text : "").toContain(
      "零序方向元件无相间方向保护那样的近区电压死区"
    );
    expect(currentChapterShorts.every((item) => !JSON.stringify(item).includes("评分建议"))).toBe(true);

    // The midterm keeps its pre-existing structured formula and table answers.
    const q18 = studyFile.shorts.find((item) => item.id === "short:midterm:18");
    const q19 = studyFile.shorts.find((item) => item.id === "short:midterm:19");
    expect(q18?.answerBlocks.some((block) => block.type === "formula")).toBe(true);
    expect(q19?.answerBlocks.some((block) => block.type === "table")).toBe(true);
  });

  it("records source hashes and accurate per-source counts", () => {
    expect(questionsFile.sources).toHaveLength(6);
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
