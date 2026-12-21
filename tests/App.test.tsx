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
  it("shows all three learning modules with the agreed counts", async () => {
    render(<App repository={repository} />);
    await screen.findByRole("heading", { name: "继电保护刷题" });

    expect(screen.getByRole("button", { name: /进入客观题闯关/ })).toHaveTextContent("189");
    expect(screen.getByRole("button", { name: /进入填空题识记/ })).toHaveTextContent("39");
    expect(screen.getByRole("button", { name: /进入简答题背诵/ })).toHaveTextContent("22");
    expect(screen.getByText("106 单选 · 10 多选 · 73 判断")).toBeInTheDocument();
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
  });

  it("shows the short reference answer immediately while keeping reminders folded", async () => {
    const user = userEvent.setup();
    render(<App repository={repository} />);
    await screen.findByRole("heading", { name: "继电保护刷题" });
    await user.click(screen.getByRole("button", { name: /进入简答题背诵/ }));
    await screen.findByRole("heading", { name: "简答题背诵" });

    await user.type(screen.getByRole("searchbox", { name: "搜索简答题" }), "四项基本要求");
    const card = screen.getByRole("article", { name: /第一章 概述.*第 81 题/ });
    expect(within(card).getAllByText(/选择性：保护只切除故障元件/)[0]).toBeVisible();
    const reminder = within(card).getByText(/可靠性有两个侧面/);
    expect(reminder.closest("details")).not.toHaveAttribute("open");
    expect(reminder).not.toBeVisible();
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
  });
});

describe("objective practice flow", () => {
  it("advances automatically after a correct single-choice answer", async () => {
    const user = userEvent.setup();
    render(<App repository={repository} seedFactory={() => 123} autoAdvanceMs={5} />);
    await enterObjective(user);
    await user.click(screen.getByRole("button", { name: "第一章 概述：随机10题" }));
    const chapter = questions.filter((question) => question.sourceId === "chapter-01");
    const first = takeQuestions(chapter, 10, 123)[0];

    await screen.findByText(first.stem);
    expect(screen.getByText("第 1 / 10 题")).toBeInTheDocument();
    await answerCorrect(user, first);
    await screen.findByText("第 2 / 10 题");
  });

  it("locks a wrong answer, shows the explanation, and continues only after the button", async () => {
    const user = userEvent.setup();
    render(<App repository={repository} seedFactory={() => 123} autoAdvanceMs={5} />);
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
    render(
      <App
        repository={repository}
        questionBank={[multiple]}
        seedFactory={() => 1}
        autoAdvanceMs={5}
      />
    );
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

  it("finishes with statistics, a round wrong-book and cumulative mistake count", async () => {
    const user = userEvent.setup();
    render(<App repository={repository} seedFactory={() => 123} autoAdvanceMs={2} />);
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
    const firstRender = render(
      <App repository={repository} seedFactory={() => 123} autoAdvanceMs={2} />
    );
    await enterObjective(user);
    await user.click(screen.getByRole("button", { name: "第一章 概述：随机10题" }));
    const chapter = questions.filter((question) => question.sourceId === "chapter-01");
    const ordered = takeQuestions(chapter, 10, 123);
    await screen.findByText(ordered[0].stem);
    const first = ordered[0];
    await answerCorrect(user, first);
    await screen.findByText("第 2 / 10 题");
    firstRender.unmount();

    render(<App repository={repository} seedFactory={() => 999} autoAdvanceMs={2} />);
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
});
