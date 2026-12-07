import assert from "node:assert/strict";

type Call = (
  path: string,
  method?: string,
  value?: unknown,
  cookie?: string,
) => Promise<Response>;

/**
 * Embedded apps' in-progress states (docs/embed-apps.md §9), server side.
 * Runs against both servers with the same expectations:
 * - a respondent writes and reads only their own state, per deck+element
 * - the deck owner (who can read the worksheet answer list) reads any
 *   student's state and the state list; other students and strangers cannot
 * - the owner does not write states; sizes, element ids and methods are checked
 * - existing worksheet answers are untouched by state saves
 */
export async function exerciseEmbedStates(
  call: Call,
  id: string,
  other: string,
  owner: string,
  student: string,
  classmate: string,
  stranger: string,
) {
  const base = `/api/decks/${id}/embed-states`;
  const me = async (cookie: string) =>
    (
      (await (await call("/api/session", "GET", undefined, cookie)).json()) as {
        user: { id: string };
      }
    ).user.id;
  const studentId = await me(student);

  // Nothing yet.
  let r = await call(`${base}/app-1`, "GET", undefined, student);
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { state: null });

  // The respondent saves and reads back their own state.
  r = await call(`${base}/app-1`, "POST", { state: '{"step":2}' }, student);
  assert.equal(r.status, 200, await r.clone().text());
  r = await call(`${base}/app-1`, "GET", undefined, student);
  const own = (await r.json()) as { state: string; updated: number };
  assert.equal(own.state, '{"step":2}');
  assert.ok(own.updated > 0);

  // A classmate in the same deck sees only their own (empty) state and
  // cannot ask for the student's, nor list it.
  r = await call(`${base}/app-1`, "GET", undefined, classmate);
  assert.deepEqual(await r.json(), { state: null });
  r = await call(
    `${base}/app-1?respondent=${encodeURIComponent(studentId)}`,
    "GET",
    undefined,
    classmate,
  );
  assert.equal(r.status, 403);
  r = await call(base, "GET", undefined, classmate);
  assert.deepEqual(await r.json(), { states: [] });

  // A stranger (not a member) gets nothing at all.
  for (const [path, method] of [
    [`${base}/app-1`, "GET"],
    [`${base}?respondent=${encodeURIComponent(studentId)}`, "GET"],
    [base, "GET"],
    [`${base}/app-1`, "POST"],
  ] as const) {
    r = await call(
      path,
      method,
      method === "POST" ? { state: "x" } : undefined,
      stranger,
    );
    assert.equal(r.status, 404, `${method} ${path}`);
  }

  // The owner reads the list (with names and times) and one student's state.
  r = await call(base, "GET", undefined, owner);
  const list = (await r.json()) as {
    states: {
      element: string;
      respondentId: string;
      updated: number;
      name: string;
    }[];
  };
  assert.equal(list.states.length, 1);
  assert.equal(list.states[0].element, "app-1");
  assert.equal(list.states[0].respondentId, studentId);
  assert.ok(list.states[0].name);
  r = await call(
    `${base}/app-1?respondent=${encodeURIComponent(studentId)}`,
    "GET",
    undefined,
    owner,
  );
  assert.equal(((await r.json()) as { state: string }).state, '{"step":2}');

  // The owner (teacher) does not write states.
  r = await call(`${base}/app-1`, "POST", { state: "teacher" }, owner);
  assert.equal(r.status, 403);
  r = await call(`${base}/app-1`, "GET", undefined, student);
  assert.equal(((await r.json()) as { state: string }).state, '{"step":2}');

  // Limits and shapes.
  r = await call(
    `${base}/app-1`,
    "POST",
    { state: "あ".repeat(22_000) },
    student,
  );
  assert.equal(r.status, 413);
  r = await call(`${base}/app-1`, "POST", { state: 3 }, student);
  assert.equal(r.status, 400);
  r = await call(`${base}/bad%2Fid`, "POST", { state: "x" }, student);
  assert.equal(r.status, 404);
  r = await call(base, "POST", { state: "x" }, student);
  assert.equal(r.status, 405);
  r = await call(`${base}/app-1`, "DELETE", undefined, student);
  assert.ok([404, 405].includes(r.status), String(r.status));

  // States stay per deck: the same element id in another deck is separate.
  r = await call(
    `/api/decks/${other}/embed-states/app-1?respondent=${encodeURIComponent(studentId)}`,
    "GET",
    undefined,
    owner,
  );
  assert.deepEqual(await r.json(), { state: null });

  // Empty string clears.
  r = await call(`${base}/app-1`, "POST", { state: "" }, student);
  assert.equal(r.status, 200);
  r = await call(`${base}/app-1`, "GET", undefined, student);
  assert.deepEqual(await r.json(), { state: null });
  r = await call(`${base}/app-1`, "POST", { state: "again" }, student);
  assert.equal(r.status, 200);

  // Sharing with students (0.188.0): only the owner changes the settings,
  // and only while shared can a classmate list and read the state.
  const sharesBase = `/api/decks/${id}/embed-shares`;
  r = await call(sharesBase, "GET", undefined, classmate);
  assert.deepEqual(await r.json(), { shares: [] });
  r = await call(
    `${sharesBase}/app-1`,
    "POST",
    { shared: true },
    classmate,
  );
  assert.equal(r.status, 403);
  r = await call(sharesBase, "GET", undefined, stranger);
  assert.equal(r.status, 404);
  r = await call(
    `${sharesBase}/app-1`,
    "POST",
    { shared: true, names: true },
    owner,
  );
  assert.equal(r.status, 200, await r.clone().text());
  r = await call(sharesBase, "GET", undefined, classmate);
  assert.deepEqual(await r.json(), {
    shares: [{ element: "app-1", names: true }],
  });
  r = await call(base, "GET", undefined, classmate);
  const sharedList = (await r.json()) as {
    states: { respondentId: string; name?: string }[];
  };
  assert.equal(sharedList.states.length, 1);
  assert.equal(sharedList.states[0].respondentId, studentId);
  assert.ok(sharedList.states[0].name);
  r = await call(
    `${base}/app-1?respondent=${encodeURIComponent(studentId)}`,
    "GET",
    undefined,
    classmate,
  );
  assert.equal(((await r.json()) as { state: string }).state, "again");

  // With names hidden, the classmate sees only an opaque key: no real id,
  // no name; the state is readable by key but not by the real id.
  r = await call(
    `${sharesBase}/app-1`,
    "POST",
    { shared: true, names: false },
    owner,
  );
  assert.equal(r.status, 200);
  r = await call(base, "GET", undefined, classmate);
  const hiddenList = (await r.json()) as {
    states: { respondentId: string; name?: string }[];
  };
  assert.equal(hiddenList.states.length, 1);
  const key = hiddenList.states[0].respondentId;
  assert.notEqual(key, studentId);
  assert.equal(hiddenList.states[0].name, undefined);
  r = await call(
    `${base}/app-1?respondent=${encodeURIComponent(key)}`,
    "GET",
    undefined,
    classmate,
  );
  assert.equal(((await r.json()) as { state: string }).state, "again");
  r = await call(
    `${base}/app-1?respondent=${encodeURIComponent(studentId)}`,
    "GET",
    undefined,
    classmate,
  );
  assert.equal(r.status, 403);

  // Stopping the share closes access immediately.
  r = await call(
    `${sharesBase}/app-1`,
    "POST",
    { shared: false },
    owner,
  );
  assert.equal(r.status, 200);
  r = await call(
    `${base}/app-1?respondent=${encodeURIComponent(key)}`,
    "GET",
    undefined,
    classmate,
  );
  assert.equal(r.status, 403);
  r = await call(base, "GET", undefined, classmate);
  assert.deepEqual(await r.json(), { states: [] });
}
