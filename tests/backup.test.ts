import { describe, expect, it } from "vitest";

import { BackupValidationError, createBackup, parseBackup } from "../src/lib/backup";

const entry = {
  questionId: "q:chapter-01:single:1",
  wrongCount: 3,
  firstWrongAt: "2026-12-21T08:00:00.000Z",
  lastWrongAt: "2026-12-21T09:00:00.000Z",
  mastered: false,
  lastSelected: ["A"]
};

describe("backup format", () => {
  it("round-trips wrong-book entries with a version and timestamp", () => {
    const backup = createBackup([entry], new Date("2026-12-21T10:00:00.000Z"));
    expect(backup).toMatchObject({
      app: "relay-quiz",
      schemaVersion: 1,
      exportedAt: "2026-12-21T10:00:00.000Z"
    });
    expect(parseBackup(JSON.stringify(backup))).toEqual(backup);
  });

  it("rejects malformed JSON", () => {
    expect(() => parseBackup("{not json")).toThrow(BackupValidationError);
  });

  it("rejects an unsupported schema version", () => {
    const backup = createBackup([entry]);
    expect(() => parseBackup(JSON.stringify({ ...backup, schemaVersion: 2 }))).toThrow(
      BackupValidationError
    );
  });

  it("rejects a non-positive wrong count", () => {
    const backup = createBackup([{ ...entry, wrongCount: 0 }]);
    expect(() => parseBackup(JSON.stringify(backup))).toThrow(BackupValidationError);
  });

  it("rejects duplicate question entries", () => {
    const backup = createBackup([entry, { ...entry, wrongCount: 1 }]);
    expect(() => parseBackup(JSON.stringify(backup))).toThrow(BackupValidationError);
  });

  it("rejects entries that are not present in the bundled question bank", () => {
    const backup = createBackup([{ ...entry, questionId: "q:missing" }]);
    expect(() => parseBackup(JSON.stringify(backup), new Set([entry.questionId]))).toThrow(
      BackupValidationError
    );
  });
});
