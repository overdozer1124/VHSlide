import {
  expireFollow,
  idleFollow,
  publicFollow,
  transitionFollow,
  FollowError,
} from "../src/hostFollow.ts";
import type { FollowState } from "../src/hostFollow.ts";
import { syncFailure } from "../src/syncRecovery.ts";
import { COLLABORATION_PROTOCOL } from "../src/collaborationProtocol.ts";
import {
  pendingAssetSchema,
  imageSources,
  visibleComments,
  assertMediaReferences,
  consumePendingAssets,
} from "../src/mediaVisibility.ts";
import {
  historySchema,
  historyList,
  historySave,
  historyRead,
  historyBeforeChange,
} from "../src/historyStore.ts";
import { backupSnapshot } from "../src/backupData.ts";
import { revisionSchema, revisionQuery } from "../src/backupProtocol.ts";
import {
  parseBackupSnapshot,
  restoredComments,
  BACKUP_METADATA_BYTES,
} from "../src/backupData.ts";
import { applyAuthorizedUpdate } from "../src/authorizeUpdate.ts";
import { AccessError, parseComment } from "../src/permissions.ts";
import type { EditAccess, SlideComment } from "../src/permissions.ts";
import { DurableObject } from "cloudflare:workers";
import * as Y from "yjs";
import { parseDeck } from "../src/model.ts";
import type { Deck } from "../src/model.ts";
import {
  createSharedDeck,
  fromBase64,
  readSharedDeck,
  toBase64,
} from "../src/sharedDeck.ts";
import {
  body,
  HttpError,
  checked,
  concatChunksToBase64,
  directory,
  dumpSqlTables,
  failure,
  input,
  insist,
  internal,
  json,
  one,
  rows,
} from "./common.ts";
import type { Env, Identity } from "./common.ts";

