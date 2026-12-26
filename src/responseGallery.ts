import type { HistorySQL } from "./historyStore.ts";
import { parseDeck } from "./model.ts";
import type { Slide } from "./model.ts";
import {
  authorKeyFor,
  deleteGalleryShares,
  galleryShareViews,
} from "./editSlides.ts";
import type { EditShareView } from "./editSlides.ts";
import { worksheetList } from "./worksheets.ts";
import type { WorksheetView } from "./worksheets.ts";
import { surveyList, SurveyError } from "./surveys.ts";
import type { SurveyView } from "./surveys.ts";
export type GalleryCard = {
  id: string;
  name: string;
  email?: string;
  updated: number;
  /** Opaque key equal for one student's cards in every gallery of the
   * deck (and for their shared edited slides), so viewers can group a
   * student's answers together without learning who they are. Absent
   * on snapshots stored before it was introduced. */
  authorKey?: string;
  worksheets: WorksheetView[];
  surveys: SurveyView[];
};
export type ResponseGallery = {
  slide: Slide;
  cards: GalleryCard[];
  names: boolean;
  live: boolean;
  created: number;
  /** Free-edit slide snapshots the host published for this slide
   * (stage 2b). Stored as their own rows, never inside this
   * snapshot; attached at read time, so unpublishing one takes
   * effect immediately. */
  editSlides?: EditShareView[];
  /** Private preview only: the deck's members who have not answered
   * this slide yet (names, in class account order), so the console
   * can list them as 未回答. Never set on a published gallery. */
  unanswered?: { name: string }[];
};
type Config = {
  participants: string[] | null;
  names: boolean;
  live: boolean;
  aliases?: Record<string, { id: string; number: number }>;
  /** Created automatically so free-edit shares of this slide have
   * a gallery to live in; carries no answer cards of its own. */
  editOnly?: boolean;
};
function check(v: unknown, status: number, message: string): asserts v {
  if (!v) throw new SurveyError(status, message);
}
type BindingLike = Pick<
  import("./model.ts").Element,
  "responseField" | "worksheet" | "survey"
>;
/** The worksheet fields and survey questions a slide collects answers
 * for, from its form bindings. Shared by the gallery builder and the
 * per-slide answer counts. */
