/**
 * 活動（ワークシート／アンケート／思考ツール／ウェブマップ／生徒の編集用）の
 * 状態表示をそろえるチップ（試行#5 J1段階1）。
 * 言葉は「下書き／受付中／受付終了」の3語に統一し、名前の右に置く。
 * 生徒向けの面では「下書き」を生徒の立場の言葉に差し替える。
 */
export type ActivityStatus = "draft" | "open" | "closed";

export function activityStatusLabel(
  status: ActivityStatus,
  student = false,
): string {
  if (status === "open") return "受付中";
  if (status === "closed") return "受付終了";
  return student ? "まだ始まっていません" : "下書き";
}

export function ActivityStatusChip({
  status,
  student = false,
}: {
  status: ActivityStatus;
  student?: boolean;
}) {
  return (
    <span className={`activity-status-chip is-${status}`}>
      {activityStatusLabel(status, student)}
    </span>
  );
}
