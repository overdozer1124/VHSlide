// 埋め込みアプリの「途中状態」（docs/embed-apps.md の第2段階）。
// 回答とは別に、回答者本人・作品・埋め込み要素ごとに1つの文字列を持つ。
// Node サーバーと Cloudflare（Directory DO）の両方が、この同じ表と
// 同じ規則を使う。アプリの名前や内容には依存しない（中身は不透明な文字列）。
//
// - 書けるのは本人だけ（作品の参加者。作品の持ち主＝先生は書かない）
// - 読めるのは本人と、その作品のワークシートの回答一覧を読める人
//   （worksheetList が results を返すのと同じ「作品の持ち主」）
// - 作品を完全に削除すると、decks の ON DELETE CASCADE で一緒に消える
// - 先生がアプリごとに「生徒に共有する」を有効にしたときだけ、その作品の
//   参加者は全員の途中状態を見られる（embed_shares 表、0.188.0）。
//   名前を隠す設定では、一覧にも中身の取得にも実名と回答者のIDを出さず、
//   作品＋要素＋回答者から作る不透明なキーで扱う。
import type { HistorySQL } from "./historyStore.ts";
import { SurveyError } from "./surveys.ts";
import { accountOrderFor } from "./accountOrder.ts";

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
  "CREATE TABLE IF NOT EXISTS embed_states(deck TEXT NOT NULL REFERENCES decks(id) ON DELETE CASCADE,element TEXT NOT NULL,author TEXT NOT NULL,state TEXT NOT NULL,updated INTEGER NOT NULL,PRIMARY KEY(deck,element,author)); CREATE INDEX IF NOT EXISTS embed_states_deck ON embed_states(deck,author); CREATE TABLE IF NOT EXISTS embed_shares(deck TEXT NOT NULL REFERENCES decks(id) ON DELETE CASCADE,element TEXT NOT NULL,names INTEGER NOT NULL DEFAULT 1,updated INTEGER NOT NULL,PRIMARY KEY(deck,element));";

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

export type EmbedShare = { element: string; names: boolean };

/**
 * 名前を隠して共有するときの回答者の不透明キー。作品＋要素＋回答者IDから
 * 決定的に作る。回答者ID（UUID）そのものは含まず、キーからIDは戻せない。
 */
export function embedShareKey(
  deck: string,
  element: string,
  author: string,
): string {
  const fnv = (text: string, seed: bigint): string => {
    let hash = seed;
    for (let i = 0; i < text.length; i++) {
      hash ^= BigInt(text.charCodeAt(i));
      hash = BigInt.asUintN(64, hash * 0x100000001b3n);
    }
    return hash.toString(16).padStart(16, "0");
  };
  const base = `${deck}:${element}:${author}`;
  return `k${fnv(base, 0xcbf29ce484222325n)}${fnv(`${author}:${element}:${deck}`, 0x84222325cbf29ce4n)}`;
}

function isEmbedShareKey(value: string): boolean {
  return /^k[0-9a-f]{32}$/.test(value);
}

