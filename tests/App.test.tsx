import { deleteDB } from "idb";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import App from "../src/App";
import questionsFile from "../src/data/questions.generated.json";
import studyFile from "../src/data/study.generated.json";
import type { Question } from "../src/lib/grading";
import { takeQuestions } from "../src/lib/random";
import { QuizRepository } from "../src/lib/storage";

const DB_NAME = "relay-quiz-app-test";
let repository: QuizRepository;
const questions = questionsFile.questions as Question[];

beforeEach(async () => {
  await deleteDB(DB_NAME);
  repository = await QuizRepository.open(DB_NAME);
});

afterEach(async () => {
  await repository.close();
  await deleteDB(DB_NAME);
});

async function enterObjective(user: ReturnType<typeof userEvent.setup>) {
  await screen.findByRole("heading", { name: "继电保护刷题" });
  await user.click(screen.getByRole("button", { name: /进入客观题闯关/ }));
  await screen.findByRole("heading", { name: "客观题闯关" });
}

async function answerCorrect(user: ReturnType<typeof userEvent.setup>, question: Question) {
  for (const key of question.correctKeys) {
    await user.click(screen.getByRole("button", { name: new RegExp(`^${key}`) }));
  }
  if (question.type === "multiple") {
    await user.click(screen.getByRole("button", { name: "提交答案" }));
  }
}

