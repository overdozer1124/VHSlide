import { useActivityPanel } from "./ActivitiesPanel";

/**
 * 結果の見場所を授業コンソールへ一本化するための、各タブ共通位置の
 * 導線（試行#5 J4段階1＋D1=B）。ホスト専用。タブ側に結果は出さない。
 */
export function ConsoleGuide({
  onOpenConsole,
}: {
  onOpenConsole?: () => void;
}) {
  const activity = useActivityPanel();
  if (!onOpenConsole) return null;
  return (
    <p className="console-guide">
      <span>結果（回答・集計）は授業コンソールで見ます。</span>
      <button
        type="button"
        className="button outline"
        onClick={() => {
          activity.close();
          onOpenConsole();
        }}
      >
        授業コンソールを開く
      </button>
    </p>
  );
}
