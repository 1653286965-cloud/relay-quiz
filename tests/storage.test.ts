import { deleteDB } from "idb";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { QuizRepository } from "../src/lib/storage";

const DB_NAME = "relay-quiz-test";
let repository: QuizRepository;

beforeEach(async () => {
  await deleteDB(DB_NAME);
  repository = await QuizRepository.open(DB_NAME);
});

afterEach(async () => {
  await repository.close();
  await deleteDB(DB_NAME);
});

describe("QuizRepository wrong book", () => {
  it("creates a wrong entry with count one", async () => {
    const saved = await repository.recordWrong(
      "q:demo:single:1",
      ["A"],
      new Date("2026-12-21T08:00:00.000Z")
    );
    expect(saved).toEqual({
      questionId: "q:demo:single:1",
      wrongCount: 1,
      firstWrongAt: "2026-12-21T08:00:00.000Z",
      lastWrongAt: "2026-12-21T08:00:00.000Z",
      mastered: false,
      lastSelected: ["A"]
    });
  });

  it("increments every later mistake and keeps the first mistake time", async () => {
    await repository.recordWrong("q:demo:multiple:2", ["B", "A"], new Date("2026-12-21T08:00:00.000Z"));
    const saved = await repository.recordWrong(
      "q:demo:multiple:2",
      ["D"],
      new Date("2026-12-21T09:30:00.000Z")
    );
    expect(saved).toMatchObject({
      wrongCount: 2,
      firstWrongAt: "2026-12-21T08:00:00.000Z",
      lastWrongAt: "2026-12-21T09:30:00.000Z",
      mastered: false
    });
    expect(saved.lastSelected).toEqual(["D"]);
  });

  it("keeps history when mastered and restores it on a later mistake", async () => {
    await repository.recordWrong("q:demo:judgment:3", ["B"], new Date("2026-12-21T08:00:00.000Z"));
    await repository.setMastered("q:demo:judgment:3", true);
    expect(await repository.getWrong("q:demo:judgment:3")).toMatchObject({
      wrongCount: 1,
      mastered: true
    });

    const saved = await repository.recordWrong(
      "q:demo:judgment:3",
      ["B"],
      new Date("2026-12-21T09:00:00.000Z")
    );
    expect(saved).toMatchObject({ wrongCount: 2, mastered: false });
  });

  it("removes one entry without affecting others", async () => {
    await repository.recordWrong("q:a", ["A"], new Date("2026-12-21T08:00:00.000Z"));
    await repository.recordWrong("q:b", ["B"], new Date("2026-12-21T08:00:00.000Z"));
    await repository.removeWrong("q:a");
    expect((await repository.getAllWrong()).map((item) => item.questionId)).toEqual(["q:b"]);
  });

  it("replaces wrong entries transactionally from a backup", async () => {
    await repository.recordWrong("q:old", ["A"], new Date("2026-12-21T08:00:00.000Z"));
    await repository.replaceWrong([
      {
        questionId: "q:restored",
        wrongCount: 4,
        firstWrongAt: "2026-12-01T08:00:00.000Z",
        lastWrongAt: "2026-12-20T08:00:00.000Z",
        mastered: true,
        lastSelected: ["C"]
      }
    ]);
    expect(await repository.getAllWrong()).toEqual([
      {
        questionId: "q:restored",
        wrongCount: 4,
        firstWrongAt: "2026-12-01T08:00:00.000Z",
        lastWrongAt: "2026-12-20T08:00:00.000Z",
        mastered: true,
        lastSelected: ["C"]
      }
    ]);
  });
});

describe("QuizRepository active session", () => {
  it("saves, restores and clears an unfinished practice", async () => {
    const session = {
      id: "session-1",
      sourceId: "all",
      seed: 42,
      questionIds: ["q:a", "q:b", "q:c"],
      currentIndex: 1,
      correctCount: 1,
      wrongIds: [],
      startedAt: "2026-12-21T08:00:00.000Z"
    };
    await repository.saveActiveSession(session);
    expect(await repository.getActiveSession()).toEqual(session);
    await repository.saveActiveSession(null);
    expect(await repository.getActiveSession()).toBeUndefined();
  });
});