describe("home and study modules", () => {
  it("shows all four learning modules with the agreed counts", async () => {
    render(<App repository={repository} />);
    await screen.findByRole("heading", { name: "继电保护刷题" });

    expect(screen.getByRole("button", { name: /进入客观题闯关/ })).toHaveTextContent("189");
    expect(screen.getByRole("button", { name: /进入填空题识记/ })).toHaveTextContent("48");
    expect(screen.getByRole("button", { name: /进入填空题识记/ })).toHaveTextContent("61 个空");
    expect(screen.getByRole("button", { name: /进入简答题背诵/ })).toHaveTextContent("32");
    expect(screen.getByText("106 单选 · 10 多选 · 73 判断")).toBeInTheDocument();
    expect(screen.getByText("老师标准答案直接可见 · 核心答案高亮")).toBeInTheDocument();
    expect(screen.queryByText(/失分提醒折叠/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /进入公式速记/ })).toHaveTextContent("2");
    expect(screen.getByText("第20题 · 第21题分开背诵")).toBeInTheDocument();
  });

  it("shows formula quick reference with questions 20 and 21 separated", async () => {
    const user = userEvent.setup();
    render(<App repository={repository} />);
    await screen.findByRole("heading", { name: "继电保护刷题" });
    await user.click(screen.getByRole("button", { name: /进入公式速记/ }));
    await screen.findByRole("heading", { name: "公式速记" });

    expect(screen.getByText("显示 2 / 2 组公式")).toBeVisible();
    expect(screen.getByRole("heading", { name: "三段式电流保护" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "二段式距离保护" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "Ⅰ段最小保护范围" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "保护1 · 距离Ⅱ段" })).toBeVisible();
    expect(screen.getByText(/Kb\.min 是分支系数/)).toBeVisible();
    expect(screen.getAllByText("本题").length).toBeGreaterThan(5);
    expect(document.body.textContent).not.toContain("÷");
    expect(document.querySelectorAll(".formula-expression .frac").length).toBeGreaterThan(10);
    expect(document.querySelectorAll(".formula-example .frac").length).toBeGreaterThan(5);

    await user.click(screen.getByRole("button", { name: "第20题 电流保护" }));
    expect(screen.getByText("显示 1 / 2 组公式")).toBeVisible();
    expect(screen.getByRole("heading", { name: "三段式电流保护" })).toBeVisible();
    expect(screen.queryByRole("heading", { name: "二段式距离保护" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "第21题 距离保护" }));
    expect(screen.getByText("显示 1 / 2 组公式")).toBeVisible();
    expect(screen.queryByRole("heading", { name: "三段式电流保护" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "二段式距离保护" })).toBeVisible();
    expect(screen.getByRole("heading", { name: "距离Ⅱ段灵敏度" })).toBeVisible();
  });

  it("renders fill answers highlighted in their original blanks with collapsed analysis", async () => {
    const user = userEvent.setup();
    render(<App repository={repository} />);
    await screen.findByRole("heading", { name: "继电保护刷题" });
    await user.click(screen.getByRole("button", { name: /进入填空题识记/ }));
    await screen.findByRole("heading", { name: "填空题识记" });

    await user.type(screen.getByRole("searchbox", { name: "搜索填空题" }), "继电器返回电流");
    const card = screen.getByRole("article", { name: /期中测验.*第 11 题/ });
    const marks = Array.from(card.querySelectorAll("mark"));
    expect(marks.map((mark) => mark.textContent)).toEqual(["返回", "小于"]);
    expect(marks.every((mark) => mark.tagName === "MARK")).toBe(true);
    expect(within(card).getByText("查看解析").closest("details")).not.toHaveAttribute("open");
    expect(within(card).getByText(/返回系数等于/)).not.toBeVisible();
    await user.click(within(card).getByText("查看解析"));
    await expect(within(card).findByText(/第二章 第2页/)).resolves.toBeVisible();
  });

  it("renders the classroom-slide questions as fill-in items with highlighted answers", async () => {
    const user = userEvent.setup();
    render(<App repository={repository} />);
    await screen.findByRole("heading", { name: "继电保护刷题" });
    await user.click(screen.getByRole("button", { name: /进入填空题识记/ }));
    await screen.findByRole("heading", { name: "填空题识记" });

    await user.type(screen.getByRole("searchbox", { name: "搜索填空题" }), "电抗变换器");
    const card = screen.getByRole("article", { name: /课堂补充填空.*第 4 题/ });
    expect(Array.from(card.querySelectorAll("mark")).map((mark) => mark.textContent)).toEqual(["复变数"]);
    await user.click(within(card).getByText("查看解析"));
    expect(within(card).getByText(/具有阻抗量纲的复数/)).toBeVisible();
  });

  it("shows the concise teacher-standard short answers without old reminders", async () => {
    const user = userEvent.setup();
    render(<App repository={repository} />);
    await screen.findByRole("heading", { name: "继电保护刷题" });
    await user.click(screen.getByRole("button", { name: /进入简答题背诵/ }));
    await screen.findByRole("heading", { name: "简答题背诵" });

    await user.type(screen.getByRole("searchbox", { name: "搜索简答题" }), "四项基本要求");
    const card = screen.getByRole("article", { name: /第一章 概述.*第 81 题/ });
    expect(card).toHaveTextContent("①可靠性：不需要动作时不误动（安全性），应动作时不拒动（信赖性）。");
    expect(within(card).queryByText("失分提醒与补充")).not.toBeInTheDocument();

    await user.clear(screen.getByRole("searchbox", { name: "搜索简答题" }));
    await user.type(screen.getByRole("searchbox", { name: "搜索简答题" }), "近区电压死区");
    const chapter2Card = screen.getByRole("article", { name: /第二章 电流保护.*第 5 题/ });
    expect(chapter2Card).toHaveTextContent("零序方向元件无相间方向保护那样的近区电压死区");
  });

  it("renders the midterm short-answer formula and table as structured content", async () => {
    const user = userEvent.setup();
    render(<App repository={repository} />);
    await screen.findByRole("heading", { name: "继电保护刷题" });
    await user.click(screen.getByRole("button", { name: /进入简答题背诵/ }));
    await user.type(screen.getByRole("searchbox", { name: "搜索简答题" }), "可靠系数");
    const card = screen.getByRole("article", { name: /期中测验.*第 18 题/ });
    expect(card.querySelector(".formula")).toBeInTheDocument();
    expect(card).toHaveTextContent("Krel");
    expect(card).not.toHaveTextContent("\\frac");

    await user.clear(screen.getByRole("searchbox", { name: "搜索简答题" }));
    await user.type(screen.getByRole("searchbox", { name: "搜索简答题" }), "线路AB末端");
    expect(screen.getByRole("table")).toHaveTextContent("Ⅱ段延时到达后动作");
    expect(screen.getByText(/PPT依据/)).toBeVisible();
    expect(screen.getByText(/第二章 第62页/)).toBeVisible();
  });
});

