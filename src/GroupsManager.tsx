import { useEffect, useRef, useState } from "react";
import { useGroups } from "./GroupsContext";
import { MAX_DECK_GROUPS } from "./groups";
import type { DeckGroup } from "./groups";
import { cleanGroupName, groupNameProblem, parseGroupNames } from "./groupNames";

type Failure = { place: "create" | "add" | "rename"; message: string };

/** ホストが作品のグループ（班）を作る・足す・名前を変えるための欄。
 * 参加は生徒が自分で選ぶ。 */
export function GroupsManager() {
  const { groups, command, rename, refresh } = useGroups();
  const [names, setNames] = useState("");
  const [newName, setNewName] = useState("");
  const [editing, setEditing] = useState<{ id: string; name: string }>();
  const [failure, setFailure] = useState<Failure>();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  async function run(
    place: Failure["place"],
    problem: string | undefined,
    action: () => Promise<void>,
    done: string,
    onDone: () => void,
  ) {
    setMessage("");
    setFailure(problem ? { place, message: problem } : undefined);
    if (problem || busy) return;
    setBusy(true);
    try {
      await action();
      if (!alive.current) return;
      onDone();
      setMessage(done);
    } catch (e) {
      if (alive.current) setFailure({ place, message: (e as Error).message });
      // 別の画面で先に変更されていた場合に、最新の一覧へ合わせる。
      void refresh().catch(() => {});
    } finally {
      if (alive.current) setBusy(false);
    }
  }

  function create() {
    const parsed = parseGroupNames(names);
    void run(
      "create",
      parsed.problem,
      () => command("create", { names: parsed.names }),
      "グループを作りました。",
      () => setNames(""),
    );
  }
  function add() {
    const name = cleanGroupName(newName);
    void run(
      "add",
      groupNameProblem(name, groups.map((g) => g.name)),
      () => command("add", { name }),
      `「${name}」を足しました。`,
      () => setNewName(""),
    );
  }
  function saveName(group: DeckGroup) {
    if (!editing) return;
    const name = cleanGroupName(editing.name);
    if (name === group.name) {
      setFailure(undefined);
      setEditing(undefined);
      return;
    }
    void run(
      "rename",
      groupNameProblem(
        name,
        groups.filter((g) => g.id !== group.id).map((g) => g.name),
      ),
      () => rename(group.id, name),
      `「${name}」に変更しました。`,
      () => setEditing(undefined),
    );
  }
  const alertFor = (place: Failure["place"]) =>
    failure?.place === place && (
      <p role="alert" className="webbing-panel-error">
        {failure.message}
      </p>
    );

  return (
    <div
      className="webbing-groups-summary"
      role="group"
      aria-label="グループ（班）の設定"
    >
      <h4>グループ（班）</h4>
      {groups.length === 0 ? (
        <form
          className="webbing-group-setup"
          onSubmit={(e) => {
            e.preventDefault();
            create();
          }}
        >
          <p>
            この作品にはまだグループがありません。名前を入力して作ると、生徒が自分のグループを選んで参加できます。
          </p>
          <label>
            グループの名前（1行に1つ、{MAX_DECK_GROUPS}件まで）
            <textarea
              rows={4}
              value={names}
              placeholder={"1班\n2班\n3班"}
              onChange={(e) => setNames(e.target.value)}
            />
          </label>
          {alertFor("create")}
          <button className="button primary" type="submit" disabled={busy}>
            グループを作る
          </button>
        </form>
      ) : (
        <>
          <p>
            グループは作品全体で共通です。グループ分けを使う活動（ウェビングマップなど）すべてで、同じグループ・同じ参加者が使われます。
          </p>
          {groups.length === 1 && (
            <p>グループが1つだけの間は、生徒全員がこのグループに入ります。</p>
          )}
          {/* 作成が競合して一覧へ切り替わったときも、理由を残す */}
          {alertFor("create")}
          <ul className="webbing-group-list">
            {groups.map((group) => (
              <li key={group.id}>
                {editing?.id === group.id ? (
                  <form
                    className="webbing-group-row"
                    onSubmit={(e) => {
                      e.preventDefault();
                      saveName(group);
                    }}
                  >
                    <input
                      autoFocus
                      aria-label={`「${group.name}」の新しい名前`}
                      value={editing.name}
                      onChange={(e) =>
                        setEditing({ id: group.id, name: e.target.value })
                      }
                    />
                    <button
                      className="button primary"
                      type="submit"
                      disabled={busy}
                    >
                      保存
                    </button>
                    <button
                      className="button outline"
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setFailure(undefined);
                        setEditing(undefined);
                      }}
                    >
                      やめる
                    </button>
                  </form>
                ) : (
                  <div className="webbing-group-row">
                    <span className="webbing-group-name">
                      {group.name}（{group.memberCount}人）
                    </span>
                    <button
                      className="button outline"
                      type="button"
                      aria-label={`「${group.name}」の名前を変更`}
                      disabled={busy}
                      onClick={() => {
                        setFailure(undefined);
                        setMessage("");
                        setEditing({ id: group.id, name: group.name });
                      }}
                    >
                      名前を変更
                    </button>
                  </div>
                )}
                {editing?.id === group.id && alertFor("rename")}
              </li>
            ))}
          </ul>
          {groups.length < MAX_DECK_GROUPS ? (
            <form
              className="webbing-group-setup"
              onSubmit={(e) => {
                e.preventDefault();
                add();
              }}
            >
              <label>
                グループを追加
                <span className="webbing-group-row">
                  <input
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                  />
                  <button
                    className="button outline"
                    type="submit"
                    disabled={busy}
                  >
                    足す
                  </button>
                </span>
              </label>
              {alertFor("add")}
            </form>
          ) : (
            <p>グループは{MAX_DECK_GROUPS}件までです。</p>
          )}
        </>
      )}
      {message && (
        <p role="status" className="webbing-panel-message">
          {message}
        </p>
      )}
    </div>
  );
}
