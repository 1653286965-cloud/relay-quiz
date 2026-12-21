import { openDB, type DBSchema, type IDBPDatabase } from "idb";

import type { WrongEntry } from "./backup";

export interface ActiveSession {
  id: string;
  sourceId: "all" | string;
  seed: number;
  questionIds: string[];
  currentIndex: number;
  correctCount: number;
  wrongIds: string[];
  startedAt: string;
}

interface RelayQuizDatabase extends DBSchema {
  wrongEntries: {
    key: string;
    value: WrongEntry;
  };
  kv: {
    key: string;
    value: ActiveSession;
  };
}

export class QuizRepository {
  private constructor(private readonly db: IDBPDatabase<RelayQuizDatabase>) {}

  static async open(name = "relay-quiz"): Promise<QuizRepository> {
    const db = await openDB<RelayQuizDatabase>(name, 1, {
      upgrade(database) {
        if (!database.objectStoreNames.contains("wrongEntries")) {
          database.createObjectStore("wrongEntries", { keyPath: "questionId" });
        }
        if (!database.objectStoreNames.contains("kv")) {
          database.createObjectStore("kv");
        }
      }
    });
    return new QuizRepository(db);
  }

  async close(): Promise<void> {
    this.db.close();
  }

  async getAllWrong(): Promise<WrongEntry[]> {
    return this.db.getAll("wrongEntries");
  }

  async getWrong(questionId: string): Promise<WrongEntry | undefined> {
    return this.db.get("wrongEntries", questionId);
  }

  async recordWrong(questionId: string, selectedKeys: string[], now: Date = new Date()): Promise<WrongEntry> {
    const tx = this.db.transaction("wrongEntries", "readwrite");
    const store = tx.objectStore("wrongEntries");
    const existing = await store.get(questionId);
    const timestamp = now.toISOString();
    const entry: WrongEntry = existing
      ? {
          ...existing,
          wrongCount: existing.wrongCount + 1,
          lastWrongAt: timestamp,
          mastered: false,
          lastSelected: [...new Set(selectedKeys)].sort()
        }
      : {
          questionId,
          wrongCount: 1,
          firstWrongAt: timestamp,
          lastWrongAt: timestamp,
          mastered: false,
          lastSelected: [...new Set(selectedKeys)].sort()
        };
    await store.put(entry);
    await tx.done;
    return entry;
  }

  async setMastered(questionId: string, mastered: boolean): Promise<void> {
    const tx = this.db.transaction("wrongEntries", "readwrite");
    const store = tx.objectStore("wrongEntries");
    const existing = await store.get(questionId);
    if (existing) {
      await store.put({ ...existing, mastered });
    }
    await tx.done;
  }

  async removeWrong(questionId: string): Promise<void> {
    await this.db.delete("wrongEntries", questionId);
  }

  async clearWrong(): Promise<void> {
    await this.db.clear("wrongEntries");
  }

  async replaceWrong(entries: WrongEntry[]): Promise<void> {
    const tx = this.db.transaction("wrongEntries", "readwrite");
    const store = tx.objectStore("wrongEntries");
    await store.clear();
    for (const entry of entries) {
      await store.put(entry);
    }
    await tx.done;
  }

  async getActiveSession(): Promise<ActiveSession | undefined> {
    return this.db.get("kv", "activeSession");
  }

  async saveActiveSession(session: ActiveSession | null): Promise<void> {
    if (session === null) {
      await this.db.delete("kv", "activeSession");
      return;
    }
    await this.db.put("kv", session, "activeSession");
  }
}
