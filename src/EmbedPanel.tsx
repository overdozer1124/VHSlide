import { useEffect, useRef, useState } from "react";
import {
  AppWindow,
  ChevronLeft,
  FileCode2,
  Globe,
  MoreHorizontal,
  Plus,
  Search,
  X,
} from "lucide-react";
import { useActivityPanel } from "./ActivitiesPanel";
import { embedHostName, normalizeEmbedUrl } from "./embedBinding";
import { formatBytes } from "./deckSize";
import type { UserApp } from "./userApps";

/** 最初から入っているアプリ（「配置」でそのまま置ける）。 */
const PRESETS: { name: string; url: string; note: string }[] = [
  {
    name: "テキストマイニング",
    url: "https://vhslide-textmine.overdozer1124.workers.dev/",
    note: "文章を貼ると、よく出る言葉を分析するアプリ",
  },
];

type Mode = "upload" | "url";

/**
 * スライドにWebアプリを埋め込むためのパネル。
 * 一覧（用意されているアプリ＋自分のアプリ）から「配置」で置き、
 * 追加は「アプリを追加」の画面にまとめる（docs/handoff/app-tab-redesign.md）。
 */
export function EmbedPanel({
  onEmbed,
  signedIn,
}: {
  onEmbed: (url: string, label?: string) => void;
  signedIn: boolean;
}) {
  const activity = useActivityPanel();
  const [view, setView] = useState<"list" | "add">("list");
  const [mode, setMode] = useState<Mode>("upload");
  const [query, setQuery] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [addError, setAddError] = useState("");
  const [apps, setApps] = useState<UserApp[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [url, setUrl] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [fromTitle, setFromTitle] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const menuButtons = useRef(new Map<string, HTMLButtonElement>());

  useEffect(() => {
    if (!signedIn) return;
    let live = true;
    fetch("/api/user-apps")
      .then(async (response) => {
        if (!response.ok) throw new Error("load");
        return response.json();
      })
      .then((data) => {
        if (live) setApps(data.apps as UserApp[]);
      })
      .catch(() => {
        if (live) setError("自分のアプリを読み込めませんでした。");
      });
    return () => {
      live = false;
    };
  }, [signedIn]);

  // 「⋯」メニューは外側クリックと Esc で閉じ、閉じたらボタンへ戻す。
  useEffect(() => {
    if (!menuId) return;
    const onPointerDown = (event: PointerEvent) => {
      const wrap = menuButtons.current.get(menuId)?.closest(
        ".embed-card-menu-wrap",
      );
      if (wrap && !wrap.contains(event.target as Node)) {
        setMenuId(null);
        setConfirmId(null);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      setMenuId(null);
      setConfirmId(null);
      menuButtons.current.get(menuId)?.focus();
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("keydown", onKeyDown, true);
    };
  }, [menuId]);

  const place = (target: string, label?: string) => {
    try {
      onEmbed(normalizeEmbedUrl(target), label);
      activity.close();
    } catch (e) {
      setError((e as Error).message);
      setView("list");
    }
  };
  const appUrl = (app: UserApp) =>
    app.kind === "upload"
      ? `${location.origin}/api/pub/apps/${app.id}`
      : app.url;

  const mutate = async (init: RequestInit): Promise<UserApp[]> => {
    setBusy(true);
    try {
      const response = await fetch("/api/user-apps", init);
      const data = (await response.json().catch(() => ({}))) as {
        apps?: UserApp[];
        error?: string;
      };
      if (!response.ok)
        throw new Error(data.error || "操作できませんでした。");
      return data.apps ?? [];
    } finally {
      setBusy(false);
    }
  };
  const post = (payload: unknown) =>
    mutate({
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

  const pickFile = async (picked: File | null) => {
    setFile(picked);
    setFromTitle(false);
    if (!picked || name.trim()) return;
    // 名前はファイルの <title> を優先し、無ければファイル名から入れる。
    try {
      const text = await picked.text();
      const title = new DOMParser()
        .parseFromString(text, "text/html")
        .title.trim();
      if (title) {
        setName(title.slice(0, 200));
        setFromTitle(true);
        return;
      }
    } catch {
      // 読めないファイルはファイル名で代替する。
    }
    setName(picked.name.replace(/\.html?$/i, ""));
  };

  const addApp = async () => {
    setAddError("");
    try {
      let payload: unknown;
      let addedName = name.trim();
      if (mode === "upload") {
        if (!file) return;
        if (file.size > 10_000_000) {
          setAddError("HTMLファイルは10MBまでです。");
          return;
        }
        const html = await file.text();
        addedName = addedName || file.name.replace(/\.html?$/i, "");
        payload = { kind: "upload", name: addedName, html };
      } else {
        payload = { kind: "url", name: addedName, url: url.trim() };
      }
      const before = new Set((apps ?? []).map((app) => app.id));
      const next = await post(payload);
      // 追加したアプリは一覧の先頭に出す。
      const added = next.find((app) => !before.has(app.id));
      setApps(
        added ? [added, ...next.filter((app) => app.id !== added.id)] : next,
      );
      setNotice(`『${addedName}』を自分のアプリに追加しました`);
      setError("");
      setName("");
      setUrl("");
      setFile(null);
      setFromTitle(false);
      setView("list");
    } catch (e) {
      setAddError((e as Error).message);
    }
  };

  const removeApp = async (app: UserApp) => {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/user-apps/${app.id}`, {
        method: "DELETE",
      });
      const data = (await response.json().catch(() => ({}))) as {
        apps?: UserApp[];
        error?: string;
      };
      if (!response.ok)
        throw new Error(data.error || "削除できませんでした。");
      if (data.apps) setApps(data.apps);
      setNotice(`『${app.name}』を削除しました`);
      setMenuId(null);
      setConfirmId(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const openAdd = () => {
    setAddError("");
    if (!signedIn) setMode("url");
    setView("add");
  };
  const backToList = () => {
    setAddError("");
    setView("list");
  };

  const q = query.trim().toLowerCase();
  const shownPresets = PRESETS.filter(
    (preset) => !q || preset.name.toLowerCase().includes(q),
  );
  const shownApps = (apps ?? []).filter(
    (app) => !q || app.name.toLowerCase().includes(q),
  );
  const noMatch =
    q !== "" && shownPresets.length === 0 && (!signedIn || shownApps.length === 0);

  const canAdd =
    mode === "upload"
      ? Boolean(file) && name.trim() !== ""
      : url.trim() !== "" && (!signedIn || name.trim() !== "");
  const hint = !signedIn
    ? url.trim()
      ? ""
      : "アプリのURLを貼り付けると配置できます"
    : mode === "upload"
      ? !file
        ? "ファイルを選ぶと追加できます"
        : !name.trim()
          ? "名前を入れると追加できます"
          : ""
      : !url.trim()
        ? "アプリのURLを貼り付けると追加できます"
        : !name.trim()
          ? "名前を入れると追加できます"
          : "";

  if (view === "add") {
    return (
      <div className="embed-panel embed-add-view">
        <div className="embed-add-head">
          <button
            type="button"
            className="button outline"
            onClick={backToList}
          >
            <ChevronLeft size={16} />
            一覧に戻る
          </button>
          <h3>アプリを追加</h3>
        </div>
        <div className="embed-add-body">
          {signedIn ? (
            <div
              className="embed-mode-picker"
              role="radiogroup"
              aria-label="追加のしかた"
            >
              <label
                className={`embed-mode${mode === "upload" ? " selected" : ""}`}
              >
                <input
                  type="radio"
                  name="embed-add-mode"
                  checked={mode === "upload"}
                  onChange={() => setMode("upload")}
                />
                <span className="embed-mode-title">
                  HTMLファイルを取り込む
                </span>
                <span className="embed-mode-desc">
                  手元に保存してあるアプリのファイルを使います
                </span>
              </label>
              <label
                className={`embed-mode${mode === "url" ? " selected" : ""}`}
              >
                <input
                  type="radio"
                  name="embed-add-mode"
                  checked={mode === "url"}
                  onChange={() => setMode("url")}
                />
                <span className="embed-mode-title">
                  Web上のアプリを埋め込む
                </span>
                <span className="embed-mode-desc">
                  インターネットで公開されているアプリのURLを貼り付けます
                </span>
              </label>
            </div>
          ) : (
            <p className="embed-panel-note">
              サインインすると、自分のアプリとして保存できます。
            </p>
          )}
          <div className="embed-add-fields">
            {mode === "upload" ? (
              <>
                <div
                  className={`embed-dropzone${dragOver ? " over" : ""}`}
                  onDragOver={(event) => {
                    event.preventDefault();
                    setDragOver(true);
                  }}
                  onDragLeave={() => setDragOver(false)}
                  onDrop={(event) => {
                    event.preventDefault();
                    setDragOver(false);
                    void pickFile(event.dataTransfer.files?.[0] ?? null);
                  }}
                >
                  <label className="embed-dropzone-main">
                    <input
                      ref={fileInput}
                      type="file"
                      accept=".html,.htm,text/html"
                      className="visually-hidden"
                      onChange={(event) => {
                        void pickFile(event.target.files?.[0] ?? null);
                        event.target.value = "";
                      }}
                    />
                    {file ? (
                      <>
                        <strong>{file.name}</strong>
                        <span>{formatBytes(file.size)}</span>
                      </>
                    ) : (
                      <>
                        <strong>HTMLファイルをここにドロップ</strong>
                        <span>またはクリックして選ぶ</span>
                        <span>1つのファイルだけで動くもの・10MBまで</span>
                      </>
                    )}
                  </label>
                  {file && (
                    <button
                      type="button"
                      className="button outline"
                      onClick={() => fileInput.current?.click()}
                    >
                      選び直す
                    </button>
                  )}
                </div>
                <details className="embed-bridge-help">
                  <summary>自分のアプリのサムネイルを出すには</summary>
                  <p>
                    自作アプリに次の1行を入れると、配置したときにアプリが自分の画面を撮影して渡し、全体マップのサムネイルにその画像が出るようになります（サムネイル表示でアプリ本体は読み込まれません）。ここからアップロードしたHTMLには自動で入ります。
                  </p>
                  <code>{`<script src="${location.origin}/v1/embed-bridge.js"></script>`}</code>
                </details>
                <details className="embed-bridge-help">
                  <summary>アプリの結果を回答欄に保存するには</summary>
                  <p>
                    上の1行を入れたアプリで、保存できる結果（出力）を宣言し、結果が変わるたびに送ります。配置したあと、右のサイドバーの「回答欄への保存」で、出力ごとに保存先の回答欄を選ぶと、生徒がアプリを操作した結果がその欄に自動で保存されます。先生の画面では保存されません。
                  </p>
                  <code>
                    {`VHSlideEmbed.declare({ outputs: [
  { key: "summary", label: "まとめ", type: "text" } ] });
VHSlideEmbed.send("summary", "（アプリの結果）");`}
                  </code>
                  <p>
                    送れる値の種類：文章（text）・画像（image）・選択肢（choice／choices）・チェック（check）・並べ替え（order）・数値（numbers）。詳しくは
                    <a href="/v1/embed-apps.md" target="_blank" rel="noreferrer">
                      作者向けの説明
                    </a>
                    を、AI にアプリを作らせるときは
                    <a
                      href="/v1/embed-apps-prompt.md"
                      target="_blank"
                      rel="noreferrer"
                    >
                      AI に渡す指示文
                    </a>
                    を使ってください。
                  </p>
                </details>
              </>
            ) : (
              <>
                <label className="embed-url-label">
                  アプリのURL
                  <input
                    type="url"
                    value={url}
                    placeholder="https:// から始まるアドレスを貼り付け"
                    onChange={(event) => setUrl(event.target.value)}
                  />
                </label>
                <p className="embed-panel-note">
                  ブラウザでアプリを開き、上のアドレス欄からコピーして貼り付けます。埋め込みを許可していないサイトは表示されないことがあります。
                </p>
                {url.trim() && (
                  <p className="embed-url-host">
                    埋め込み先：
                    {embedHostName(url.trim()) ||
                      "（URLを確認してください）"}
                  </p>
                )}
                <p className="embed-panel-note">
                  埋め込みを禁止しているサイトは、枠だけ表示されて中身が出ません。Scratch（TurboWarp）のプレイヤーのように、埋め込み用のURLが用意されているアプリが向いています。
                </p>
              </>
            )}
            {signedIn && (
              <>
                <label className="embed-url-label">
                  名前（一覧に表示されます）
                  <input
                    type="text"
                    value={name}
                    placeholder="アプリの名前"
                    onChange={(event) => {
                      setName(event.target.value);
                      setFromTitle(false);
                    }}
                  />
                </label>
                {fromTitle && (
                  <p className="embed-panel-note">
                    ファイルのタイトルから入れました。変えてもかまいません。
                  </p>
                )}
              </>
            )}
          </div>
        </div>
        {addError && (
          <p role="alert" className="embed-panel-error">
            {addError}
          </p>
        )}
        <div className="embed-add-foot">
          <span className="embed-add-hint">{hint}</span>
          <div className="embed-add-actions">
            <button
              type="button"
              className="button outline"
              onClick={backToList}
            >
              キャンセル
            </button>
            {signedIn && mode === "url" && (
              <button
                type="button"
                className="button outline"
                disabled={busy || !url.trim()}
                onClick={() => place(url)}
              >
                一覧に保存せず配置
              </button>
            )}
            {signedIn ? (
              <button
                type="button"
                className="button primary"
                disabled={busy || !canAdd}
                onClick={() => void addApp()}
              >
                追加する
              </button>
            ) : (
              <button
                type="button"
                className="button primary"
                disabled={busy || !url.trim()}
                onClick={() => place(url)}
              >
                配置する
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="embed-panel">
      <div className="embed-toolbar">
        <div className="embed-toolbar-left">
          {error ? (
            <p role="alert" className="embed-panel-error">
              {error}
            </p>
          ) : notice ? (
            <p role="status" className="embed-notice">
              {notice}
              <button
                type="button"
                className="embed-notice-close"
                aria-label="お知らせを閉じる"
                onClick={() => setNotice("")}
              >
                <X size={14} />
              </button>
            </p>
          ) : (
            <p className="embed-toolbar-note">
              スライドにWebアプリを埋め込みます。生徒は自分の端末で操作します（先生の操作は同期しません）。
            </p>
          )}
        </div>
        <div className="embed-toolbar-actions">
          <label className="embed-search">
            <Search size={16} />
            <input
              type="search"
              value={query}
              placeholder="名前で探す"
              aria-label="名前で探す"
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <button
            type="button"
            className="button primary"
            disabled={busy}
            onClick={openAdd}
          >
            <Plus size={16} />
            {signedIn ? "アプリを追加" : "Web上のアプリを埋め込む"}
          </button>
        </div>
      </div>
      <div className="embed-list-scroll">
        {shownPresets.length > 0 && (
          <section className="embed-section">
            <strong>用意されているアプリ</strong>
            <div className="embed-grid">
              {shownPresets.map((preset) => (
                <div key={preset.url} className="embed-card">
                  <span className="embed-card-icon">
                    <AppWindow size={20} />
                  </span>
                  <span className="embed-card-text">
                    <span className="embed-card-name">{preset.name}</span>
                    <span className="embed-card-meta">{preset.note}</span>
                  </span>
                  <button
                    type="button"
                    className="button primary embed-card-place"
                    disabled={busy}
                    onClick={() => place(preset.url, preset.name)}
                  >
                    配置
                  </button>
                  <span className="embed-card-menu-spacer" />
                </div>
              ))}
            </div>
          </section>
        )}
        {signedIn ? (
          <section className="embed-section">
            <strong>
              自分のアプリ{apps ? ` (${apps.length})` : ""}
            </strong>
            {apps === null && !error && (
              <p className="embed-panel-note">読み込み中…</p>
            )}
            {apps !== null && apps.length === 0 && !q && (
              <p className="embed-panel-note">
                まだ登録がありません。「アプリを追加」から追加できます。
              </p>
            )}
            <div className="embed-grid">
              {shownApps.map((app) => (
                <div key={app.id} className="embed-card">
                  <span className="embed-card-icon">
                    {app.kind === "upload" ? (
                      <FileCode2 size={20} />
                    ) : (
                      <Globe size={20} />
                    )}
                  </span>
                  <span className="embed-card-text">
                    <span className="embed-card-name">{app.name}</span>
                    <span className="embed-card-meta">
                      {app.kind === "upload"
                        ? `HTMLファイル・${formatBytes(app.sizeBytes)}`
                        : `Web上のアプリ・${embedHostName(app.url)}`}
                    </span>
                  </span>
                  <button
                    type="button"
                    className="button primary embed-card-place"
                    disabled={busy}
                    onClick={() => place(appUrl(app), app.name)}
                  >
                    配置
                  </button>
                  <span className="embed-card-menu-wrap">
                    <button
                      type="button"
                      className="embed-menu-button"
                      aria-label={`「${app.name}」のその他の操作`}
                      aria-haspopup="menu"
                      aria-expanded={menuId === app.id}
                      disabled={busy}
                      ref={(el) => {
                        if (el) menuButtons.current.set(app.id, el);
                        else menuButtons.current.delete(app.id);
                      }}
                      onClick={() => {
                        setMenuId(menuId === app.id ? null : app.id);
                        setConfirmId(null);
                      }}
                    >
                      <MoreHorizontal size={20} />
                    </button>
                    {menuId === app.id && (
                      <span className="embed-card-menu" role="menu">
                        {confirmId === app.id ? (
                          <>
                            <span className="embed-menu-confirm-text">
                              『{app.name}』を自分のアプリから削除しますか？
                            </span>
                            <span className="embed-menu-note">
                              元に戻せません。
                            </span>
                            <span className="embed-menu-actions">
                              <button
                                type="button"
                                className="button outline"
                                onClick={() => {
                                  setMenuId(null);
                                  setConfirmId(null);
                                  menuButtons.current.get(app.id)?.focus();
                                }}
                              >
                                やめる
                              </button>
                              <button
                                type="button"
                                className="button danger"
                                disabled={busy}
                                onClick={() => void removeApp(app)}
                              >
                                削除する
                              </button>
                            </span>
                          </>
                        ) : (
                          <button
                            type="button"
                            role="menuitem"
                            className="embed-menu-delete"
                            onClick={() => setConfirmId(app.id)}
                          >
                            削除…
                          </button>
                        )}
                      </span>
                    )}
                  </span>
                </div>
              ))}
            </div>
          </section>
        ) : (
          <p className="embed-panel-note">
            サインインすると、自分のアプリ（HTMLファイルのアップロードやURL登録）をここに保存して、どの作品からでも選べるようになります。
          </p>
        )}
        {noMatch && (
          <p className="embed-panel-note">
            「{query.trim()}」に合うアプリはありません。
          </p>
        )}
      </div>
    </div>
  );
}
