import { ActionMenu } from "./ActionMenu";
import { JoinRequests } from "./JoinRequests";
import { CacheRecoveryNotice } from "./CacheRecoveryNotice";
import { CloudTrash } from "./CloudTrash";
import { BackupPanel } from "./BackupPanel";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  ArrowRight,
  Check,
  Cloud,
  Copy,
  FolderOpen,
  Link2,
  LogOut,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from "lucide-react";
import type { Deck } from "./model";
import { api, CloudWorkspace } from "./cloud";
import { formatBytes, usageLevel, usagePercent } from "./usageMeter";
import type { Recipient } from "./preSharing";
import { SharingManager } from "./SharingManager";
import { useStudentText } from "./StudentTextContext";
import type { SharingMember } from "./SharingManager";

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (options: {
            client_id: string;
            callback: (result: { credential: string }) => void;
          }) => void;
          renderButton: (
            element: HTMLElement,
            options: Record<string, unknown>,
          ) => void;
        };
      };
    };
  }
}
export function CloudPanel({
  cloud,
  deck,
  onLocal,
  initialTab,
}: {
  cloud: CloudWorkspace;
  deck: Deck;
  onLocal: () => void;
  initialTab?: "library";
}) {
  const t = useStudentText();
  const button = useRef<HTMLDivElement>(null),
    dialog = useRef<HTMLElement>(null),
    closeButton = useRef<HTMLButtonElement>(null);
  const [tab, setTab] = useState<"library" | "sharing">(
    initialTab ?? "library",
  );
  const [trashOpen, setTrashOpen] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);
  const backupArea = useRef<HTMLDivElement>(null);
  const trashArea = useRef<HTMLDivElement>(null);
  function returnToLibraryMore() {
    requestAnimationFrame(() =>
      dialog.current
        ?.querySelector<HTMLButtonElement>(
          `[aria-label="${t("cloud.moreMenu")}"]`,
        )
        ?.focus({ preventScroll: true }),
    );
  }
  useEffect(() => {
    if (backupOpen)
      backupArea.current
        ?.querySelector<HTMLButtonElement>("button:not(:disabled)")
        ?.focus({ preventScroll: true });
  }, [backupOpen]);
  useEffect(() => {
    if (trashOpen)
      trashArea.current
        ?.querySelector<HTMLHeadingElement>("h3")
        ?.focus({ preventScroll: true });
  }, [trashOpen]);
  const [link, setLink] = useState("");
  const [copied, setCopied] = useState("");
  const [members, setMembers] = useState<SharingMember[]>([]);
  const [recipients, setRecipients] = useState<Recipient[]>([]);
  const [loginError, setLoginError] = useState("");
  const [loginType, setLoginType] = useState<"general" | "school">("general");
  const [query, setQuery] = useState(""),
    [listFilter, setListFilter] = useState("all");
  const [loadingSharing, setLoadingSharing] = useState(false);
  const requestEpoch = useRef(0);
  const own = !!cloud.active && cloud.active.owner === cloud.user?.id;
  function close() {
    cloud.panel = false;
    cloud.onState();
  }
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeButton.current?.focus();
    return () => {
      document.body.style.overflow = overflow;
      if (previous?.isConnected) previous.focus();
    };
  }, []);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(""), 2500);
    return () => clearTimeout(timer);
  }, [copied]);
  useEffect(() => {
    if (!cloud.user || tab !== "library") return;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible")
        void cloud.refresh().catch(() => {});
    }, 5000);
    return () => clearInterval(timer);
  }, [cloud, cloud.user?.id, tab]);
  async function refreshSharing() {
    const id = cloud.active?.id,
      epoch = ++requestEpoch.current;
    if (!id) return;
    setLoadingSharing(true);
    try {
      const [m, r] = await Promise.all([
        api<{ members: SharingMember[] }>(`/api/decks/${id}/members`),
        api<{ recipients: Recipient[] }>(`/api/decks/${id}/recipients`),
      ]);
      if (cloud.active?.id === id && epoch === requestEpoch.current) {
        setMembers(m.members);
        setRecipients(r.recipients);
      }
    } finally {
      if (epoch === requestEpoch.current) setLoadingSharing(false);
    }
  }
  function report(error: unknown) {
    cloud.error = (error as Error).message;
    cloud.onState();
  }
  useEffect(() => {
    setLink("");
    setMembers([]);
    setRecipients([]);
    if (own) void refreshSharing().catch(report);
  }, [cloud.active?.id, cloud.user?.id]);
  useEffect(() => {
    if (cloud.user || !cloud.clientId) return;
    const selectedClientId =
      loginType === "school" && cloud.schoolClientId
        ? cloud.schoolClientId
        : cloud.clientId;
    let alive = true;
    function render() {
      if (!alive || !button.current || !window.google) return;
      window.google.accounts.id.initialize({
        client_id: selectedClientId,
        callback: (result) => void cloud.signIn(result.credential),
      });
      button.current.replaceChildren();
      window.google.accounts.id.renderButton(button.current, {
        theme: "outline",
        size: "large",
        locale: "ja",
        text: "signin_with",
      });
    }
    if (window.google) render();
    else {
      const script = document.createElement("script");
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.onload = render;
      script.onerror = () => {
        if (alive)
          setLoginError(t("cloud.googleLoadError"));
      };
      document.head.appendChild(script);
      return () => {
        alive = false;
        script.remove();
      };
    }
    return () => {
      alive = false;
    };
  }, [
    cloud,
    cloud.user,
    cloud.clientId,
    cloud.schoolClientId,
    cloud.schoolDomain,
    loginType,
  ]);
  async function copy(value: string, kind: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(kind);
    } catch {
      setLoginError("リンク欄を選択してコピーしてください。");
    }
  }
  const works = [...cloud.decks]
    .filter(
      (saved) =>
        (!query.trim() ||
          saved.title.toLowerCase().includes(query.trim().toLowerCase())) &&
        (listFilter === "all" ||
          (saved.owner === cloud.user?.id
            ? listFilter === "own"
            : listFilter === "joined")),
    )
    .sort((a, b) => b.updated - a.updated);
  return createPortal(
    <div
      className="cloud-overlay"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <section
        ref={dialog}
        className={`cloud-panel ${cloud.joinRequest ? "cloud-join-waiting" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label="クラウドの作品"
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === "Escape") {
            event.preventDefault();
            close();
          }
          if (event.key === "Tab") {
            const items = [
              ...(dialog.current?.querySelectorAll<HTMLElement>(
                'button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),a[href],summary,[tabindex="0"]',
              ) ?? []),
            ].filter((e) => e.offsetParent !== null);
            const first = items[0],
              last = items.at(-1);
            if (event.shiftKey && document.activeElement === first) {
              event.preventDefault();
              last?.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
              event.preventDefault();
              first?.focus();
            }
          }
        }}
      >
        <header className="cloud-panel-heading">
          <div>
            <h2>
              <Cloud size={24} />
              {cloud.joinRequest ? t("join.title") : t("cloud.title")}
            </h2>
            <p>
              {cloud.joinRequest
                ? t("join.subtitle")
                : t("cloud.subtitle")}
            </p>
          </div>
          {cloud.user && (
            <div className="cloud-account">
              <span className="cloud-account-name">
                <span className="account-avatar">
                  {cloud.user.name.slice(0, 1)}
                </span>
                <span>
                  {cloud.user.name}
                  <small>{cloud.user.email}</small>
                </span>
              </span>
              <button
                className="quiet"
                aria-label="サインアウト"
                disabled={cloud.busy}
                onClick={() =>
                  void cloud.signOut().then(() => {
                    if (!cloud.user) onLocal();
                  })
                }
              >
                <LogOut size={15} />
                <span>{t("cloud.signOut")}</span>
              </button>
            </div>
          )}
          <button
            ref={closeButton}
            className="icon-button"
            aria-label="クラウドの作品を閉じる"
            onClick={close}
          >
            <X size={22} />
          </button>
        </header>
        {cloud.user && (
          <>
            {cloud.joinRequest && (
              <section className="join-waiting" aria-label="参加申請の状況">
                <h3>
                  {cloud.joinRequest.status === "pending"
                    ? t("join.pendingTitle")
                    : cloud.joinRequest.status === "rejected"
                      ? t("join.rejectedTitle")
                      : t("join.expiredTitle")}
                </h3>
                <p>
                  {cloud.joinRequest.status === "pending"
                    ? t("join.pendingBody")
                    : t("join.closedBody")}
                </p>
                <button
                  className="button outline"
                  disabled={cloud.busy}
                  onClick={() => void cloud.refreshJoinRequest()}
                >
                  {t("join.check")}
                </button>
              </section>
            )}
            {cloud.active && (
              <div className="cloud-current-work">
                <div>
                  <span className="cloud-eyebrow">
                    {t("cloud.currentWork")}
                  </span>
                  <strong>{deck.title}</strong>
                </div>
                <span className="cloud-role">
                  <ShieldCheck size={15} />
                  {own ? "ホスト" : t("cloud.roleJoined")}
                </span>
              </div>
            )}
            {!cloud.joinRequest && (
              <div
                className="cloud-tabs"
                role="tablist"
                aria-label="クラウド画面の切り替え"
                onKeyDown={(event) => {
                  if (
                    !["ArrowLeft", "ArrowRight", "Home", "End"].includes(
                      event.key,
                    )
                  )
                    return;
                  event.preventDefault();
                  const next =
                    event.key === "Home"
                      ? "library"
                      : event.key === "End"
                        ? "sharing"
                        : tab === "library"
                          ? "sharing"
                          : "library";
                  setTab(next);
                  document.getElementById(`cloud-${next}-tab`)?.focus();
                }}
              >
                <button
                  id="cloud-library-tab"
                  role="tab"
                  aria-selected={tab === "library"}
                  tabIndex={tab === "library" ? 0 : -1}
                  aria-controls="cloud-library"
                  onClick={() => setTab("library")}
                >
                  <FolderOpen size={18} />
                  {t("cloud.tabLibrary")}
                  <span>{cloud.decks.length}</span>
                </button>
                <button
                  id="cloud-sharing-tab"
                  role="tab"
                  aria-selected={tab === "sharing"}
                  tabIndex={tab === "sharing" ? 0 : -1}
                  aria-controls="cloud-sharing"
                  onClick={() => setTab("sharing")}
                >
                  <Users size={18} />
                  {t("cloud.tabSharing")}
                </button>
              </div>
            )}
          </>
        )}
        <div className="cloud-panel-feedback">
          {cloud.busy && <p role="status">{t("cloud.busy")}</p>}
          {cloud.error && (
            <p className="cloud-error" role="alert">
              {cloud.error}
            </p>
          )}
          {loginError && (
            <p className="cloud-error" role="alert">
              {loginError}
            </p>
          )}
        </div>
        <div className="cloud-panel-body">
          {cloud.joinRequest ? null : !cloud.user ? (
            <div className="cloud-welcome">
              <Cloud size={42} />
              <h3>{t("cloud.welcomeTitle")}</h3>
              <p>{t("cloud.welcomeBody")}</p>
              {cloud.clientId ? (
                <>
                  {cloud.schoolClientId && (
                    <fieldset className="google-account-choice">
                      <legend>{t("cloud.accountLegend")}</legend>
                      <label>
                        <input
                          type="radio"
                          name="google-account-type"
                          value="general"
                          checked={loginType === "general"}
                          onChange={() => setLoginType("general")}
                        />
                        {t("cloud.accountGeneral")}
                      </label>
                      <label>
                        <input
                          type="radio"
                          name="google-account-type"
                          value="school"
                          checked={loginType === "school"}
                          onChange={() => setLoginType("school")}
                        />
                        {t("cloud.accountSchool")}
                      </label>
                    </fieldset>
                  )}
                  <div ref={button} className="google-signin" />
                </>
              ) : (
                <p role="status">{t("cloud.preparing")}</p>
              )}
            </div>
          ) : (
            <>
              <section
                id="cloud-library"
                role="tabpanel"
                aria-labelledby="cloud-library-tab"
                hidden={tab !== "library"}
              >
                <div className="cloud-library-heading">
                  <div>
                    <h3>{t("cloud.libraryTitle")}</h3>
                    <p>{t("cloud.libraryHint")}</p>
                  </div>
                  <div className="cloud-library-actions">
                    <ActionMenu
                      label={t("cloud.moreMenu")}
                      text={t("cloud.more")}
                      showLabel
                      portal
                      portalContainer={() => dialog.current}
                      items={[
                        {
                          label: t("cloud.openTrash"),
                          action: () => setTrashOpen(true),
                        },
                        {
                          label: t("cloud.backup"),
                          action: () => setBackupOpen(true),
                        },
                      ]}
                    />
                    <button
                      className="button primary"
                      disabled={
                        cloud.busy ||
                        (!!cloud.active &&
                          !cloud.isHost &&
                          !!deck.restrictGuests)
                      }
                      title={
                        cloud.active && !cloud.isHost && deck.restrictGuests
                          ? t("cloud.restrictedCopy")
                          : undefined
                      }
                      onClick={() => void cloud.create(deck)}
                    >
                      <Cloud size={17} />
                      {cloud.active
                        ? t("cloud.copyWork")
                        : t("cloud.saveWork")}
                    </button>
                  </div>
                </div>
                <div
                  hidden={!trashOpen}
                  className="cloud-trash-tools"
                  ref={trashArea}
                >
                  <button
                    className="quiet"
                    onClick={() => {
                      setTrashOpen(false);
                      returnToLibraryMore();
                    }}
                  >
                    {t("cloud.closeTrash")}
                  </button>
                  <CloudTrash cloud={cloud} />
                </div>
                <CacheRecoveryNotice cloud={cloud} compact />
                <div ref={backupArea}>
                  <BackupPanel
                    cloud={cloud}
                    collapsed={!backupOpen}
                    onCollapse={() => {
                      setBackupOpen(false);
                      returnToLibraryMore();
                    }}
                  />
                </div>
                <div className="cloud-library-tools">
                  <label className="cloud-search">
                    <Search size={17} />
                    <input
                      aria-label="クラウドの作品を検索"
                      placeholder={t("cloud.searchPlaceholder")}
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                    />
                  </label>
                  <select
                    aria-label="作品の表示対象"
                    value={listFilter}
                    onChange={(e) => setListFilter(e.target.value)}
                  >
                    <option value="all">{t("cloud.filterAll")}</option>
                    <option value="own">{t("cloud.ownWorks")}</option>
                    <option value="joined">{t("cloud.joinedWorks")}</option>
                  </select>
                  <button
                    className="quiet"
                    disabled={cloud.busy}
                    onClick={() => void cloud.run(() => cloud.refresh())}
                  >
                    <RefreshCw size={16} />
                    {t("cloud.refresh")}
                  </button>
                </div>
                <div className="cloud-deck-list">
                  {works.map((saved) => (
                    <article
                      className="cloud-deck"
                      data-current={cloud.active?.id === saved.id}
                      key={saved.id}
                    >
                      <button
                        className="cloud-deck-open"
                        disabled={cloud.busy}
                        aria-label={`作品を開く：${saved.title}`}
                        onClick={() => {
                          const reset =
                            cloud.active?.id === saved.id &&
                            cloud.needsAttention;
                          if (
                            !reset ||
                            window.confirm(t("cloud.reopenConfirm"))
                          )
                            void cloud.run(() => cloud.open(saved.id, reset));
                        }}
                      >
                        <span className="cloud-deck-type">
                          <FolderOpen size={20} />
                          {saved.owner === cloud.user?.id
                            ? t("cloud.ownWorks")
                            : t("cloud.joinedWorks")}
                          {saved.status === "restoring" && (
                            <span>{t("cloud.restoring")}</span>
                          )}
                          {cloud.active?.id === saved.id && (
                            <span>{t("cloud.opened")}</span>
                          )}
                        </span>
                        <strong>{saved.title}</strong>
                        <small>
                          {t("cloud.updated")}
                          {new Date(saved.updated).toLocaleString("ja-JP", {
                            month: "numeric",
                            day: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </small>
                        <span className="cloud-deck-cta">
                          {t("cloud.open")}
                          <ArrowRight size={18} />
                        </span>
                      </button>
                      {!!saved.pendingRequests &&
                        saved.owner === cloud.user?.id && (
                          <button
                            className="join-work-badge"
                            aria-label={`${saved.title}の参加待ち${saved.pendingRequests}人を確認`}
                            onClick={() =>
                              void cloud.run(async () => {
                                await cloud.open(saved.id);
                                cloud.panel = true;
                                setTab("sharing");
                                cloud.onState();
                              })
                            }
                          >
                            参加待ち {saved.pendingRequests}人 · 確認する
                          </button>
                        )}
                      {saved.owner === cloud.user?.id && (
                        <button
                          className="icon-button cloud-deck-delete"
                          disabled={cloud.busy}
                          aria-label={`${saved.title}をクラウドから削除`}
                          title={t("cloud.deleteTitle")}
                          onClick={() => {
                            const complete =
                              !saved.status || saved.status === "ready";
                            if (
                              window.confirm(
                                complete
                                  ? t("cloud.trashConfirm", { title: saved.title })
                                  : t("cloud.deleteDraftConfirm", {
                                      title: saved.title,
                                    }),
                              )
                            )
                              void cloud.run(async () => {
                                await api(
                                  `/api/decks/${saved.id}${complete ? "/trash" : ""}`,
                                  {
                                    method: complete ? "POST" : "DELETE",
                                  },
                                );
                                if (cloud.active?.id === saved.id) onLocal();
                                await cloud.refresh();
                              });
                          }}
                        >
                          <Trash2 size={17} />
                        </button>
                      )}
                    </article>
                  ))}
                </div>
                {!works.length && (
                  <div className="cloud-empty">
                    <FolderOpen size={32} />
                    <strong>
                      {cloud.decks.length
                        ? t("cloud.noMatch")
                        : t("cloud.empty")}
                    </strong>
                    <p>
                      {cloud.decks.length
                        ? t("cloud.noMatchHint")
                        : t("cloud.emptyHint")}
                    </p>
                  </div>
                )}
              </section>
              <section
                id="cloud-sharing"
                role="tabpanel"
                aria-labelledby="cloud-sharing-tab"
                hidden={tab !== "sharing"}
              >
                {!cloud.active ? (
                  <div className="cloud-empty">
                    <Users size={32} />
                    <strong>{t("cloud.openFirst")}</strong>
                    <p>{t("cloud.openFirstHint")}</p>
                    <button
                      className="button outline"
                      onClick={() => setTab("library")}
                    >
                      {t("cloud.showLibrary")}
                    </button>
                  </div>
                ) : !own ? (
                  <div className="cloud-empty">
                    <ShieldCheck size={32} />
                    <h3>{t("cloud.sharedTitle")}</h3>
                    <p>
                      {cloud.access.mode === "none"
                        ? t("cloud.accessNone")
                        : cloud.access.mode === "scoped"
                          ? t("cloud.accessScoped")
                          : t("cloud.accessAll")}
                    </p>
                    <small>{t("cloud.sharedNote")}</small>
                  </div>
                ) : (
                  <div className="cloud-sharing-grid">
                    <div>
                      {loadingSharing && (
                        <p role="status">共有アカウントを読み込んでいます…</p>
                      )}
                      <JoinRequests
                        key={`joins:${cloud.active.id}`}
                        cloud={cloud}
                        workId={cloud.active.id}
                        onApproved={async () => {
                          await refreshSharing();
                          await cloud.refresh();
                        }}
                      />
                      <SharingManager
                        key={cloud.active.id}
                        cloud={cloud}
                        deck={deck}
                        members={members}
                        recipients={recipients}
                        refresh={refreshSharing}
                        onRecipients={(items) => {
                          setRecipients(items);
                          void refreshSharing().catch(report);
                        }}
                      />
                    </div>
                    <aside className="cloud-link-panel" aria-label="共有リンク">
                      <h3>
                        <Link2 size={18} />
                        リンクを共有
                      </h3>
                      <p>
                        登録したアカウントには、この作品のリンクを伝えてください。
                      </p>
                      <label>
                        作品リンク
                        <input
                          aria-label="事前共有した作品のリンク"
                          readOnly
                          value={`${location.origin}/?room=${cloud.active.id}`}
                          onFocus={(e) => e.currentTarget.select()}
                        />
                      </label>
                      <button
                        className="button outline"
                        onClick={() =>
                          void copy(
                            `${location.origin}/?room=${cloud.active!.id}`,
                            "work",
                          )
                        }
                      >
                        <Copy size={16} />
                        作品リンクをコピー
                      </button>
                      <span role="status" className="cloud-copy-feedback">
                        {copied === "work" ? "コピーしました" : ""}
                      </span>
                      <div className="cloud-invite-section">
                        <h4>招待リンクから参加</h4>
                        <p>
                          リンクを開いた相手は参加待ちになります。氏名・メールアドレスを確認してホストが承認した後に、閲覧・付箋コメントが可能になります。
                        </p>
                        <button
                          className="button outline"
                          disabled={cloud.busy}
                          onClick={() =>
                            void cloud.run(async () => {
                              setLink(
                                (
                                  await api<{ url: string }>(
                                    `/api/decks/${cloud.active!.id}/invite`,
                                    { method: "POST" },
                                  )
                                ).url,
                              );
                            })
                          }
                        >
                          共同編集の招待リンクを作る
                        </button>
                        {link && (
                          <div className="cloud-invite">
                            <input
                              aria-label="共同編集の招待リンク"
                              readOnly
                              value={link}
                              onFocus={(e) => e.currentTarget.select()}
                            />
                            <button
                              className="icon-button"
                              aria-label="招待リンクをコピー"
                              onClick={() => void copy(link, "invite")}
                            >
                              {copied === "invite" ? (
                                <Check size={18} />
                              ) : (
                                <Copy size={18} />
                              )}
                            </button>
                          </div>
                        )}
                        <span role="status" className="cloud-copy-feedback">
                          {copied === "invite" ? "コピーしました" : ""}
                        </span>
                        <button
                          className="quiet"
                          disabled={cloud.busy}
                          onClick={() =>
                            void cloud.run(async () => {
                              await api(
                                `/api/decks/${cloud.active!.id}/invite`,
                                { method: "DELETE" },
                              );
                              setLink("");
                              setCopied("revoked");
                            })
                          }
                        >
                          招待リンクを無効にする
                        </button>
                        {copied === "revoked" && (
                          <small role="status">
                            招待リンクを無効にしました
                          </small>
                        )}
                        <small>
                          作り直すと、以前の招待リンクは使えなくなります。
                        </small>
                      </div>
                    </aside>
                  </div>
                )}
              </section>
            </>
          )}
        </div>
        {!cloud.joinRequest && (
          <footer className="cloud-panel-footer">
            {cloud.usage && (
              <div
                className="cloud-usage"
                data-level={usageLevel(cloud.usage.used, cloud.usage.limit)}
              >
                <div className="cloud-usage-head">
                  <span>{t("cloud.usageTitle")}</span>
                  <span>
                    {formatBytes(cloud.usage.used)}
                    {" / "}
                    {formatBytes(cloud.usage.limit)}（
                    {usagePercent(cloud.usage.used, cloud.usage.limit)}%）
                  </span>
                </div>
                <div
                  className="cloud-usage-bar"
                  role="progressbar"
                  aria-label="写真の保存容量の使用割合"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={usagePercent(
                    cloud.usage.used,
                    cloud.usage.limit,
                  )}
                >
                  <div
                    className="cloud-usage-fill"
                    style={{
                      width: `${usagePercent(cloud.usage.used, cloud.usage.limit)}%`,
                    }}
                  />
                </div>
                {usageLevel(cloud.usage.used, cloud.usage.limit) ===
                  "warn" && (
                  <p className="cloud-usage-note">{t("cloud.usageWarn")}</p>
                )}
                {usageLevel(cloud.usage.used, cloud.usage.limit) ===
                  "full" && (
                  <p className="cloud-usage-note">{t("cloud.usageFull")}</p>
                )}
                <small>{t("cloud.usageSame")}</small>
              </div>
            )}
            {cloud.notice && (
              <details>
                <summary>{t("cloud.noticeSummary")}</summary>
                <p>{cloud.notice}</p>
              </details>
            )}
            {cloud.active && (
              <button className="quiet" disabled={cloud.busy} onClick={onLocal}>
                {t("cloud.backToLocal")}
              </button>
            )}
            <span>{t("cloud.jsonHint")}</span>
          </footer>
        )}
      </section>
    </div>,
    document.body,
  );
}