describe("objective answer browser", () => {
  it("shows answers, analysis and verified PPT evidence without creating practice records", async () => {
    const user = userEvent.setup();
    render(<App repository={repository} />);
    await screen.findByRole("heading", { name: "继电保护刷题" });
    await enterObjective(user);
    await user.click(screen.getByRole("button", { name: /答案对照/ }));
    await screen.findByRole("heading", { name: "客观题答案对照" });
    expect(screen.getByText("显示 189 / 189 题")).toBeVisible();

    await user.type(screen.getByRole("searchbox", { name: "搜索客观题" }), "有选择性电流速断的动作电流");
    const card = screen.getByRole("article", { name: /第二章 电流保护.*第 35 题/ });
    expect(card).toHaveTextContent("本线路末端最大短路电流");
    expect(card).toHaveTextContent("末端故障时可能的最大短路电流");
    expect(card.querySelectorAll(".bank-option.correct").length).toBe(1);
    expect(within(card).getByText(/PPT依据/)).toBeVisible();
    expect(within(card).getByText(/第二章 第23页/)).toBeVisible();
    expect(await repository.getActiveSession()).toBeUndefined();
    expect(await repository.getAllWrong()).toEqual([]);
  });

  it("filters the read-only bank by question type", async () => {
    const user = userEvent.setup();
    render(<App repository={repository} />);
    await screen.findByRole("heading", { name: "继电保护刷题" });
    await enterObjective(user);
    await user.click(screen.getByRole("button", { name: /答案对照/ }));
    await user.click(screen.getByRole("button", { name: "多选题" }));
    expect(screen.getByText("显示 10 / 189 题")).toBeVisible();
    expect(screen.getAllByRole("article")).toHaveLength(10);
  });
});

