/**
 * 活動（ワークシート／アンケート／思考ツール／ウェブマップ／生徒の編集用）の
 * 状態表示をそろえるチップ（試行#5 J1段階1）。
 * 言葉は「下書き／受付中／受付終了」の3語に統一し、名前の右に置く。
 * 生徒向けの面では「下書き」を生徒の立場の言葉に差し替える。
 * 生徒向けの言葉は表示モード（ふつう／やさしい）の文言表から引く（0.207.0）。
 */
import type { DisplayMode } from "./displayMode";
import { studentText } from "./studentText";
import { useDisplayMode } from "./StudentTextContext";

export type ActivityStatus = "draft" | "open" | "closed";

export function activityStatusLabel(
  status: ActivityStatus,
  student = false,
  mode: DisplayMode = "normal",
): string {
  if (status === "open") return studentText(mode, "status.open");
  if (status === "closed") return studentText(mode, "status.closed");
  return student ? studentText(mode, "status.notStarted") : "下書き";
}

export function ActivityStatusChip({
  status,
  student = false,
}: {
  status: ActivityStatus;
  student?: boolean;
}) {
  const mode = useDisplayMode();
  return (
    <span className={`activity-status-chip is-${status}`}>
      {activityStatusLabel(status, student, student ? mode : "normal")}
    </span>
  );
}
