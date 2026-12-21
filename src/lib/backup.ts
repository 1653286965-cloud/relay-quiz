import { z } from "zod";

export interface WrongEntry {
  questionId: string;
  wrongCount: number;
  firstWrongAt: string;
  lastWrongAt: string;
  mastered: boolean;
  lastSelected: string[];
}

const wrongEntrySchema = z
  .object({
    questionId: z.string().min(1),
    wrongCount: z.number().int().min(1),
    firstWrongAt: z.string().datetime(),
    lastWrongAt: z.string().datetime(),
    mastered: z.boolean(),
    lastSelected: z.array(z.string()).default([])
  })
  .strict();

const backupSchema = z
  .object({
    app: z.literal("relay-quiz"),
    schemaVersion: z.literal(1),
    exportedAt: z.string().datetime(),
    wrongEntries: z.array(wrongEntrySchema)
  })
  .strict()
  .superRefine((backup, context) => {
    const ids = backup.wrongEntries.map((entry) => entry.questionId);
    if (new Set(ids).size !== ids.length) {
      context.addIssue({
        code: "custom",
        path: ["wrongEntries"],
        message: "错题记录中存在重复题目"
      });
    }
  });

export type BackupV1 = z.infer<typeof backupSchema>;

export class BackupValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BackupValidationError";
  }
}

export function createBackup(entries: WrongEntry[], now: Date = new Date()): BackupV1 {
  return {
    app: "relay-quiz",
    schemaVersion: 1,
    exportedAt: now.toISOString(),
    wrongEntries: entries.map((entry) => ({
      ...entry,
      lastSelected: [...entry.lastSelected]
    }))
  };
}

export function parseBackup(text: string, knownQuestionIds?: Set<string>): BackupV1 {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new BackupValidationError("文件不是有效的 JSON 备份");
  }

  const parsed = backupSchema.safeParse(raw);
  if (!parsed.success) {
    throw new BackupValidationError("备份文件格式或版本不受支持");
  }

  if (knownQuestionIds) {
    const unknown = parsed.data.wrongEntries.find((entry) => !knownQuestionIds.has(entry.questionId));
    if (unknown) {
      throw new BackupValidationError(`备份中包含当前题库不存在的题目：${unknown.questionId}`);
    }
  }
  return parsed.data;
}
