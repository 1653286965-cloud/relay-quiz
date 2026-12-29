import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

const questionData = JSON.parse(
  readFileSync(new URL("../src/data/questions.generated.json", import.meta.url), "utf8")
) as { questions: { stem: string; type: string; options: { key: string; text: string }[]; correctKeys: string[]; analysis: string }[] };

test("home exposes four modules and an incorrect objective answer reveals its explanation", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "继电保护刷题" })).toBeVisible();
  await expect(page.getByRole("button", { name: /进入客观题闯关/ })).toContainText("189");
  await expect(page.getByRole("button", { name: /进入填空题识记/ })).toContainText("48");
  await expect(page.getByRole("button", { name: /进入简答题背诵/ })).toContainText("32");
  await expect(page.getByRole("button", { name: /进入公式速记/ })).toContainText("2");

  await page.getByRole("button", { name: /进入客观题闯关/ }).click();
  await page.getByRole("button", { name: "第一章 概述：随机10题" }).click();
  const stem = await page.locator(".question-stem").textContent();
  const question = questionData.questions.find((item) => item.stem === stem);
  expect(question).toBeTruthy();
  if (!question) return;

  if (question.type === "multiple") {
    await page.getByRole("button", { name: new RegExp(`^${question.options[0].key} `) }).click();
    await page.getByRole("button", { name: "提交答案" }).click();
  } else {
    const wrong = question.options.find((option) => !question.correctKeys.includes(option.key))!;
    await page.getByRole("button", { name: new RegExp(`^${wrong.key} `) }).click();
  }
  await expect(page.getByRole("heading", { name: "回答错误" })).toBeVisible();
  await expect(page.getByText(question.analysis)).toBeVisible();
  await expect(page.getByRole("button", { name: "下一题" })).toBeVisible();
  await page.getByRole("button", { name: "下一题" }).click();
  await expect(page.locator(".progress-label")).toHaveText("第 2 / 10 题");
});

test("fill and short modules show highlighted answers and collapse supporting details", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /进入填空题识记/ }).click();
  await page.getByRole("searchbox", { name: "搜索填空题" }).fill("继电器返回电流");
  const fill = page.getByRole("article", { name: /期中测验 第 11 题/ });
  await expect(fill.locator("mark")).toHaveText(["返回", "小于"]);
  await expect(fill.locator("details.analysis-details")).not.toHaveAttribute("open");
  await expect(fill.getByText(/返回系数等于/)).toBeHidden();
  await fill.locator("details.analysis-details > summary").click();
  await expect(fill.getByText(/返回系数等于/)).toBeVisible();

  await page.getByRole("button", { name: "返回首页" }).click();
  await page.getByRole("button", { name: /进入简答题背诵/ }).click();
  await page.getByRole("searchbox", { name: "搜索简答题" }).fill("线路AB末端");
  const short = page.getByRole("article", { name: /期中测验 第 19 题/ });
  await expect(short.getByRole("table")).toContainText("Ⅱ段延时到达后动作");
  await expect(short.locator(".reference-answer mark").first()).toBeVisible();
  await expect(short.locator(".ppt-evidence")).toContainText("第二章 第62页");
});

test("a correct objective answer stays on the question and shows its explanation and PPT evidence", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /进入客观题闯关/ }).click();
  await page.getByRole("button", { name: "第二章 电流保护：随机10题" }).click();
  const stem = await page.locator(".question-stem").textContent();
  const question = questionData.questions.find((item) => item.stem === stem);
  expect(question).toBeTruthy();
  if (!question) return;
  for (const key of question.correctKeys) {
    await page.getByRole("button", { name: new RegExp(`^${key} `) }).click();
  }
  if (question.type === "multiple") {
    await page.getByRole("button", { name: "提交答案" }).click();
  }
  await expect(page.getByRole("heading", { name: "回答正确" })).toBeVisible();
  await expect(page.getByText(question.analysis)).toBeVisible();
  await page.waitForTimeout(700);
  await expect(page.locator(".progress-label")).toHaveText("第 1 / 10 题");
  await expect(page.getByRole("button", { name: "下一题" })).toBeVisible();
  await page.getByRole("button", { name: "下一题" }).click();
  await expect(page.locator(".progress-label")).toHaveText("第 2 / 10 题");
});

test("answer browser exposes highlights, analysis and verified PPT pages without recording a mistake", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /进入客观题闯关/ }).click();
  await page.getByRole("button", { name: /答案对照/ }).click();
  await expect(page.getByRole("heading", { name: "客观题答案对照" })).toBeVisible();
  await expect(page.locator(".bank-card")).toHaveCount(189);
  await page.getByRole("searchbox", { name: "搜索客观题" }).fill("有选择性电流速断的动作电流");
  const card = page.getByRole("article", { name: /第二章 电流保护.*第 35 题/ });
  await expect(card.locator(".bank-option.correct")).toHaveCount(1);
  await expect(card.locator(".ppt-evidence")).toContainText("第二章 第23页");
  await page.getByRole("button", { name: "返回" }).click();
  await expect(page.getByRole("button", { name: /错题本\s*0 道待巩固/ })).toBeVisible();
});

test("production PWA reloads from the offline cache after first load", async ({ page, context }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "继电保护刷题" })).toBeVisible();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole("heading", { name: "继电保护刷题" })).toBeVisible();
  await page.getByRole("button", { name: /进入填空题识记/ }).click();
  await expect(page.getByRole("heading", { name: "填空题识记" })).toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(48);
});

for (const viewport of [
  { name: "phone", width: 390, height: 844 },
  { name: "tablet", width: 820, height: 1180 },
  { name: "desktop", width: 1440, height: 960 }
]) {
  test(`${viewport.name} layout has no horizontal overflow in the four modules`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "继电保护刷题" })).toBeVisible();
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1))
      .toBe(true);

    await page.getByRole("button", { name: /进入简答题背诵/ }).click();
    await page.getByRole("searchbox", { name: "搜索简答题" }).fill("线路AB末端");
    await expect(page.getByRole("table")).toBeVisible();
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1))
      .toBe(true);

    await page.getByRole("button", { name: "返回首页" }).click();
    await page.getByRole("button", { name: /进入公式速记/ }).click();
    await expect(page.getByRole("heading", { name: "公式速记" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "三段式电流保护" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "二段式距离保护" })).toBeVisible();
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1))
      .toBe(true);
    await page.getByRole("button", { name: "第21题 距离保护" }).click();
    await expect(page.getByRole("heading", { name: "三段式电流保护" })).toHaveCount(0);
    await expect(page.getByRole("heading", { name: "二段式距离保护" })).toBeVisible();
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1))
      .toBe(true);
  });
}