describe("objective practice flow", () => {
  it("shows the answer and explanation after a correct response and waits for manual continuation", async () => {
    const user = userEvent.setup();
    render(<App repository={repository} seedFactory={() => 123} />);
    await enterObjective(user);
    await user.click(screen.getByRole("button", { name: "第一章 概述：随机10题" }));
    const chapter = questions.filter((question) => question.sourceId === "chapter-01");
    const first = takeQuestions(chapter, 10, 123)[0];

    await screen.findByText(first.stem);
    expect(screen.getByText("第 1 / 10 题")).toBeInTheDocument();
    await answerCorrect(user, first);
    await screen.findByText("回答正确");
    expect(screen.getByText(first.analysis)).toBeVisible();
    expect(screen.getByRole("button", { name: "下一题" })).toBeVisible();
    await new Promise((resolve) => window.setTimeout(resolve, 600));
    expect(screen.getByText("第 1 / 10 题")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "下一题" }));
    await screen.findByText("第 2 / 10 题");
  });

  it("locks a wrong answer, shows the explanation, and continues only after the button", async () => {
    const user = userEvent.setup();
    render(<App repository={repository} seedFactory={() => 123} />);
    await enterObjective(user);
    await user.click(screen.getByRole("button", { name: "第一章 概述：随机10题" }));
    const chapter = questions.filter((question) => question.sourceId === "chapter-01");
    const first = takeQuestions(chapter, 10, 123)[0];
    const wrongKey = "ABCD".split("").find((key) => !first.correctKeys.includes(key))!;

    await screen.findByText(first.stem);
    await user.click(screen.getByRole("button", { name: new RegExp(`^${wrongKey}`) }));
    await screen.findByText("回答错误");
    expect(screen.getByText(first.analysis)).toBeVisible();
    expect(screen.getByText("第 1 / 10 题")).toBeInTheDocument();
    expect(await repository.getAllWrong()).toHaveLength(1);
    expect((await repository.getAllWrong())[0].wrongCount).toBe(1);

    await user.click(screen.getByRole("button", { name: "下一题" }));
    await screen.findByText("第 2 / 10 题");
  });

  it("requires exact multiple-choice selection and submits explicitly", async () => {
    const user = userEvent.setup();
    const multiple: Question = {
      id: "q:test:multiple:1",
      sourceId: "midterm",
      originalNo: 1,
      type: "multiple",
      stem: "多选题测试：请选择甲和丙",
      options: [
        { key: "A", text: "甲" },
        { key: "B", text: "乙" },
        { key: "C", text: "丙" },
        { key: "D", text: "丁" }
      ],
      correctKeys: ["A", "C"],
      analysis: "甲和丙正确。",
      location: "测试考点"
    };
    render(<App repository={repository} questionBank={[multiple]} seedFactory={() => 1} />);
    await enterObjective(user);
    await user.click(screen.getByRole("button", { name: "全部题库：全部题目" }));
    await screen.findByText(multiple.stem);

    const submit = screen.getByRole("button", { name: "提交答案" });
    expect(submit).toBeDisabled();
    await user.click(screen.getByRole("button", { name: /^A/ }));
    await user.click(submit);
    await screen.findByText("回答错误");
    expect(screen.getByText(multiple.analysis)).toBeVisible();
    expect((await repository.getAllWrong())[0]).toMatchObject({ wrongCount: 1, lastSelected: ["A"] });
  });

  it("shows full feedback and a result button after a correct multiple-choice submission", async () => {
    const user = userEvent.setup();
    const multiple: Question = {
      id: "q:test:multiple:2",
      sourceId: "midterm",
      originalNo: 2,
      type: "multiple",
      stem: "多选题测试：请选择甲、乙、丁",
      options: [
        { key: "A", text: "甲" },
        { key: "B", text: "乙" },
        { key: "C", text: "丙" },
        { key: "D", text: "丁" }
      ],
      correctKeys: ["A", "B", "D"],
      analysis: "甲、乙、丁正确，丙错误。",
      location: "测试考点",
      pptRefs: [
        {
          chapterId: "chapter-02",
          chapterTitle: "第二章",
          page: 23,
          section: "2.1.3 电流速断保护",
          slideTitle: "动作电流确定原则",
          evidence: "末端故障时可能的最大短路电流"
        }
      ]
    };
    render(<App repository={repository} questionBank={[multiple]} seedFactory={() => 1} />);
    await enterObjective(user);
    await user.click(screen.getByRole("button", { name: "全部题库：全部题目" }));
    for (const key of ["A", "B", "D"]) {
      await user.click(screen.getByRole("button", { name: new RegExp(`^${key}`) }));
    }
    await user.click(screen.getByRole("button", { name: "提交答案" }));
    await screen.findByText("回答正确");
    expect(screen.getByText(multiple.analysis)).toBeVisible();
    expect(screen.getByText(/PPT依据/)).toBeVisible();
    expect(screen.getByText(/第二章 第23页/)).toBeVisible();
    expect(screen.getByRole("button", { name: "查看结果" })).toBeVisible();
    expect(screen.getByText("第 1 / 1 题")).toBeInTheDocument();
  });

  it("finishes with statistics, a round wrong-book and cumulative mistake count", async () => {
    const user = userEvent.setup();
    render(<App repository={repository} seedFactory={() => 123} />);
    await enterObjective(user);
    await user.click(screen.getByRole("button", { name: "第一章 概述：随机10题" }));
    const chapter = questions.filter((question) => question.sourceId === "chapter-01");
    const ordered = takeQuestions(chapter, 10, 123);

    const first = ordered[0];
    const wrongKey = "ABCD".split("").find((key) => !first.correctKeys.includes(key))!;
    await screen.findByText(first.stem);
    await user.click(screen.getByRole("button", { name: new RegExp(`^${wrongKey}`) }));
    await screen.findByText("回答错误");
    await user.click(screen.getByRole("button", { name: "下一题" }));

    for (let index = 1; index < ordered.length; index += 1) {
      const current = ordered[index];
      await screen.findByText(current.stem);
      await answerCorrect(user, current);
      await screen.findByText("回答正确");
      expect(screen.getByText(current.analysis)).toBeVisible();
      await user.click(
        screen.getByRole("button", { name: index === ordered.length - 1 ? "查看结果" : "下一题" })
      );
      if (index < ordered.length - 1) {
        await screen.findByText(`第 ${index + 2} / 10 题`);
      }
    }

    await screen.findByRole("heading", { name: "本轮完成" });
    expect(screen.getByText("答对 9 题")).toBeInTheDocument();
    expect(screen.getByText("答错 1 题")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "本轮错题本" })).toBeInTheDocument();
    expect(screen.getByText(first.stem)).toBeInTheDocument();
    expect(screen.getByText("累计做错 1 次")).toBeInTheDocument();
    expect(await repository.getActiveSession()).toBeUndefined();
  });

  it("restores an unfinished practice after remounting", async () => {
    const user = userEvent.setup();
    const firstRender = render(<App repository={repository} seedFactory={() => 123} />);
    await enterObjective(user);
    await user.click(screen.getByRole("button", { name: "第一章 概述：随机10题" }));
    const chapter = questions.filter((question) => question.sourceId === "chapter-01");
    const ordered = takeQuestions(chapter, 10, 123);
    await screen.findByText(ordered[0].stem);
    const first = ordered[0];
    await answerCorrect(user, first);
    await screen.findByText("回答正确");
    await user.click(screen.getByRole("button", { name: "下一题" }));
    await screen.findByText("第 2 / 10 题");
    firstRender.unmount();

    render(<App repository={repository} seedFactory={() => 999} />);
    await screen.findByRole("heading", { name: "继电保护刷题" });
    await user.click(screen.getByRole("button", { name: /继续上次练习/ }));
    await screen.findByText(ordered[1].stem);
    expect(screen.getByText("第 2 / 10 题")).toBeInTheDocument();
  });
});

