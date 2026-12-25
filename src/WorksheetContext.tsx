import { useAnswers } from "./AnswerStore";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import type { WorksheetView } from "./worksheets";
import { api } from "./cloud";
import { useDeckPoller } from "./deckPoll";
export type WorksheetContextValue = {
  deckId?: string;
  userId?: string;
  enabled: boolean;
  host?: boolean;
  readOnly?: boolean;
  error: string;
  sheets: WorksheetView[];
  refresh: () => Promise<WorksheetView[]>;
  update: (sheets: WorksheetView[]) => void;
};
export const WorksheetContext = createContext<WorksheetContextValue>({
  enabled: false,
  error: "",
  sheets: [],
  refresh: async () => [],
  update: () => {},
});
export const useWorksheets = () => useContext(WorksheetContext);
/** Imperative bridge for code that lives outside the provider tree (the
 * app shell duplicates answer fields and must register the new fields
 * with the same worksheet state the panels see). */
export type WorksheetHandle = {
  update: (sheets: WorksheetView[]) => void;
  refresh: () => Promise<WorksheetView[]>;
  sheets: () => WorksheetView[];
};
export function WorksheetProvider({
  deckId,
  userId,
  host,
  blocked,
  pollActive = false,
  handleRef,
  children,
}: {
  deckId?: string;
  userId?: string;
  host: boolean;
  blocked: boolean;
  pollActive?: boolean;
  handleRef?: { current: WorksheetHandle | null };
  children?: ReactNode;
}) {
  const scope = `${deckId}:${userId}:${host}:${blocked}`;
  return (
    <WorksheetSession
      key={scope}
      {...{ deckId, userId, host, blocked, pollActive, handleRef }}
    >
      {children}
    </WorksheetSession>
  );
}
function WorksheetSession({
  deckId,
  userId,
  host,
  blocked,
  pollActive,
  handleRef,
  children,
}: {
  deckId?: string;
  userId?: string;
  host: boolean;
  blocked: boolean;
  pollActive: boolean;
  handleRef?: { current: WorksheetHandle | null };
  children?: ReactNode;
}) {
  const [sheets, setSheets] = useState<WorksheetView[]>([]);
  const answers = useAnswers();
  useEffect(() => {
    if (answers.saved?.kind === "worksheet")
      update(answers.saved.data.worksheets);
  }, [answers.saved]);
  useEffect(() => {
    answers.reconcile(
      "worksheet",
      sheets.map((s) => s.id),
    );
  }, [sheets]);

  const [error, setError] = useState("");
  const alive = useRef(true);
  const generation = useRef(0);
  const enabled = !!deckId && !!userId && !blocked;
  const poller = useDeckPoller();
  function update(data: WorksheetView[]) {
    if (alive.current) {
      generation.current++;
      setSheets(data);
    }
  }
  const listVersion = useRef<number | null>(null);
  const sheetsRef = useRef<WorksheetView[]>([]);
  sheetsRef.current = sheets;
  async function refresh() {
    if (!enabled) return [];
    if (poller) {
      await poller.pollNow();
      return sheetsRef.current;
    }
    const version = ++generation.current;
    const known = listVersion.current;
    const data = await api<{
      worksheets?: WorksheetView[];
      version?: number;
      unchanged?: boolean;
    }>(
      `/api/decks/${deckId}/worksheets${known !== null ? `?v=${known}` : ""}`,
    );
    if (typeof data.version === "number") listVersion.current = data.version;
    if (data.unchanged) return sheetsRef.current;
    const list = data.worksheets ?? [];
    if (alive.current && version === generation.current) {
      setSheets(list);
      setError("");
    }
    return list;
  }
  useEffect(() => {
    alive.current = true;
    if (!enabled || !poller) return;
    const off = poller.register("worksheets", {
      guard: generation,
      onData: (p) => {
        if (!alive.current) return;
        const list = (p.worksheets ?? []) as WorksheetView[];
        sheetsRef.current = list;
        setSheets(list);
        setError("");
      },
      onError: (e) => {
        if (!alive.current) return;
        sheetsRef.current = [];
        setSheets([]);
        setError(e.message);
      },
    });
    return () => {
      alive.current = false;
      generation.current++;
      off();
    };
  }, [poller, enabled, deckId, userId]);
  useEffect(() => {
    poller?.setWant("worksheets", pollActive ? 5000 : 30000);
  }, [poller, pollActive]);
  useEffect(() => {
    if (handleRef)
      handleRef.current = {
        update,
        refresh,
        sheets: () => sheetsRef.current,
      };
  });
  useEffect(
    () => () => {
      if (handleRef) handleRef.current = null;
    },
    [handleRef],
  );
  return (
    <WorksheetContext.Provider
      value={{ deckId, userId, host, enabled, error, sheets, refresh, update }}
    >
      {children}
    </WorksheetContext.Provider>
  );
}
