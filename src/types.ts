export interface Choice {
  letter: string;
  text: string;
}

export interface QuestionWithAnswer {
  id: string;
  category: string;
  question: string;
  choices: Choice[];
  answer: string;
  /** HLE question author (`author_name`); may be empty for some rows. */
  author?: string;
}

export type Question = Omit<QuestionWithAnswer, "answer">;

export interface ModelConfig {
  name: string;
  accuracy: number;
  source: string;
  asOf: string;
}
