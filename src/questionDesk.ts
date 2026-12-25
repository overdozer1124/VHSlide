import { api } from "./cloud";
import type { SurveyView } from "./surveys";
import type {
  WorksheetField,
  WorksheetResponse,
  WorksheetView,
} from "./worksheets";

/**
 * The shared "question desk": one doorway over the two question
 * systems (surveys and worksheet response fields). Listing and
 * creation go through here so a future third storage only has to be
 * added behind this adapter. Storage itself is unchanged: surveys
 * stay surveys and fields stay worksheet fields.
 */
export type QuestionCategory =
  | "single"
  | "multiple"
  | "text"
  | "drawing"
  | "other";

export type QuestionRef = {
  key: string;
  source: "survey" | "field";
  id: string;
  sheetId?: string;
  sheetTitle?: string;
  title: string;
  category: QuestionCategory;
  options: string[];
};

export function fieldCategory(field: WorksheetField): QuestionCategory {
  switch (field.kind) {
    case "single":
      return "single";
    case "multiple":
      return "multiple";
    case "text":
      return "text";
    case "drawing":
    case "free":
      return "drawing";
    default:
      return "other";
  }
}

export function listQuestions(
  sheets: WorksheetView[],
  surveys: SurveyView[],
): QuestionRef[] {
  const questions: QuestionRef[] = [];
  for (const survey of surveys)
    questions.push({
      key: `survey:${survey.id}`,
      source: "survey",
      id: survey.id,
      title: survey.question,
      category:
        survey.kind === "text"
          ? "text"
          : survey.kind === "multiple"
            ? "multiple"
            : "single",
      options: survey.options,
    });
  for (const sheet of sheets)
    for (const field of sheet.fields)
      questions.push({
        key: `field:${sheet.id}:${field.id}`,
        source: "field",
        id: field.id,
        sheetId: sheet.id,
        sheetTitle: sheet.title,
        title: field.label,
        category: fieldCategory(field),
        options: field.options,
      });
  return questions;
}

/** FNV-1a hash, used to order anonymous lists deterministically. */
export function hashText(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * Order items by a hash of the seed and each item's key. The result
 * is stable for the same question and respondents, but follows
 * neither submission order nor roster order, so an anonymous list
 * cannot be matched back to a person by position.
 */
export function shuffledByHash<T>(
  items: readonly T[],
  seed: string,
  keyOf: (item: T) => string,
): T[] {
  return [...items].sort(
    (a, b) =>
      hashText(`${seed}:${keyOf(a)}`) - hashText(`${seed}:${keyOf(b)}`) ||
      keyOf(a).localeCompare(keyOf(b)),
  );
}

/**
 * Respondents whose choice selection points past the current option
 * list (the options were edited after they answered). Their answers
 * are part of the respondent count but appear in no bar.
 */
export function outOfRangeRespondents(
  options: string[],
  selections: readonly (readonly number[] | undefined)[],
): number {
  let count = 0;
  for (const selection of selections)
    if (selection?.some((i) => i < 0 || i >= options.length)) count++;
  return count;
}

export type NewQuestion = {
  title: string;
  category: "single" | "multiple" | "text" | "drawing";
  options: string[];
};

/** Create a survey (draft) through the existing survey API. */
export async function createSurveyQuestion(
  deckId: string,
  input: NewQuestion,
): Promise<SurveyView[]> {
  if (input.category === "drawing")
    throw new Error("手描きのアンケートは作れません。");
  const kind = input.category;
  const data = await api<{ surveys: SurveyView[] }>(
    `/api/decks/${deckId}/surveys`,
    {
      method: "POST",
      body: JSON.stringify({
        question: input.title,
        kind,
        options: kind === "text" ? [] : input.options,
      }),
    },
  );
  return data.surveys;
}

/**
 * Add a response field through the existing worksheet API, either to
 * an existing sheet or to a newly created one.
 */
export async function createFieldQuestion(
  deckId: string,
  sheetId: string | null,
  sheetTitle: string,
  input: NewQuestion,
): Promise<WorksheetView[]> {
  const field: WorksheetField = {
    id: crypto.randomUUID(),
    label: input.title,
    kind: input.category,
    options:
      input.category === "single" || input.category === "multiple"
        ? input.options
        : [],
    placeholder: "",
    section: "",
    wide: true,
  };
  const data = await api<{ worksheets: WorksheetView[] }>(
    sheetId
      ? `/api/decks/${deckId}/worksheets/${sheetId}/field`
      : `/api/decks/${deckId}/worksheets`,
    {
      method: "POST",
      body: JSON.stringify(
        sheetId
          ? { field }
          : { title: sheetTitle, description: "", fields: [field] },
      ),
    },
  );
  return data.worksheets;
}

/** The respondents of one worksheet field, in roster order. */
export function fieldResponses(
  sheet: WorksheetView,
  fieldId: string,
): WorksheetResponse[] {
  return (sheet.results?.responses ?? []).filter(
    (response) => response.values[fieldId] !== undefined,
  );
}
