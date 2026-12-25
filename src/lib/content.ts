import type { Question } from "./grading";

export interface PptReference {
  chapterId: string;
  chapterTitle: string;
  page: number;
  section: string;
  slideTitle: string;
  evidence: string;
  visual?: boolean;
}

export interface SourceManifest {
  id: string;
  title: string;
  shortTitle: string;
  description: string;
  file: string;
  sha256: string;
  shortFile?: string;
  shortSha256?: string;
  counts: {
    objective: number;
    single: number;
    multiple: number;
    judgment: number;
    fill: number;
    short: number;
  };
}

export interface QuestionBank {
  schemaVersion: number;
  sources: SourceManifest[];
  questions: Question[];
}

export interface ParagraphBlock {
  type: "paragraph";
  label?: string;
  text: string;
}

export interface FormulaBlock {
  type: "formula";
  html: string;
}

export interface TableBlock {
  type: "table";
  headers: string[];
  rows: string[][];
}

export type ContentBlock = ParagraphBlock | FormulaBlock | TableBlock;

export interface FillItem {
  id: string;
  module: "fill";
  sourceId: string;
  originalNo: number;
  prompt: string;
  promptParts: string[];
  answers: string[];
  analysis: string;
  location: string;
  pptRefs?: PptReference[];
}

export interface ShortItem {
  id: string;
  module: "short";
  sourceId: string;
  originalNo: number;
  prompt: string;
  answerBlocks: ContentBlock[];
  detailBlocks: ContentBlock[];
  pptRefs?: PptReference[];
}

export interface StudyContent {
  schemaVersion: number;
  sources: SourceManifest[];
  fills: FillItem[];
  shorts: ShortItem[];
}
