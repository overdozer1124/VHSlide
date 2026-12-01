import { useEffect, useRef, useState } from "react";
import { ActivityStatusChip } from "./ActivityStatusChip";
import { useActivityPanel } from "./ActivitiesPanel";
import { useWebbing } from "./WebbingContext";
import { useGroups } from "./GroupsContext";
import type { WebbingView } from "./webbing";
import { usePageVisible } from "./usePageVisible";

export function WebbingPanel({
  host,
  onEmbed,
  embedded = false,
}: {
  host: boolean;
  onEmbed?: (map: WebbingView) => void;
  /** 思考ツールタブの中に同居するとき（試行#5 D2）。案内と作成導線は
   * 思考ツール側が持つので、この部品はマップの管理だけを出す。 */
  embedded?: boolean;
}) {
  const ctx = useWebbing();
  const groupsCtx = useGroups();
  const activity = useActivityPanel();
  // This panel now lives inside the thinking tab (trial #5 D2), so it
  // refreshes while that tab is open.
  const open = activity.open && activity.active === "thinking";
  const visible = usePageVisible();
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [deleteId, setDeleteId] = useState("");
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  useEffect(() => {
    if (!open || !ctx.enabled || !visible) return;
    void ctx.refresh().catch((e: Error) => {
      if (alive.current) setError(e.message);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, ctx.enabled, visible]);

  async function run(action: () => Promise<unknown>, done: string) {
    setBusy(true);
    setError("");
    try {
      await action();
      if (alive.current) setMessage(done);
    } catch (e) {
      if (alive.current) setError((e as Error).message);
    } finally {
      if (alive.current) setBusy(false);
    }
  }

  return (
    <div className="webbing-panel">
      {!embedded && (
        <p className="webbing-panel-note">
          1つのマップに全員で書き込む「ウェビングマップ」です。書き込みは、書いた本人とホストだけが編集・削除できます。誰かが編集中の項目はロックされ、他の人は触れません。
        </p>
      )}
      {ctx.error && (
        <p role="alert" className="webbing-panel-error">
          {ctx.error}
        </p>
      )}
      {host && groupsCtx.enabled && (
        <div className="webbing-groups-summary">
          {groupsCtx.groups.length ? (
            <p>
              この作品のグループ：
              {groupsCtx.groups
                .map((g) => `${g.name}（${g.memberCount}人）`)
                .join("、")}
              <br />
              グループは作品全体で共通です。グループ分けを使う活動（ウェビングマップなど）すべてで、同じグループ・同じ参加者が使われます。
            </p>
          ) : (
            <p>
              この作品にはまだグループがありません。グループ分けのマップを作るときに設定できます。
            </p>
          )}
        </div>
      )}
      {host && !embedded && (
        <div className="webbing-create-stopped">
          <p>
            新しいウェビングマップは「思考ツール」から作ります（ひな形「ウェビング」で、単位は「全体」または「班」）。ここでは、これまでに作ったマップの受付・配置・削除だけができます。
          </p>
          <button
            type="button"
            className="button"
            onClick={() => activity.select("thinking")}
          >
            思考ツールを開く
          </button>
        </div>
      )}
      {!ctx.enabled && (
        <p>クラウド作品を開くと、ウェビングマップを使えます。</p>
      )}
      {ctx.enabled && ctx.maps.length === 0 && (
        <p>
          {host
            ? embedded
              ? "まだマップがありません。"
              : "まだマップがありません。新しいマップは「思考ツール」から作ります。"
            : "開いているマップはまだありません。"}
        </p>
      )}
      <div className="webbing-map-list">
        {ctx.maps.map((map) => (
          <article key={map.id} className="webbing-map-card">
            <header>
              <h3>{map.title}</h3>
              <ActivityStatusChip status={map.status} student={!host} />
              {map.grouped && (
                <span className="activity-status-chip">グループ別</span>
              )}
            </header>
            <p className="webbing-map-meta">
              書き込み{map.nodes.length}件（中心のテーマを含む）
            </p>
            {host && (
              <div className="webbing-map-actions">
                {map.status !== "open" ? (
                  <button
                    className="button"
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void run(
                        () => ctx.command(map.id, "status", { status: "open" }),
                        "書き込みの受付を開始しました。",
                      )
                    }
                  >
                    受付を開始
                  </button>
                ) : (
                  <button
                    className="button outline"
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void run(
                        () =>
                          ctx.command(map.id, "status", { status: "closed" }),
                        "書き込みの受付を終了しました。",
                      )
                    }
                  >
                    受付を終了
                  </button>
                )}
                <button
                  className="button outline"
                  type="button"
                  disabled={busy || map.status === "draft"}
                  title={
                    map.status === "draft"
                      ? "受付を開始してから配置してください"
                      : undefined
                  }
                  onClick={() => {
                    try {
                      onEmbed?.(map);
                      activity.close();
                    } catch (e) {
                      setError((e as Error).message);
                    }
                  }}
                >
                  このマップをスライドに配置
                </button>
                {deleteId === map.id ? (
                  <>
                    <span className="webbing-confirm-text">
                      書き込みもすべて消えます。削除しますか？
                    </span>
                    <button
                      className="button danger"
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void run(async () => {
                          await ctx.command(map.id, undefined, {}, "DELETE");
                          setDeleteId("");
                        }, "マップを削除しました。")
                      }
                    >
                      削除する
                    </button>
                    <button
                      className="button outline"
                      type="button"
                      onClick={() => setDeleteId("")}
                    >
                      やめる
                    </button>
                  </>
                ) : (
                  <button
                    className="button outline"
                    type="button"
                    disabled={busy}
                    onClick={() => setDeleteId(map.id)}
                  >
                    削除
                  </button>
                )}
              </div>
            )}
            {!host && (
              <p className="webbing-map-meta">
                書き込みは、スライド上のマップから行います。
              </p>
            )}
          </article>
        ))}
      </div>
      {error && (
        <p role="alert" className="webbing-panel-error">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="webbing-panel-message">
          {message}
        </p>
      )}
    </div>
  );
}
