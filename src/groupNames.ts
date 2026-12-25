import { MAX_DECK_GROUPS } from "./groups";

/** サーバー（groups.ts の cleanName）と同じ整え方。 */
export const cleanGroupName = (value: string) =>
  value.trim().replace(/\s+/g, " ");

/** 送る前に分かる問題の説明。問題がなければ undefined。 */
export function groupNameProblem(
  name: string,
  others: string[],
): string | undefined {
  if (!name) return "グループの名前を入力してください。";
  if (name.length > 20)
    return `グループの名前は20文字までです：「${name}」`;
  if (others.includes(name))
    return `「${name}」が重複しています。別の名前にしてください。`;
}

/** 1行に1つの名前。空行は除く。 */
export function parseGroupNames(text: string): {
  names: string[];
  problem?: string;
} {
  const names = text.split(/\r?\n/).map(cleanGroupName).filter(Boolean);
  if (!names.length)
    return { names, problem: "グループの名前を1行に1つずつ入力してください。" };
  if (names.length > MAX_DECK_GROUPS)
    return {
      names,
      problem: `グループは${MAX_DECK_GROUPS}件までです（いま${names.length}件）。`,
    };
  for (const [index, name] of names.entries()) {
    const problem = groupNameProblem(name, names.slice(0, index));
    if (problem) return { names, problem };
  }
  return { names };
}
