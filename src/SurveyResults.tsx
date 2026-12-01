import { surveyAnswerText, surveyResponseTime } from "./surveyCsv";
import type { SurveyView } from "./surveys";

/**
 * アンケートの集計結果（集計・回答者ごとの回答・CSV・結果スライドの
 * 挿入/連動・連動グラフの公開切替）。試行#5 D1=B で結果の見場所は
 * 授業コンソールへ一本化したため、この部品はコンソール側で使う。
 */
export function SurveyResultsSection({
  survey,
  busy,
  hasLink,
  onPlaceResults,
  onTogglePublish,
  onDownloadResponses,
}: {
  survey: SurveyView;
  busy: boolean;
  hasLink: boolean;
  onPlaceResults: (mode: "insert" | "link") => void;
  onTogglePublish: () => void;
  onDownloadResponses: () => void;
}) {
  if (!survey.results) return null;
  const results = survey.results;
  return (
    <section className="survey-results" aria-label="集計結果">
      <h4>集計結果 · {results.count}人が回答</h4>
      {survey.kind === "text" ? (
        <ol>
          {results.texts.map((answer, i) => (
            <li key={i}>{answer}</li>
          ))}
        </ol>
      ) : (
        <>
          <p>
            {survey.kind === "multiple"
              ? "複数選択のため、割合の合計が100%を超える場合があります。"
              : "回答者に対する割合です。"}
          </p>
          {survey.options.map((option, i) => (
            <div className="survey-result" key={i}>
              <span>{option}</span>
              <meter
                min={0}
                max={Math.max(1, results.count)}
                value={results.counts[i]}
              />
              <strong>
                {results.counts[i]}件 (
                {results.count
                  ? Math.round((results.counts[i] / results.count) * 100)
                  : 0}
                %)
              </strong>
            </div>
          ))}
        </>
      )}
      <section className="survey-responses" aria-label="回答者ごとの回答">
        <div className="survey-response-heading">
          <h4>回答者ごとの回答</h4>
          <button
            className="button outline"
            disabled={busy || !results.count}
            onClick={onDownloadResponses}
          >
            回答結果をCSV保存
          </button>
        </div>
        <p>
          この管理用一覧とCSVはホスト専用です。CSVには各参加者の氏名・メールアドレス・最新の回答・回答日時を保存します。回答スライドの共有範囲はホストが設定します。
        </p>
        {!results.count ? (
          <p>まだ回答がありません。</p>
        ) : (
          <div className="survey-response-table-wrap">
            <table className="survey-response-table">
              <thead>
                <tr>
                  <th scope="col">回答者名</th>
                  <th scope="col">メールアドレス</th>
                  <th scope="col">回答</th>
                  <th scope="col">最終回答（日本時間）</th>
                </tr>
              </thead>
              <tbody>
                {(results.responses ?? []).map((answer) => (
                  <tr key={answer.respondentId}>
                    <th scope="row">{answer.name}</th>
                    <td>{answer.email || answer.respondentId}</td>
                    <td className="survey-response-answer">
                      {surveyAnswerText(survey, answer)}
                    </td>
                    <td>
                      <time dateTime={new Date(answer.updated).toISOString()}>
                        {surveyResponseTime(answer.updated)}
                      </time>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <p>
        スライドに挿入する集計には、回答者名・メールアドレスを含めません。
      </p>
      <p>
        挿入すると、集計結果や記述回答がスライドとして参加者にも公開されます。選択式のグラフは以後の回答変更を約3秒ごとに自動反映します。人数と選択肢ごとの件数だけを共有し、回答者情報は公開しません。記述回答は挿入時点の内容です。
      </p>
      <button
        className="button primary"
        disabled={busy || !results.count}
        onClick={() => onPlaceResults("insert")}
      >
        集計結果をスライドに挿入
      </button>
      {survey.kind !== "text" && (
        <div className="survey-live-actions">
          {hasLink && (
            <button
              className="button outline"
              disabled={busy || survey.status === "draft"}
              onClick={() => onPlaceResults("link")}
            >
              このページの既存グラフを連動
            </button>
          )}
          <button
            className="button outline"
            disabled={busy || survey.status === "draft"}
            onClick={onTogglePublish}
          >
            {survey.chartPublished
              ? "グラフの自動更新・集計共有を停止"
              : "グラフの自動更新を有効にする"}
          </button>
          <p>
            {survey.chartPublished
              ? "連動中：人数と選択肢別件数を作品の参加者へ共有しています。"
              : "連動を有効にすると、人数と選択肢別件数を作品の参加者へ共有します。以前挿入したグラフは、そのページで「既存グラフを連動」を一度実行してください。"}
          </p>
        </div>
      )}
    </section>
  );
}
