export type QuestionType = "single" | "multiple" | "judgment";

export interface QuestionOption {
  key: string;
  text: string;
}

export interface Question {
  id: string;
  sourceId: string;
  originalNo: number;
  type: QuestionType;
  stem: string;
  options: QuestionOption[];
  correctKeys: string[];
  analysis: string;
  location: string;
  pptRefs?: import("./content").PptReference[];
}

export interface GradeResult {
  correct: boolean;
  normalizedSelected: string[];
}

export function gradeAnswer(
  question: Pick<Question, "type" | "correctKeys">,
  selectedKeys: string[]
): GradeResult {
  const normalizedSelected = [...new Set(selectedKeys)].sort();
  const normalizedCorrect = [...new Set(question.correctKeys)].sort();

  if (normalizedSelected.length !== normalizedCorrect.length) {
    return { correct: false, normalizedSelected };
  }

  return {
    correct: normalizedSelected.every((key, index) => key === normalizedCorrect[index]),
    normalizedSelected
  };
}