export function collectBindings(
  deck: string,
  elements: BindingLike[],
): { fields: Map<string, Set<string>>; questions: Set<string> } {
  const fields = new Map<string, Set<string>>(),
    questions = new Set<string>();
  for (const e of elements) {
    const b = e.responseField;
    if (b?.deckId === deck) {
      if (b.source === "worksheet") {
        if (!fields.has(b.worksheetId)) fields.set(b.worksheetId, new Set());
        fields.get(b.worksheetId)!.add(b.field.id);
      } else questions.add(b.surveyId);
    }
    if (e.worksheet?.deckId === deck)
      fields.set(
        e.worksheet.worksheetId,
        new Set(e.worksheet.fields.map((f) => f.id)),
      );
    if (e.survey?.deckId === deck) questions.add(e.survey.surveyId);
  }
  return { fields, questions };
}
export function galleryBuild(
  sql: HistorySQL,
  deck: string,
  actor: string,
  slide: Slide,
  config: Config,
  privatePreview = false,
): ResponseGallery {
  const { fields, questions } = collectBindings(deck, slide.elements);
  check(
    fields.size || questions.size,
    400,
    "このページに回答欄を配置してください。",
  );
  const sheets = worksheetList(sql, deck, actor, true).filter((s) =>
    fields.has(s.id),
  );
  const surveys = surveyList(sql, deck, actor, true).filter((s) =>
    questions.has(s.id),
  );
  const people = new Map<
    string,
    { name: string; email: string; updated: number }
  >();
  for (const s of [...sheets, ...surveys])
    for (const r of s.results?.responses ?? []) {
      if (config.participants && !config.participants.includes(r.respondentId))
        continue;
      const p = people.get(r.respondentId);
      people.set(r.respondentId, {
        name: r.name,
        email: r.email,
        updated: Math.max(p?.updated ?? 0, r.updated),
      });
    }
  // Cards follow the class account order — the recipients' rank, then
  // member registration order — matching the worksheet results list,
  // never the raw respondent ids.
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
  const accountOrder = (a: string, b: string) => {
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
  // The members who have not answered yet (private preview only):
  // everyone in the deck except the requester and the respondents,
  // in the same class account order as the cards.
  let unanswered: { name: string }[] | undefined;
  if (privatePreview) {
    const missing: string[] = [];
    for (const row of sql("SELECT user_id FROM members WHERE deck=?", deck)) {
      const id = row.user_id;
      if (typeof id !== "string" || id === actor || people.has(id)) continue;
      if (config.participants && !config.participants.includes(id)) continue;
      if (!missing.includes(id)) missing.push(id);
    }
    const names = new Map<string, string>();
    if (missing.length)
      for (const row of sql(
        "SELECT u.id AS id,u.name AS name FROM users u JOIN members m ON m.user_id=u.id WHERE m.deck=?",
        deck,
      ))
        if (typeof row.id === "string")
          names.set(row.id, typeof row.name === "string" ? row.name : "");
    unanswered = missing
      .sort(accountOrder)
      .slice(0, 500)
      .map((id) => ({ name: names.get(id) || "名前未登録" }));
  }
  const cards = [...people]
    .sort(([a], [b]) => accountOrder(a, b))
    .slice(0, 500)
    .map(([id, p], index): GalleryCard => {
      const aliases = config.aliases;
      const alias =
        !privatePreview && aliases
          ? (aliases[id] ??
            (aliases[id] = {
              id: crypto.randomUUID(),
              number: Object.keys(aliases).length + 1,
            }))
          : undefined;
      const publicId = privatePreview ? id : (alias?.id ?? `card-${index + 1}`);
      const name =
        privatePreview || config.names
          ? p.name
          : `回答 ${alias?.number ?? index + 1}`;
      return {
        id: publicId,
        name,
        ...(privatePreview ? { email: p.email } : {}),
        updated: p.updated,
        authorKey: authorKeyFor(deck, id),
        worksheets: sheets.map((s) => {
          const { results: _, own: __, summaries: ___, ...definition } = s;
          const own = s.results?.responses.find((r) => r.respondentId === id);
          return {
            ...definition,
            ...(s.sections
              ? {
                  sections: s.sections.filter((section) =>
                    s.fields.some(
                      (field) =>
                        field.sectionId === section.id &&
                        fields.get(s.id)!.has(field.id),
                    ),
                  ),
                }
              : {}),
            fields: s.fields.filter((f) => fields.get(s.id)!.has(f.id)),
            ...(own
              ? {
                  own: {
                    respondentId: publicId,
                    name,
                    email: "",
                    updated: own.updated,
                    values: Object.fromEntries(
                      Object.entries(own.values).filter(
                        ([key]) =>
                          fields.get(s.id)!.has(key) ||
                          (key.endsWith(":reason") &&
                            fields.get(s.id)!.has(key.slice(0, -7)) &&
                            s.fields.some(
                              (f) => f.id === key.slice(0, -7) && f.reason,
                            )),
                      ),
                    ),
                  },
                }
              : {}),
          };
        }),
        surveys: surveys.map((s) => ({
          id: s.id,
          question: s.question,
          kind: s.kind,
          options: s.options,
          status: s.status,
          created: s.created,
          own: s.results?.responses?.find((r) => r.respondentId === id)
            ? (({ choices, text }) => ({ choices, text }))(
                s.results.responses.find((r) => r.respondentId === id)!,
              )
            : undefined,
        })),
      };
    });
  return {
    slide,
    cards,
    names: config.names,
    live: config.live,
    created: Date.now(),
    ...(unanswered ? { unanswered } : {}),
  };
}
/** A frozen snapshot with only its names switched. The shared answers
 * stay the ones the host published: answers saved since then must not
 * become public because of a names change. */
function renameSnapshot(
  sql: HistorySQL,
  deck: string,
  actor: string,
  slide: Slide,
  config: Config,
  snapshot: ResponseGallery,
): ResponseGallery {
  const renamed = { ...snapshot, names: config.names };
  if (!snapshot.cards.length) return renamed;
  const real = new Map<string, string>();
  if (config.names) {
    // Snapshots stored before authorKey existed cannot be matched to
    // their respondents, so those are rebuilt whole.
    if (snapshot.cards.some((card) => !card.authorKey))
      return galleryBuild(sql, deck, actor, slide, config);
    const current = galleryBuild(sql, deck, actor, slide, {
      participants: config.participants,
      names: true,
      live: false,
    });
    for (const card of current.cards) real.set(card.authorKey!, card.name);
  }
  const numbers = new Map(
    Object.values(config.aliases ?? {}).map((a) => [a.id, a.number]),
  );
  return {
    ...renamed,
    cards: snapshot.cards.map((card, index) => {
      const name =
        (card.authorKey && real.get(card.authorKey)) ||
        `回答 ${numbers.get(card.id) ?? index + 1}`;
      return {
        ...card,
        name,
        worksheets: card.worksheets.map((sheet) =>
          sheet.own ? { ...sheet, own: { ...sheet.own, name } } : sheet,
        ),
      };
    }),
  };
}
export function galleryCommand(
  sql: HistorySQL,
  deck: string,
  actor: string,
  host: boolean,
  action: string,
  value: Record<string, unknown>,
): {
  gallery: ResponseGallery | null;
  galleries?: ResponseGallery[];
  counts?: Record<string, number>;
} {
  sql(
    "CREATE TABLE IF NOT EXISTS response_gallery(deck TEXT PRIMARY KEY REFERENCES decks(id) ON DELETE CASCADE,slide TEXT NOT NULL,config TEXT NOT NULL,snapshot TEXT NOT NULL)",
  );
  const row = [...sql("SELECT * FROM response_gallery WHERE deck=?", deck)][0];
  const stored = (): {
    slides: Slide[];
    configs: Config[];
    snapshots: ResponseGallery[];
  } => {
    if (!row) return { slides: [], configs: [], snapshots: [] };
    const slides = JSON.parse(row.slide),
      configs = JSON.parse(row.config),
      snapshots = JSON.parse(row.snapshot);
    return {
      slides: Array.isArray(slides) ? slides : [slides],
      configs: Array.isArray(configs) ? configs : [configs],
      snapshots: Array.isArray(snapshots) ? snapshots : [snapshots],
    };
  };
  const save = (data: ReturnType<typeof stored>) => {
    if (!data.slides.length) {
      sql("DELETE FROM response_gallery WHERE deck=?", deck);
      return;
    }
    sql(
      "INSERT INTO response_gallery VALUES(?,?,?,?) ON CONFLICT(deck) DO UPDATE SET slide=excluded.slide,config=excluded.config,snapshot=excluded.snapshot",
      deck,
      JSON.stringify(data.slides),
      JSON.stringify(data.configs),
      JSON.stringify(data.snapshots),
    );
  };
  const view = (data: ReturnType<typeof stored>) =>
    data.slides.map((slide, index): ResponseGallery => {
      const config = data.configs[index];
      const gallery = !config.live
        ? data.snapshots[index]
        : galleryBuild(sql, deck, actor, slide, config);
      const shares = galleryShareViews(sql, deck, slide.id);
      return shares.length ? { ...gallery, editSlides: shares } : gallery;
    });
  if (action === "read") {
    const data = stored();
    const galleries = view(data);
    if (row && data.configs.some((config) => config.live)) {
      const encoded = JSON.stringify(
        Array.isArray(JSON.parse(row.config)) ? data.configs : data.configs[0],
      );
      if (encoded !== row.config)
        sql("UPDATE response_gallery SET config=? WHERE deck=?", encoded, deck);
    }
    return { gallery: galleries[0] ?? null, galleries };
  }
  check(host, 403, "共有を操作できるのはホストだけです。");
  if (action === "stop") {
    // Stopping the gallery also takes down its free-edit
    // snapshots: their photo access must end with the publication.
    if (typeof value?.slideId !== "string") {
      sql("DELETE FROM response_gallery WHERE deck=?", deck);
      deleteGalleryShares(sql, deck);
      return { gallery: null, galleries: [] };
    }
    const data = stored();
    const index = data.slides.findIndex((slide) => slide.id === value.slideId);
    if (index >= 0) {
      data.slides.splice(index, 1);
      data.configs.splice(index, 1);
      data.snapshots.splice(index, 1);
      save(data);
    }
    deleteGalleryShares(sql, deck, value.slideId as string);
    return { gallery: data.snapshots[0] ?? null, galleries: data.snapshots };
  }
  if (action === "update") {
    // Switches the names of a running share in place.
    check(
      typeof value?.names === "boolean",
      400,
      "設定を確認してください。",
    );
    const data = stored();
    const index = data.slides.findIndex((slide) => slide.id === value.slideId);
    check(index >= 0, 404, "共有が見つかりません。");
    const config = data.configs[index];
    config.names = value.names;
    if (!config.live)
      data.snapshots[index] = renameSnapshot(
        sql,
        deck,
        actor,
        data.slides[index],
        config,
        data.snapshots[index],
      );
    // Building the live galleries may number new respondents, so the
    // configs are saved after it.
    const galleries = view(data);
    save(data);
    return { gallery: galleries[0] ?? null, galleries };
  }
  if (action === "counts") {
    const list = (value as { slides?: unknown })?.slides;
    check(
      Array.isArray(list) && list.length <= 200,
      400,
      "スライドを確認してください。",
    );
    const sheets = worksheetList(sql, deck, actor, true);
    const surveys = surveyList(sql, deck, actor, true);
    const counts: Record<string, number> = {};
    for (const item of list as {
      id?: unknown;
      elements?: unknown;
    }[]) {
      if (
        !item ||
        typeof item.id !== "string" ||
        !Array.isArray(item.elements)
      )
        continue;
      const { fields, questions } = collectBindings(
        deck,
        item.elements as BindingLike[],
      );
      if (!fields.size && !questions.size) continue;
      const people = new Set<string>();
      for (const s of sheets)
        if (fields.has(s.id))
          for (const r of s.results?.responses ?? []) people.add(r.respondentId);
      for (const s of surveys)
        if (questions.has(s.id))
          for (const r of s.results?.responses ?? []) people.add(r.respondentId);
      if (people.size) counts[item.id] = people.size;
    }
    return { gallery: null, counts };
  }
  check(
    action === "preview" || action === "publish",
    404,
    "操作が見つかりません。",
  );
  check(value && typeof value === "object", 400, "設定を確認してください。");
  const input = value.slide as Slide;
  check(
    input && Array.isArray(input.elements),
    400,
    "ページを選択してください。",
  );
  let slide: Slide;
  try {
    slide = parseDeck(
      JSON.stringify({
        version: 1,
        title: "回答の共有",
        slides: [
          {
            ...input,
            x: 0,
            y: 0,
            sheetId: undefined,
            speakerNotes: undefined,
            elements: input.elements.map((e) => ({ ...e, link: undefined })),
          },
        ],
      }),
    ).slides[0];
  } catch {
    throw new SurveyError(400, "ページの形式を確認してください。");
  }
  const config: Config = {
    participants:
      value.participants === null || value.participants === undefined
        ? null
        : (value.participants as string[]),
    names: value.names === true,
    live: value.live === true,
    ...(action === "publish" ? { aliases: {} } : {}),
  };
  check(
    config.participants === null ||
      (Array.isArray(config.participants) &&
        config.participants.length > 0 &&
        config.participants.length <= 500 &&
        config.participants.every(
          (id) => typeof id === "string" && id.length <= 100,
        )),
    400,
    "共有する回答を選択してください。",
  );
  const gallery = galleryBuild(
    sql,
    deck,
    actor,
    slide,
    config,
    action === "preview",
  );
  if (action === "publish") {
    const snapshot = galleryBuild(sql, deck, actor, slide, config);
    const data =
      value.append === true
        ? stored()
        : { slides: [], configs: [], snapshots: [] };
    let index = data.slides.findIndex((existing) => existing.id === slide.id);
    if (index < 0) {
      check(data.slides.length < 50, 400, "共有できるスライドは50枚までです。");
      index = data.slides.length;
    }
    data.slides[index] = slide;
    data.configs[index] = config;
    data.snapshots[index] = snapshot;
    save(data);
    return { gallery: snapshot, galleries: data.snapshots };
  }
  return { gallery };
}

/** Ensure a published gallery exists for a free-edit definition's
 * source slide, so its gallery shares have somewhere to appear.
 * Creates an empty, edit-only entry when the slide has none; a
 * real gallery the host already published is left untouched. */
export function ensureEditGallery(
  sql: HistorySQL,
  deck: string,
  slide: Slide,
) {
  sql(
    "CREATE TABLE IF NOT EXISTS response_gallery(deck TEXT PRIMARY KEY REFERENCES decks(id) ON DELETE CASCADE,slide TEXT NOT NULL,config TEXT NOT NULL,snapshot TEXT NOT NULL)",
  );
  const row = [...sql("SELECT * FROM response_gallery WHERE deck=?", deck)][0];
  const data = row
    ? ((): { slides: Slide[]; configs: Config[]; snapshots: ResponseGallery[] } => {
        const slides = JSON.parse(row.slide),
          configs = JSON.parse(row.config),
          snapshots = JSON.parse(row.snapshot);
        return {
          slides: Array.isArray(slides) ? slides : [slides],
          configs: Array.isArray(configs) ? configs : [configs],
          snapshots: Array.isArray(snapshots) ? snapshots : [snapshots],
        };
      })()
    : { slides: [], configs: [], snapshots: [] };
  if (data.slides.some((s) => s.id === slide.id)) return;
  check(data.slides.length < 50, 400, "共有できるスライドは50枚までです。");
  const clean: Slide = {
    ...slide,
    x: 0,
    y: 0,
    sheetId: undefined,
    speakerNotes: undefined,
    elements: slide.elements.map((e) => ({ ...e, link: undefined })),
  };
  data.slides.push(clean);
  data.configs.push({
    participants: null,
    names: false,
    live: false,
    editOnly: true,
  });
  data.snapshots.push({
    slide: clean,
    cards: [],
    names: false,
    live: false,
    created: Date.now(),
  });
  sql(
    "INSERT INTO response_gallery VALUES(?,?,?,?) ON CONFLICT(deck) DO UPDATE SET slide=excluded.slide,config=excluded.config,snapshot=excluded.snapshot",
    deck,
    JSON.stringify(data.slides),
    JSON.stringify(data.configs),
    JSON.stringify(data.snapshots),
  );
}

/** Drop an edit-only gallery entry once its last free-edit share
 * is gone, so students are not left with an empty gallery. Real
 * galleries (with answer cards) are never pruned here. */
export function pruneEditGallery(
  sql: HistorySQL,
  deck: string,
  source: string,
) {
  if (galleryShareViews(sql, deck, source).length) return;
  const row = [...sql("SELECT * FROM response_gallery WHERE deck=?", deck)][0];
  if (!row) return;
  const slides = JSON.parse(row.slide),
    configs = JSON.parse(row.config),
    snapshots = JSON.parse(row.snapshot);
  const list = {
    slides: Array.isArray(slides) ? slides : [slides],
    configs: Array.isArray(configs) ? configs : [configs],
    snapshots: Array.isArray(snapshots) ? snapshots : [snapshots],
  };
  const index = list.slides.findIndex((s: Slide) => s.id === source);
  if (index < 0 || !list.configs[index]?.editOnly) return;
  list.slides.splice(index, 1);
  list.configs.splice(index, 1);
  list.snapshots.splice(index, 1);
  if (!list.slides.length) {
    sql("DELETE FROM response_gallery WHERE deck=?", deck);
    return;
  }
  sql(
    "UPDATE response_gallery SET slide=?,config=?,snapshot=? WHERE deck=?",
    JSON.stringify(list.slides),
    JSON.stringify(list.configs),
    JSON.stringify(list.snapshots),
    deck,
  );
}