/** 作品の共有設定（要素→設定）。行が無い要素は共有していない。 */
function embedShares(sql: HistorySQL, deck: string): Map<string, EmbedShare> {
  const map = new Map<string, EmbedShare>();
  for (const row of sql(
    "SELECT element,names FROM embed_shares WHERE deck=?",
    deck,
  ))
    map.set(row.element as string, {
      element: row.element as string,
      names: (row.names as number) !== 0,
    });
  return map;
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
    // Within each app, students follow the class account order
    // (the SQL order by element stays; the sort is stable).
    const accountOrder = accountOrderFor(sql, deck);
    const byAccount = (a: Record<string, any>, b: Record<string, any>) =>
      a.element === b.element
        ? accountOrder(String(a.author), String(b.author))
        : 0;
    if (host) {
      const rows = [
        ...sql(
          "SELECT s.element,s.author,s.updated,LENGTH(CAST(s.state AS BLOB)) AS size,u.name FROM embed_states s LEFT JOIN users u ON u.id=s.author WHERE s.deck=? ORDER BY s.element,s.author",
          deck,
        ),
      ].sort(byAccount);
      const states: EmbedStateMeta[] = rows.map((r) => ({
        element: r.element,
        respondentId: r.author,
        name: r.name || "名前未登録",
        updated: r.updated,
        size: r.size,
      }));
      return { states };
    }
    // 本人の分は常に出す。他人の分は、そのアプリが共有中のときだけ。
    // 名前を出す共有では実名とID、隠す共有では不透明キーだけを返す。
    const shares = embedShares(sql, deck);
    const rows = [
      ...sql(
        "SELECT s.element,s.author,s.updated,LENGTH(CAST(s.state AS BLOB)) AS size,u.name FROM embed_states s LEFT JOIN users u ON u.id=s.author WHERE s.deck=? ORDER BY s.element,s.author",
        deck,
      ),
    ].sort(byAccount);
    const states: EmbedStateMeta[] = [];
    for (const r of rows) {
      if (r.author === actor) {
        states.push({
          element: r.element,
          respondentId: r.author,
          updated: r.updated,
          size: r.size,
        });
        continue;
      }
      const share = shares.get(r.element as string);
      if (!share) continue;
      states.push(
        share.names
          ? {
              element: r.element,
              respondentId: r.author,
              name: r.name || "名前未登録",
              updated: r.updated,
              size: r.size,
            }
          : {
              element: r.element,
              respondentId: embedShareKey(deck, r.element as string, r.author as string),
              updated: r.updated,
              size: r.size,
            },
      );
    }
    return { states };
  }
  check(element !== undefined, "アプリの指定が正しくありません。", 404);
  if (method === "GET") {
    let respondent = options.respondent || actor;
    let viaKey = false;
    if (respondent !== actor && isEmbedShareKey(respondent)) {
      // 名前を隠す共有のキーから、実際の回答者を引く。
      const authors = [
        ...sql(
          "SELECT DISTINCT author FROM embed_states WHERE deck=? AND element=?",
          deck,
          element,
        ),
      ];
      const hit = authors.find(
        (r) => embedShareKey(deck, element, r.author as string) === respondent,
      );
      check(hit, "ほかの人のアプリの状態は見られません。", 403);
      respondent = hit!.author as string;
      viaKey = true;
    }
    if (respondent !== actor && !host) {
      // 他人の途中状態は、そのアプリが共有中のときだけ参加者が読める。
      // 名前を隠す共有では、本人のIDを直接指定しては読めない（キーで扱う）。
      const share = embedShares(sql, deck).get(element);
      check(
        share && (share.names || viaKey),
        "ほかの人のアプリの状態は見られません。",
        403,
      );
    }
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

/**
 * /api/decks/<id>/embed-shares[/<element>] の処理（0.188.0）。
 * - GET  embed-shares                    共有中のアプリ一覧 { shares: [{element, names}] }
 * - POST embed-shares/<element> {shared, names}  先生だけ：共有の開始・停止と名前表示の切替
 * 呼び出し側で、作品の参加者であること（member / access）を確かめる。
 * 共有の設定は作品のJSONには含めず、この表だけが持つ。作品の完全削除で
 * decks の ON DELETE CASCADE により一緒に消える。
 */
export function embedShareCommand(
  sql: HistorySQL,
  deck: string,
  host: boolean,
  method: string,
  element: string | undefined,
  options: { value?: unknown },
): Record<string, unknown> {
  if (element !== undefined)
    check(isEmbedElementId(element), "アプリの指定が正しくありません。", 404);
  if (method === "GET") {
    check(element === undefined, "見つかりません。", 404);
    return { shares: [...embedShares(sql, deck).values()] };
  }
  check(method === "POST" && element !== undefined, "この操作には対応していません。", 405);
  check(host, "共有の設定を変えられるのは先生だけです。", 403);
  const value = options.value as { shared?: unknown; names?: unknown } | null;
  check(
    value && typeof value === "object" && typeof value.shared === "boolean",
    "入力内容を確認してください。",
  );
  const names = typeof value.names === "boolean" ? value.names : true;
  if (value.shared === false) {
    sql("DELETE FROM embed_shares WHERE deck=? AND element=?", deck, element);
    return { element, shared: false, names: true };
  }
  sql(
    "INSERT INTO embed_shares VALUES(?,?,?,?) ON CONFLICT(deck,element) DO UPDATE SET names=excluded.names,updated=excluded.updated",
    deck,
    element,
    names ? 1 : 0,
    Date.now(),
  );
  return { element, shared: true, names };
}
