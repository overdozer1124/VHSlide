import { assignmentReadiness } from "./assignmentReadiness";
import type { Deck } from "./model";
import type { EditAccess } from "./permissions";
import { useStudentText } from "./StudentTextContext";
export function AssignmentStatus({
  book,
  access,
}: {
  book: Deck;
  access: EditAccess;
}) {
  const t = useStudentText();
  const state = assignmentReadiness(book, access);
  return (
    <small className="assignment-status" data-state={state.kind}>
      {state.summary}
      {!!state.pending.length && (
        <span>{t("assign.pending", { pages: state.pending.join(" / ") })}</span>
      )}
      {!!state.missing.length && <span>{t("assign.missing")}</span>}
    </small>
  );
}