interface Peer extends Identity {
  connection?: string;
  since: number;
  count: number;
  bytes: number;
}
const CHUNK = 64 * 1024;
/** One persistent SQLite document per work. Hibernatable sockets have no idle JS timers. */
export class SlideRoom extends DurableObject<Env> {
  private sql: SqlStorage;
  private document?: Y.Doc;
  private media = new WeakMap<Y.Doc, Set<string>>();
  private updates = 0;
  private lastTouched = 0;
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS snapshot (part INTEGER PRIMARY KEY, data BLOB NOT NULL);
      CREATE TABLE IF NOT EXISTS updates (seq INTEGER PRIMARY KEY AUTOINCREMENT, data BLOB NOT NULL);
      CREATE TABLE IF NOT EXISTS comments (id TEXT PRIMARY KEY, slide TEXT NOT NULL, author TEXT NOT NULL, name TEXT NOT NULL, text TEXT NOT NULL, x REAL NOT NULL, y REAL NOT NULL, created INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS assets (id TEXT PRIMARY KEY, mime TEXT NOT NULL, bytes INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS asset_chunks (asset TEXT NOT NULL REFERENCES assets(id) ON DELETE CASCADE, part INTEGER NOT NULL, data BLOB NOT NULL, PRIMARY KEY(asset,part));
    `);
    this.sql.exec(pendingAssetSchema);
    this.sql.exec(historySchema);
    this.sql.exec(revisionSchema("room"));
    const columns = new Set(
      rows<{ name: string }>(this.sql, "PRAGMA table_info(comments)").map(
        (c) => c.name,
      ),
    );
    for (const [name, type] of [
      ["color", "TEXT NOT NULL DEFAULT '#fff0a6'"],
      ["w", "REAL NOT NULL DEFAULT 0.24"],
      ["h", "REAL NOT NULL DEFAULT 0.30"],
    ])
      if (!columns.has(name))
        this.sql.exec(`ALTER TABLE comments ADD COLUMN ${name} ${type}`);
  }
  private id() {
    return one<{ value: string }>(
      this.sql,
      "SELECT value FROM meta WHERE key='id'",
    )?.value;
  }
  private doc() {
    if (this.document) return this.document;
    insist(this.id(), 404, "作品が見つかりません。");
    const doc = new Y.Doc();
    const parts = rows<{ data: ArrayBuffer }>(
      this.sql,
      "SELECT data FROM snapshot ORDER BY part",
    );
    const size = parts.reduce((n, p) => n + p.data.byteLength, 0),
      data = new Uint8Array(size);
    let offset = 0;
    for (const part of parts) {
      data.set(new Uint8Array(part.data), offset);
      offset += part.data.byteLength;
    }
    Y.applyUpdate(doc, data);
    const updates = rows<{ data: ArrayBuffer }>(
      this.sql,
      "SELECT data FROM updates ORDER BY seq",
    );
    for (const update of updates)
      Y.applyUpdate(doc, new Uint8Array(update.data));
    this.updates = updates.length;
    return (this.document = doc);
  }
  private snapshot(doc: Y.Doc) {
    const data = Y.encodeStateAsUpdate(doc);
    this.sql.exec("DELETE FROM snapshot");
    for (let i = 0; i < data.length; i += CHUNK)
      this.sql.exec(
        "INSERT INTO snapshot VALUES(?,?)",
        i / CHUNK,
        data.slice(i, i + CHUNK).buffer,
      );
    this.sql.exec("DELETE FROM updates");
  }
  private validate(doc: Y.Doc): Deck {
    const raw = JSON.stringify(readSharedDeck(doc));
    insist(
      new TextEncoder().encode(raw).length <= 2_000_000 &&
        Y.encodeStateAsUpdate(doc).length <= 8_000_000,
      413,
      "共有する作品の文字・図形が多すぎます。",
    );
    const deck = parseDeck(raw),
      id = this.id();
    for (const slide of deck.slides)
      for (const e of slide.elements)
        if (e.type === "image") {
          const asset = new RegExp(
            `^/api/decks/${id}/assets/([a-f0-9-]{36})$`,
          ).exec(e.src ?? "");
          insist(
            asset &&
              one(this.sql, "SELECT id FROM assets WHERE id=?", asset[1]),
            400,
            "この作品の写真を使ってください。",
          );
        }
    return deck;
  }
  private currentMedia() {
    const doc = this.doc();
    let result = this.media.get(doc);
    if (!result) {
      result = imageSources(readSharedDeck(doc));
      this.media.set(doc, result);
    }
    return result;
  }
  private ownsPending(asset: string, user: string) {
    return !!one(
      this.sql,
      "SELECT asset FROM pending_asset_access WHERE asset=? AND user_id=?",
      asset,
      user,
    );
  }
  /** The one media-visibility rule, shared by asset reads and by the
   * directory's check for deduplicated images whose bytes it serves. */
  private mediaVisible(asset: string, request: Request) {
    const viewer = request.headers.get("X-Media-User") ?? "";
    return (
      request.headers.get("X-Media-Host") === "1" ||
      this.currentMedia().has(`/api/decks/${this.id()}/assets/${asset}`) ||
      this.ownsPending(asset, viewer)
    );
  }
  private peers() {
    return this.ctx
      .getWebSockets()
      .filter((ws) => ws.readyState === WebSocket.OPEN);
  }
  private followState(): FollowState {
    const row = one<{ value: string }>(
      this.sql,
      "SELECT value FROM meta WHERE key='host_follow'",
    );
    const state: FollowState = row ? JSON.parse(row.value) : idleFollow();
    if (state.active) {
      const expired = expireFollow(state);
      if (!expired.active) {
        const idle = idleFollow(state.revision + 1);
        this.storeFollow(idle);
        return idle;
      }
      // A lapsed presenter delegation ends on its own; the follow
      // itself continues under the host.
      if (expired !== state) this.storeFollow(expired);
      if (
        !this.peers().some((ws) => {
          const p = ws.deserializeAttachment() as Peer;
          return p.connection === state.controller && p.expires > Date.now();
        })
      ) {
        const idle = idleFollow(expired.revision + 1);
        this.storeFollow(idle);
        return idle;
      }
      return expired;
    }
    return state;
  }
  private storeFollow(state: FollowState) {
    this.sql.exec(
      "INSERT OR REPLACE INTO meta(key,value) VALUES('host_follow',?)",
      JSON.stringify(state),
    );
  }
  private sendFollow(requestId?: string) {
    const message = JSON.stringify({
      type: "follow-state",
      state: publicFollow(this.followState()),
      ...(requestId ? { requestId } : {}),
    });
    for (const ws of this.peers()) {
      try {
        ws.send(message);
      } catch {
        ws.close(1011);
      }
    }
  }
  private presence() {
    const peers = this.peers();
    const members = [
      ...new Map(
        peers.map((ws) => {
          const { user } = ws.deserializeAttachment() as Peer;
          return [user.id, { id: user.id, name: user.name }];
        }),
      ).values(),
    ];
    for (const ws of peers) {
      try {
        ws.send(JSON.stringify({ type: "presence", members }));
      } catch {
        ws.close(1011);
      }
    }
  }
  async fetch(request: Request): Promise<Response> {
    try {
      return await this.handle(request);
    } catch (error) {
      return failure(error);
    }
  }
  private async handle(request: Request): Promise<Response> {
    const path = new URL(request.url).pathname;
    if (path === "/init" && request.method === "POST") {
      if (this.id()) return json({ ok: true });
      insist(
        !one(this.sql, "SELECT value FROM meta WHERE key='deleted'"),
        409,
        "削除済みの作品は作成し直せません。",
      );
      const data = await input(request, 3_000_000);
      const deck = parseDeck(JSON.stringify(data.deck));
      const doc = createSharedDeck(deck);
      try {
        this.ctx.storage.transactionSync(() => {
          this.sql.exec("INSERT INTO meta VALUES('id',?)", data.id);
          this.validate(doc);
          this.snapshot(doc);
        });
        this.document = doc;
      } catch (error) {
        doc.destroy();
        throw error;
      }
      return json({ ok: true });
    }
    if (path === "/history" || path.startsWith("/history/")) {
      const sql = (query: string, ...args: (string | number)[]) =>
        this.sql.exec(query, ...args);
      const id = this.id()!;
      if (path !== "/history") {
        const entry = historyList(sql, id).find((e) => e.id === path.slice(9));
        insist(entry, 404, "保存した版が見つかりません。");
        return json({ snapshot: historyRead(sql, id, entry.id) });
      }
      if (request.method === "POST") {
        const data = await input(request, 2000);
        insist(
          typeof data.label === "string" && data.label.length <= 80,
          400,
          "版の名前を確認してください。",
        );
        this.ctx.storage.transactionSync(() =>
          historySave(
            sql,
            id,
            backupSnapshot(
              readSharedDeck(this.doc()),
              rows<SlideComment>(
                this.sql,
                "SELECT * FROM comments ORDER BY created,id",
              ),
              [],
              [],
            ),
            data.label,
          ),
        );
      }
      return json({ entries: historyList(sql, id) });
    }
    if (path === "/suspend" && request.method === "POST") {
      for (const ws of this.peers())
        ws.close(4003, "作品はごみ箱に移動しました。");
      return json({ ok: true });
    }
    if (path === "/backup/revision" && request.method === "GET")
      return json({
        revision:
          one<{ revision: string }>(this.sql, revisionQuery, "room")
            ?.revision ?? "0",
      });
    if (path === "/backup" && request.method === "GET")
      return json({
        revision:
          one<{ revision: string }>(this.sql, revisionQuery, "room")
            ?.revision ?? "0",
        deck: readSharedDeck(this.doc()),
        comments: rows<SlideComment>(
          this.sql,
          "SELECT * FROM comments ORDER BY created,id",
        ),
      });
    if (path === "/restore" && request.method === "POST") {
      const value = await input(request, BACKUP_METADATA_BYTES + 1000);
      insist(
        !one(this.sql, "SELECT value FROM meta WHERE key='deleted'"),
        409,
        "削除済みの復元です。",
      );
      const committed = one<{ value: string }>(
        this.sql,
        "SELECT value FROM meta WHERE key='restore_commit'",
      );
      if (committed) {
        insist(
          committed.value === value.commitHash,
          409,
          "復元内容が一致しません。",
        );
        return json({ ok: true });
      }
      const snapshot = parseBackupSnapshot(value.snapshot),
        doc = createSharedDeck(snapshot.deck);
      try {
        this.validate(doc);
        const comments = restoredComments(snapshot.comments, value.owner);
        this.ctx.storage.transactionSync(() => {
          this.sql.exec(
            "INSERT INTO meta VALUES('restore_commit',?)",
            value.commitHash,
          );
          this.sql.exec("DELETE FROM comments; DELETE FROM updates;");
          this.snapshot(doc);
          for (const c of comments)
            this.sql.exec(
              "INSERT INTO comments(id,slide,author,name,text,x,y,created,color,w,h) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
              c.id,
              c.slide,
              c.author,
              c.name,
              c.text,
              c.x,
              c.y,
              c.created,
              c.color ?? "#fff0a6",
              c.w ?? 0.24,
              c.h ?? 0.3,
            );
        });
        this.document?.destroy();
        this.document = doc;
        this.updates = 0;
      } catch (error) {
        doc.destroy();
        throw error;
      }
      return json({ ok: true });
    }
    if (path === "/delete" && request.method === "POST") {
      for (const ws of this.peers()) ws.close(4003, "作品が削除されました。");
      this.document?.destroy();
      this.document = undefined;
      // Keep the schema and a non-personal tombstone to reject delayed writes.
      this.ctx.storage.transactionSync(() => {
        this.sql.exec(
          "DELETE FROM comments; DELETE FROM asset_chunks; DELETE FROM pending_asset_access; DELETE FROM assets; DELETE FROM updates; DELETE FROM snapshot; DELETE FROM meta; DELETE FROM work_history_parts; DELETE FROM work_history;",
        );
        this.sql.exec("INSERT INTO meta VALUES('deleted','1')");
      });
      await this.ctx.storage.deleteAlarm();
      return json({ ok: true });
    }
    if (path === "/revoke" && request.method === "POST") {
      const data = await input(request);
      for (const ws of this.peers()) {
        const peer = ws.deserializeAttachment() as Peer;
        if (peer.session === data.session || peer.user.id === data.user)
          ws.close(4003, "作品への参加が解除されました。");
      }
      return json({ ok: true });
    }
    if (path === "/roster" && request.method === "POST") {
      for (const ws of this.peers())
        ws.send(JSON.stringify({ type: "roster" }));
      return json({ ok: true });
    }
    if (path === "/permissions" && request.method === "POST") {
      const data = await input(request, 1_500_000);
      for (const ws of this.peers())
        if ((ws.deserializeAttachment() as Peer).user.id === data.user)
          ws.send(JSON.stringify({ type: "access", access: data.access }));
      for (const ws of this.peers())
        ws.send(JSON.stringify({ type: "roster" }));
      return json({ ok: true });
    }
    if (path === "/comments" || /^\/comments\/[a-f0-9-]{36}$/.test(path)) {
      const data = await input(request);
      if (path === "/comments" && data.method === "GET")
        return json({
          comments: visibleComments(
            readSharedDeck(this.doc()),
            rows<SlideComment>(
              this.sql,
              "SELECT * FROM comments ORDER BY created,id",
            ),
            data.host === true,
          ),
        });
      if (
        (path === "/comments" && data.method === "POST") ||
        (path !== "/comments" && data.method === "PUT")
      ) {
        let value;
        try {
          value = parseComment(data.value);
        } catch {
          insist(false, 400, "付箋は1000文字以内で入力してください。");
        }
        insist(
          readSharedDeck(this.doc()).slides.some(
            (slide) => slide.id === value.slide,
          ),
          404,
          "スライドが見つかりません。",
        );
        const id = data.method === "PUT" ? path.slice(10) : crypto.randomUUID();
        const existing = one<SlideComment>(
          this.sql,
          "SELECT * FROM comments WHERE id=?",
          id,
        );
        insist(
          !existing ||
            ((data.host || existing.author === data.user.id) &&
              existing.slide === value.slide),
          403,
          "自分の付箋だけを変更できます。",
        );
        insist(
          existing ||
            one<{ n: number }>(this.sql, "SELECT COUNT(*) AS n FROM comments")!
              .n < 2000,
          413,
          "付箋は作品全体で2000枚までです。",
        );
        this.sql.exec(
          "INSERT INTO comments(id,slide,author,name,text,x,y,created,color,w,h) VALUES(?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET text=excluded.text,x=excluded.x,y=excluded.y,color=excluded.color,w=excluded.w,h=excluded.h",
          id,
          value.slide,
          data.user.id,
          data.user.name,
          value.text,
          value.x,
          value.y,
          Date.now(),
          value.color ?? existing?.color ?? "#fff0a6",
          value.w ?? existing?.w ?? 0.24,
          value.h ?? existing?.h ?? 0.3,
        );
      } else if (data.method === "DELETE") {
        const id = path.slice(10),
          comment = one<SlideComment>(
            this.sql,
            "SELECT * FROM comments WHERE id=?",
            id,
          );
        insist(
          comment && (data.host || comment.author === data.user.id),
          403,
          "自分の付箋だけを削除できます。",
        );
        this.sql.exec("DELETE FROM comments WHERE id=?", id);
      } else return json({ error: "見つかりません。" }, 404);
      for (const ws of this.peers())
        ws.send(JSON.stringify({ type: "comments" }));
      return json({ ok: true });
    }
    const asset = /^\/assets\/([a-f0-9-]{36})$/.exec(path);
    if (asset && request.method === "POST") {
      // Deduplicated images keep their bytes in the directory; the room
      // only records the binding (id, type, size) it needs for document
      // validation and media visibility.
      const shared = request.headers.get("X-Shared-Blob") === "1",
        data = shared
          ? new Uint8Array(0)
          : await body(request, 6_000_000),
        mime = request.headers.get("Content-Type")!;
      const existing = one(
        this.sql,
        "SELECT id FROM assets WHERE id=?",
        asset[1],
      );
      if (existing) return json({ ok: true }, 201);
      this.ctx.storage.transactionSync(() => {
        insist(
          !one(this.sql, "SELECT value FROM meta WHERE key='deleted'"),
          409,
          "削除された作品へ写真は保存できません。",
        );
        this.sql.exec(
          "INSERT INTO assets VALUES(?,?,?)",
          asset[1],
          mime,
          shared
            ? Number(request.headers.get("X-Shared-Bytes") ?? 0)
            : data.length,
        );
        const uploader = request.headers.get("X-Uploaded-By");
        if (uploader)
          this.sql.exec(
            "INSERT INTO pending_asset_access VALUES(?,?)",
            asset[1],
            uploader,
          );
        for (let i = 0; i < data.length; i += CHUNK)
          this.sql.exec(
            "INSERT INTO asset_chunks VALUES(?,?,?)",
            asset[1],
            i / CHUNK,
            data.slice(i, i + CHUNK).buffer,
          );
      });
      return json({ ok: true }, 201);
    }
    const assetCheck = /^\/assets\/([a-f0-9-]{36})\/check$/.exec(path);
    if (assetCheck && request.method === "GET") {
      insist(
        this.mediaVisible(assetCheck[1], request),
        404,
        "写真が見つかりません。",
      );
      return json({ ok: true });
    }
    if (asset && request.method === "GET") {
      insist(
        this.mediaVisible(asset[1], request),
        404,
        "写真が見つかりません。",
      );
      const info = one<{ mime: string; bytes: number }>(
        this.sql,
        "SELECT mime,bytes FROM assets WHERE id=?",
        asset[1],
      );
      insist(info, 404, "写真が見つかりません。");
      const chunks = rows<{ data: ArrayBuffer }>(
        this.sql,
        "SELECT data FROM asset_chunks WHERE asset=? ORDER BY part",
        asset[1],
      );
      return new Response(new Blob(chunks.map((chunk) => chunk.data)), {
        headers: {
          "Content-Type": info.mime,
          "Content-Length": String(info.bytes),
          "Cache-Control": "private, no-store",
        },
      });
    }
    if (path === "/state" && request.method === "GET")
      return json({ state: toBase64(Y.encodeStateAsUpdate(this.doc())) });
    if (path === "/deck-json" && request.method === "GET")
      return json(readSharedDeck(this.doc()));
    if (path === "/internal/migration-export" && request.method === "GET") {
      const dump = dumpSqlTables(this.sql);
      // Asset bodies that live in this room (asset_chunks) travel one per
      // request (the /assets/ route below): reassembling all of them into
      // this single response exceeded the isolate limits on decks with
      // many photos. Most deck assets are shared blobs whose bytes live
      // in the directory (the room holds only the binding, no chunks);
      // those are not listed here — their bodies ride in the directory
      // part's blobData and the importer resolves them through the
      // directory assets table. Downloaders merge the listed bodies back
      // into assetData for the importer.
      const assetIds = rows<{ id: string }>(
        this.sql,
        "SELECT id FROM assets WHERE EXISTS (SELECT 1 FROM asset_chunks WHERE asset = assets.id) ORDER BY id",
      ).map((asset) => asset.id);
      return json({ ...dump, assetIds });
    }
    const assetPart = /^\/internal\/migration-export\/assets\/(.+)$/.exec(path);
    if (assetPart && request.method === "GET") {
      let assetId = assetPart[1];
      try {
        assetId = decodeURIComponent(assetId);
      } catch {
        return json({ error: "アセットが見つかりません。" }, 404);
      }
      const parts = rows<{ data: ArrayBuffer }>(
        this.sql,
        "SELECT data FROM asset_chunks WHERE asset=? ORDER BY part",
        assetId,
      );
      if (!parts.length)
        return json({ error: "アセットが見つかりません。" }, 404);
      return json({
        assetId,
        data: concatChunksToBase64(parts.map((p) => new Uint8Array(p.data))),
      });
    }
    // The chart the host is currently showing the class (stage 4c):
    // the directory builds the sanitized student payload from this,
    // so the share never leaves the server side anywhere else.
    if (path === "/internal/follow-share")
      return json(
        (() => {
          const state = this.followState();
          return state.active &&
            (state.target.mode === "thinking" ||
              state.target.mode === "editslide") &&
            state.share
            ? {
                active: true,
                mode: state.target.mode,
                shareId: state.target.shareId,
                toolId: state.share.toolId,
                defId: state.share.defId,
                owner: state.share.owner,
                showNames: state.share.showNames,
              }
            : { active: false };
        })(),
      );
    if (
      path === "/live" &&
      request.headers.get("Upgrade")?.toLowerCase() === "websocket"
    ) {
      const identity = JSON.parse(
        decodeURIComponent(request.headers.get("X-Identity") || ""),
      ) as Identity;
      insist(
        identity.expires > Date.now(),
        401,
        "サインインし直してください。",
      );
      insist(
        this.peers().length < 50,
        503,
        "この作品の同時参加人数の上限です（50人）。",
      );
      const doc = this.doc(),
        pair = new WebSocketPair(),
        client = pair[0],
        server = pair[1];
      const alarm = await this.ctx.storage.getAlarm();
      if (alarm === null || alarm > identity.expires)
        await this.ctx.storage.setAlarm(identity.expires);
      this.ctx.acceptWebSocket(server);
      server.serializeAttachment({
        ...identity,
        connection: crypto.randomUUID(),
        since: Date.now(),
        count: 0,
        bytes: 0,
      } satisfies Peer);
      server.send(
        JSON.stringify({
          type: "hello",
          protocol: COLLABORATION_PROTOCOL,
          vector: toBase64(Y.encodeStateVector(doc)),
        }),
      );
      server.send(Y.encodeStateAsUpdate(doc));
      server.send(
        JSON.stringify({
          type: "follow-state",
          state: publicFollow(this.followState()),
        }),
      );
      this.presence();
      return new Response(null, { status: 101, webSocket: client });
    }
    return json({ error: "見つかりません。" }, 404);
  }
  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer) {
    // Serialise complete persist/ack cycles; asynchronous metadata calls must not
    // let a stale candidate replace a newer document from another participant.
    await this.ctx.blockConcurrencyWhile(async () => {
      let candidate: Y.Doc | undefined;
      let persistence = false;
      try {
        const peer = ws.deserializeAttachment() as Peer;
        insist(
          peer.expires > Date.now() && ws.readyState === WebSocket.OPEN,
          401,
          "サインインし直してください。",
        );
        insist(
          typeof message === "string" && message.length <= 3_000_000,
          400,
          "通信データが大きすぎます。",
        );
        const value = JSON.parse(message);
        if (value?.type === "follow-control") {
          try {
            if (message.length > 4096)
              throw new FollowError(400, "追従の通信データが大きすぎます。");
            if (value.protocol !== COLLABORATION_PROTOCOL)
              throw new FollowError(409, "ページを再読み込みしてください。");
            const now = Date.now();
            if (peer.since + 60000 <= now) {
              peer.since = now;
              peer.count = 0;
              peer.bytes = 0;
            }
            peer.count++;
            peer.bytes += message.length;
            if (peer.count > 1200 || peer.bytes > 8000000)
              throw new FollowError(
                429,
                "操作が多いため、少し待ってからお試しください。",
              );
            peer.connection ??= crypto.randomUUID();
            ws.serializeAttachment(peer);
            const response = await checked(
              await directory(this.env).fetch(
                internal("/internal/authorize", {
                  session: peer.session,
                  user: peer.user.id,
                  room: this.id(),
                }),
              ),
            );
            const rights = (await response.json()) as { host: boolean };
            const next = transitionFollow(
              this.followState(),
              value,
              {
                host: rights.host,
                connection: peer.connection,
                user: peer.user,
              },
              readSharedDeck(this.doc()),
            );
            this.storeFollow(next);
            if (next.active) {
              const wake = Math.min(
                next.expiresAt,
                next.presenterUntil ?? Infinity,
              );
              const alarm = await this.ctx.storage.getAlarm();
              if (alarm === null || alarm > wake)
                await this.ctx.storage.setAlarm(wake);
            }
            this.sendFollow(value.id);
          } catch (error) {
            ws.send(
              JSON.stringify({
                type: "follow-error",
                requestId:
                  typeof value.id === "string"
                    ? value.id.slice(0, 80)
                    : undefined,
                status:
                  error instanceof FollowError
                    ? error.status
                    : error instanceof HttpError
                      ? error.status
                      : 400,
                message:
                  error instanceof FollowError
                    ? error.message
                    : "追従の操作を受け付けられません。",
              }),
            );
          }
          return;
        }

        insist(
          value.type === "update" &&
            typeof value.id === "string" &&
            value.id.length < 100 &&
            typeof value.update === "string",
          400,
          "通信形式が正しくありません。",
        );
        insist(
          value.protocol === COLLABORATION_PROTOCOL,
          409,
          "新しい権限方式に更新されました。未保存の変更はJSONに保存し、ページを再読み込みしてください。",
        );
        const update = fromBase64(value.update),
          now = Date.now();
        if (peer.since + 60_000 <= now) {
          peer.since = now;
          peer.count = 0;
          peer.bytes = 0;
        }
        peer.count++;
        peer.bytes += update.length;
        insist(
          peer.count <= 1200 && peer.bytes <= 8_000_000,
          429,
          "操作が多いため、少し待ってからお試しください。",
        );
        ws.serializeAttachment(peer);
        const authorization = await checked(
          await directory(this.env).fetch(
            internal("/internal/authorize", {
              session: peer.session,
              user: peer.user.id,
              room: this.id(),
            }),
          ),
        );
        const current = this.doc();
        candidate = new Y.Doc();
        Y.applyUpdate(candidate, Y.encodeStateAsUpdate(current));
        const rights = (await authorization.json()) as {
          access: EditAccess;
          host: boolean;
        };
        applyAuthorizedUpdate(
          current,
          candidate,
          update,
          rights.access,
          rights.host,
        );
        const deck = this.validate(candidate),
          beforeDeck = readSharedDeck(current);
        assertMediaReferences(
          beforeDeck,
          deck,
          rights.host,
          (src) => this.ownsPending(src.split("/").at(-1)!, peer.user.id),
          (slide) =>
            !!one(
              this.sql,
              "SELECT id FROM comments WHERE slide=? LIMIT 1",
              slide,
            ),
        );
        const removedPage = beforeDeck.slides.some(
          (s) => !deck.slides.some((t) => t.id === s.id),
        );
        const snapshot = this.updates >= 199;
        persistence = true;
        this.ctx.storage.transactionSync(() => {
          historyBeforeChange(
            (q, ...args) => this.sql.exec(q, ...args),
            this.id()!,
            readSharedDeck(current),
            deck,
            () =>
              rows<SlideComment>(
                this.sql,
                "SELECT * FROM comments ORDER BY created,id",
              ),
          );
          consumePendingAssets(
            (q, ...a) => this.sql.exec(q, ...a),
            imageSources(deck),
          );
          if (snapshot) this.snapshot(candidate!);
          else
            this.sql.exec(
              "INSERT INTO updates(data) VALUES(?)",
              update.slice().buffer,
            );
        });
        this.updates = snapshot ? 0 : this.updates + 1;
        this.document = candidate;
        candidate = undefined;
        current.destroy();
        // All writes above are committed before ACK. Directory metadata can be
        // retried later without losing the actual slide content.
        for (const other of this.peers())
          if (other !== ws) {
            try {
              other.send(update);
            } catch {
              other.close(1011);
            }
          }
        if (removedPage)
          for (const other of this.peers())
            try {
              other.send(JSON.stringify({ type: "comments" }));
            } catch {
              other.close(1011);
            }
        ws.send(JSON.stringify({ type: "ack", id: value.id }));
        if (now - this.lastTouched >= 5000) {
          this.lastTouched = now;
          await directory(this.env)
            .fetch(
              internal("/internal/touched", {
                id: this.id(),
                title: deck.title,
              }),
            )
            .catch(() => {});
        }
      } catch (error) {
        const response = failure(error),
          value = (await response.json()) as { error: string };
        const recovery = syncFailure(
          error instanceof HttpError ? error.status : undefined,
          persistence,
          error instanceof AccessError,
        );
        try {
          ws.send(
            JSON.stringify({
              type: "error",
              message:
                recovery.retryable && recovery.code !== "rate_limited"
                  ? "クラウドに保存できません。変更を保持して再接続を試みます。"
                  : error instanceof AccessError
                    ? error.message
                    : value.error,
              ...recovery,
            }),
          );
          ws.close(
            recovery.closeCode,
            recovery.retryable
              ? "再接続を待っています。"
              : "JSONを保存してください。",
          );
        } catch {
          /* Socket already closed. */
        }
      } finally {
        candidate?.destroy();
      }
    });
  }
  private endFollowFor(ws: WebSocket) {
    const peer = ws.deserializeAttachment() as Peer;
    const row = one<{ value: string }>(
      this.sql,
      "SELECT value FROM meta WHERE key='host_follow'",
    );
    const state: FollowState = row ? JSON.parse(row.value) : idleFollow();
    if (state.active && state.controller === peer.connection)
      this.storeFollow(idleFollow(state.revision + 1));
  }
  webSocketClose(ws: WebSocket, code: number) {
    this.endFollowFor(ws);
    ws.close(
      code === 1000 || (code >= 3000 && code <= 4999) ? code : 1000,
      "接続を終了しました。",
    );
    this.presence();
    this.sendFollow();
  }
  webSocketError(ws: WebSocket) {
    this.endFollowFor(ws);
    ws.close(1011);
    this.presence();
    this.sendFollow();
  }
  async alarm() {
    let next = Infinity;
    for (const ws of this.peers()) {
      const peer = ws.deserializeAttachment() as Peer;
      if (peer.expires <= Date.now())
        ws.close(4001, "サインインし直してください。");
      else next = Math.min(next, peer.expires);
    }
    this.sendFollow();
    const follow = this.followState();
    if (follow.active)
      next = Math.min(next, follow.expiresAt, follow.presenterUntil ?? Infinity);
    if (Number.isFinite(next)) await this.ctx.storage.setAlarm(next);
  }
}
