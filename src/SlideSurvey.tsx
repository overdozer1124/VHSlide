import { FormDraftInput } from "./formEditing";
import type { FormDraft } from "./formEditing";
import { canDragForm } from "./formDrag";
import { useContext } from "react";
import type { PointerEvent } from "react";
import type { Element } from "./model";
import { SurveySlideContext } from "./SurveySlideContext";
import { SurveyAnswerForm } from "./SurveyAnswerForm";
import { useStudentText } from "./StudentTextContext";

export function SlideSurvey(props: {
  element: Element;
  interactive?: boolean;
  onMoveStart?: (event: PointerEvent) => void;
  draft?: FormDraft;
  onDraftChange?: (draft: FormDraft) => void;
}) {
  const context = useContext(SurveySlideContext);
  return (
    <SurveyCard
      key={`${context.deckId}:${context.userId}:${props.element.survey?.surveyId}`}
      {...props}
    />
  );
}
function SurveyCard({
  element,
  interactive = false,
  onMoveStart,
  draft,
  onDraftChange,
}: {
  element: Element;
  interactive?: boolean;
  onMoveStart?: (event: PointerEvent) => void;
  draft?: FormDraft;
  onDraftChange?: (draft: FormDraft) => void;
}) {
  const context = useContext(SurveySlideContext);
  const t = useStudentText();
  const binding = element.survey!;
  const survey =
    interactive && context.enabled && binding.deckId === context.deckId
      ? context.surveys.find((s) => s.id === binding.surveyId)
      : undefined;
  const edit =
    draft?.kind === "survey" && draft.elementId === element.id
      ? draft
      : undefined;
  const question = edit?.value ?? survey ?? binding;
  return (
    <section
      className={`slide-survey ${interactive ? "is-interactive" : "is-preview"} ${onMoveStart ? "is-movable" : ""}`}
      data-slide-survey={interactive || undefined}
      aria-label={`スライド内アンケート：${question.question}`}
      style={
        {
          background: element.fill === "none" ? "#ffffff" : element.fill,
          borderColor: element.stroke,
          "--form-font-size": `${element.formFontSize ?? 20}px`,
        } as React.CSSProperties
      }
      onPointerDown={
        interactive
          ? (e) => {
              if (onMoveStart && canDragForm(e)) onMoveStart(e);
              else e.stopPropagation();
            }
          : undefined
      }
      onClick={interactive ? (e) => e.stopPropagation() : undefined}
      onDoubleClick={interactive ? (e) => e.stopPropagation() : undefined}
      onKeyDown={interactive ? (e) => e.stopPropagation() : undefined}
      onTouchStart={interactive ? (e) => e.stopPropagation() : undefined}
      onTouchEnd={interactive ? (e) => e.stopPropagation() : undefined}
    >
      <header>
        <span>
          {t("survey.heading")}{" "}
          {question.kind === "text"
            ? t("survey.kindText")
            : question.kind === "multiple"
              ? t("survey.kindMultiple")
              : t("survey.kindSingle")}
        </span>
        <h3>
          {edit ? (
            <FormDraftInput
              label="アンケートの質問を編集"
              value={edit.value.question}
              maxLength={200}
              onChange={(question) =>
                onDraftChange?.({ ...edit, value: { ...edit.value, question } })
              }
            />
          ) : (
            question.question
          )}
        </h3>
      </header>
      {edit ? (
        <div className="slide-survey-preview form-draft-options">
          {edit.value.kind === "text" ? (
            <div className="slide-survey-placeholder">ここに回答を入力</div>
          ) : (
            edit.value.options.map((option, index) => (
              <div key={index}>
                <span aria-hidden="true">
                  {edit.value.kind === "single" ? "○" : "□"}
                </span>
                <FormDraftInput
                  label={`選択肢${index + 1}を編集`}
                  value={option}
                  maxLength={60}
                  onChange={(text) =>
                    onDraftChange?.({
                      ...edit,
                      value: {
                        ...edit.value,
                        options: edit.value.options.map((previous, i) =>
                          i === index ? text : previous,
                        ),
                      },
                    })
                  }
                />
              </div>
            ))
          )}
        </div>
      ) : !interactive || !survey ? (
        <>
          <div className="slide-survey-preview">
            {question.kind === "text" ? (
              <div className="slide-survey-placeholder">
                {t("survey.placeholder")}
              </div>
            ) : (
              question.options.map((option, i) => <div key={i}>○ {option}</div>)
            )}
          </div>
          <p>
            {interactive
              ? binding.deckId !== context.deckId
                ? t("survey.otherWork")
                : t("common.unavailable")
              : t("survey.openShared")}
          </p>
        </>
      ) : (
        <SurveyAnswerForm survey={survey} embedded />
      )}
    </section>
  );
}
