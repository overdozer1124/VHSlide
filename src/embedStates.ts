// 埋め込みアプリの「途中状態」（docs/embed-apps.md の第2段階）。
// 回答とは別に、回答者本人・作品・埋め込み要素ごとに1つの文字列を持つ。
// Node サーバーと Cloudflare（Directory DO）の両方が、この同じ表と
// 同じ規則を使う。アプリの名前や内容には依存しない（中身は不透明な文字列）。
//
// - 書けるのは本人だけ（作品の参加者。作品の持ち主＝先生は書かない）
// - 読めるのは本人と、その作品のワークシートの回答一覧を読める人
//   （worksheetList が results を返すのと同じ「作品の持ち主」）
// - 作品を完全に削除すると、decks の ON DELETE CASCADE で一緒に消える
import type { HistorySQL } from "./historyStore.ts";
import { SurveyError } from "./surveys.ts";

/** 途中状態の上限（UTF-8 のバイト数）。 */
export const EMBED_STATE_MAX_BYTES = 65_536;
/** 1人が1つの作品に持てる途中状態の数（埋め込み要素の数）。 */
export const EMBED_STATE_PER_AUTHOR = 40;
/** 1つの作品が持てる途中状態の総数。 */
export const EMBED_STATE_PER_DECK = 6_000;
/** 1人あたり1分間の保存回数の上限（サーバー側）。 */
export const EMBED_STATE_SAVES_PER_MINUTE = 120;
const ELEMENT_ID = /^[A-Za-z0-9_-]{1,64}$/;

export const embedStateSchema =
  "CREATE TABLE IF NOT EXISTS embed_states(deck TEXT NOT NULL REFERENCES decks(id) ON DELETE CASCADE,element TEXT NOT NULL,author TEXT NOT NULL,state TEXT NOT NULL,updated INTEGER NOT NULL,PRIMARY KEY(deck,element,author)); CREATE INDEX IF NOT EXISTS embed_states_deck ON embed_states(deck,author);";

export type EmbedStateMeta = {
  element: string;
  respondentId: string;
  name?: string;
  updated: number;
  size: number;
};

export function isEmbedElementId(value: unknown): value is string {
  return typeof value === "string" && ELEMENT_ID.test(value);
}

export function embedStateBytes(state: string): number {
  return new TextEncoder().encode(state).length;
}

function check(ok: unknown, message: string, status = 400): asserts ok {
  if (!ok) throw new SurveyError(status, message);
}

/**
 * /api/decks/<id>/embed-states[/<element>] の処理。
 * - GET  embed-states                       途中状態の一覧（中身なし）。先生は全員分、それ以外は本人の分
 * - GET  embed-states/<element>             本人の途中状態
 * - GET  embed-states/<element>?respondent= 先生だけ：その生徒の途中状態（8.1）
 * - POST embed-states/<element> {state}     本人の途中状態を保存（"" で消す）
 * 呼び出し側で、作品の参加者であること（member / access）と頻度の上限を確かめる。
 */
export function embedStateCommand(
  sql: HistorySQL,
  deck: string,
  actor: string,
  host: boolean,
  method: string,
  element: string | undefined,
  options: { respondent?: string | null; value?: unknown },
): Record<string, unknown> {
  if (element !== undefined)
    check(isEmbedElementId(element), "アプリの指定が正しくありません。", 404);
  if (method === "GET" && element === undefined) {
    const rows = host
      ? [
          ...sql(
            "SELECT s.element,s.author,s.updated,LENGTH(CAST(s.state AS BLOB)) AS size,u.name FROM embed_states s LEFT JOIN users u ON u.id=s.author WHERE s.deck=? ORDER BY s.element,s.author",
            deck,
          ),
        ]
      : [
          ...sql(
            "SELECT element,author,updated,LENGTH(CAST(state AS BLOB)) AS size FROM embed_states WHERE deck=? AND author=? ORDER BY element",
            deck,
            actor,
          ),
        ];
    const states: EmbedStateMeta[] = rows.map((r) => ({
      element: r.element,
      respondentId: r.author,
      ...(host ? { name: r.name || "名前未登録" } : {}),
      updated: r.updated,
      size: r.size,
    }));
    return { states };
  }
  check(element !== undefined, "アプリの指定が正しくありません。", 404);
  if (method === "GET") {
    const respondent = options.respondent || actor;
    // 他人の途中状態を読めるのは、回答一覧を読める先生（作品の持ち主）だけ。
    check(
      respondent === actor || host,
      "ほかの人のアプリの状態は見られません。",
      403,
    );
    const row = [
      ...sql(
        "SELECT state,updated FROM embed_states WHERE deck=? AND element=? AND author=?",
        deck,
        element,
        respondent,
      ),
    ][0];
    return row
      ? { state: row.state as string, updated: row.updated as number }
      : { state: null };
  }
  check(method === "POST", "この操作には対応していません。", 405);
  // 先生（作品の持ち主）は回答者ではないので、途中状態を書かない。
  check(!host, "アプリの状態を保存できるのは回答する人だけです。", 403);
  const value = options.value as { state?: unknown } | null;
  check(
    value && typeof value === "object" && typeof value.state === "string",
    "入力内容を確認してください。",
  );
  const state = value.state as string;
  check(
    embedStateBytes(state) <= EMBED_STATE_MAX_BYTES,
    "アプリの状態が大きすぎます（64KBまで）。",
    413,
  );
  if (!state) {
    sql(
      "DELETE FROM embed_states WHERE deck=? AND element=? AND author=?",
      deck,
      element,
      actor,
    );
    return { state: null };
  }
  const prior = [
    ...sql(
      "SELECT 1 AS ok FROM embed_states WHERE deck=? AND element=? AND author=?",
      deck,
      element,
      actor,
    ),
  ][0];
  if (!prior) {
    check(
      [
        ...sql(
          "SELECT COUNT(*) AS n FROM embed_states WHERE deck=? AND author=?",
          deck,
          actor,
        ),
      ][0].n < EMBED_STATE_PER_AUTHOR,
      "この作品で保存できるアプリの状態の数を超えています。",
      413,
    );
    check(
      [...sql("SELECT COUNT(*) AS n FROM embed_states WHERE deck=?", deck)][0]
        .n < EMBED_STATE_PER_DECK,
      "この作品で保存できるアプリの状態の数を超えています。",
      413,
    );
  }
  const updated = Date.now();
  sql(
    "INSERT INTO embed_states VALUES(?,?,?,?,?) ON CONFLICT(deck,element,author) DO UPDATE SET state=excluded.state,updated=excluded.updated",
    deck,
    element,
    actor,
    state,
    updated,
  );
  return { updated };
}