describe("wrong-book management", () => {
  it("shows cumulative counts and supports mastering, restoring and removing an entry", async () => {
    const user = userEvent.setup();
    const target = questions.find((question) => question.sourceId === "chapter-01" && question.type === "single")!;
    await repository.recordWrong(target.id, ["A"], new Date("2026-12-20T08:00:00.000Z"));
    await repository.recordWrong(target.id, ["B"], new Date("2026-12-21T09:00:00.000Z"));
    const { unmount } = render(<App repository={repository} />);
    await screen.findByRole("heading", { name: "继电保护刷题" });
    expect(screen.getByText("累计做错次数").parentElement).toHaveTextContent("2");
    await enterObjective(user);
    await user.click(screen.getByRole("button", { name: /错题本1 道待巩固/ }));
    await screen.findByRole("heading", { name: "错题本", level: 1 });

    expect(screen.getByText(target.stem)).toBeVisible();
    const singleCard = screen.getByText(target.stem).closest("article")!;
    const singleOptions = within(singleCard).getByRole("list", { name: "题目选项" });
    expect(within(singleOptions).getAllByRole("listitem")).toHaveLength(target.options.length);
    for (const option of target.options) {
      expect(within(singleOptions).getByText(option.key)).toBeVisible();
      expect(within(singleOptions).getByText(option.text)).toBeVisible();
    }
    expect(screen.getByText("累计做错 2 次")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "标记已掌握" }));
    expect(await screen.findByText("这个分类暂时没有题目")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "已掌握" }));
    expect(screen.getByText(target.stem)).toBeVisible();
    expect(screen.getByRole("button", { name: "移回待巩固" })).toBeVisible();

    vi.spyOn(window, "confirm").mockReturnValue(true);
    await user.click(screen.getByRole("button", { name: /移除/ }));
    expect(await screen.findByText("错题本还是空的")).toBeVisible();
    expect(await repository.getAllWrong()).toEqual([]);
    unmount();
  });

  it("shows every option before the answer is expanded for single multiple and judgment mistakes", async () => {
    const user = userEvent.setup();
    const targets = (["single", "multiple", "judgment"] as const).map(
      (type) => questions.find((question) => question.sourceId === "chapter-01" && question.type === type)!
    );
    for (const target of targets) {
      await repository.recordWrong(target.id, [target.options[0].key], new Date("2026-12-22T08:00:00.000Z"));
    }

    render(<App repository={repository} />);
    await enterObjective(user);
    await user.click(screen.getByRole("button", { name: /错题本3 道待巩固/ }));
    await screen.findByRole("heading", { name: "错题本", level: 1 });

    for (const target of targets) {
      const card = screen.getByText(target.stem).closest("article")!;
      const list = within(card).getByRole("list", { name: "题目选项" });
      expect(within(list).getAllByRole("listitem")).toHaveLength(target.options.length);
      for (const option of target.options) {
        expect(within(list).getByText(option.key)).toBeVisible();
        expect(within(list).getByText(option.text)).toBeVisible();
      }
      expect(within(card).getByText("查看正确答案与解析").closest("details")).not.toHaveAttribute("open");
    }
  });
});
