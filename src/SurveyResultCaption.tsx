import { useContext } from "react";
import type { Element } from "./model";
import { SurveySlideContext } from "./SurveySlideContext";
import { resolveSurveyResult } from "./surveyResults";
import { RichTextView } from "./RichTextView";
import { useDisplayMode } from "./StudentTextContext";
export function SurveyResultCaption({ element }: { element: Element }) {
  const data = useContext(SurveySlideContext);
  const mode = useDisplayMode();
  return <RichTextView element={resolveSurveyResult(element, data, mode)} />;
}
