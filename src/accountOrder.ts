import type { HistorySQL } from "./historyStore.ts";

/** The class account order used across the app (response gallery,
 * edit-slide answers): the recipients' rank — the order accounts
 * were loaded into the deck — first, then member registration
 * order, then the id itself. Never the raw user ids alone, whose
 * string order means nothing to a teacher. */
export function accountOrderFor(
  sql: HistorySQL,
  deck: string,
): (a: string, b: string) => number {
  const ranks = new Map<string, number>();
  for (const row of sql(
    "SELECT user_id,MIN(rank) AS rank FROM recipients WHERE deck=? AND user_id IS NOT NULL GROUP BY user_id",
    deck,
  ))
    if (typeof row.user_id === "string" && typeof row.rank === "number")
      ranks.set(row.user_id, row.rank);
  const memberOrder = new Map<string, number>();
  for (const row of sql("SELECT rowid,user_id FROM members WHERE deck=?", deck))
    if (typeof row.user_id === "string" && typeof row.rowid === "number")
      memberOrder.set(row.user_id, row.rowid);
  return (a: string, b: string) => {
    const rankA = ranks.get(a),
      rankB = ranks.get(b);
    if ((rankA === undefined) !== (rankB === undefined))
      return rankA === undefined ? 1 : -1;
    if (rankA !== undefined && rankB !== undefined && rankA !== rankB)
      return rankA - rankB;
    const memberA = memberOrder.get(a),
      memberB = memberOrder.get(b);
    if ((memberA === undefined) !== (memberB === undefined))
      return memberA === undefined ? 1 : -1;
    if (memberA !== undefined && memberB !== undefined && memberA !== memberB)
      return memberA - memberB;
    return a.localeCompare(b);
  };
}
