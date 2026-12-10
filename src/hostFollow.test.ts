import { describe, it, expect } from "vitest";
import {
  idleFollow,
  transitionFollow,
  publicFollow,
  isPublicFollowState,
  expireFollow,
  FOLLOW_LEASE_MS,
  FollowError,
} from "./hostFollow";
import { sample } from "./model";

const book = sample();
const actor = {
  host: true,
  connection: "socket-a",
  user: { id: "owner", name: "先生" },
};
const target = {
  mode: "thinking",
  sheetId: "main",
  pageId: book.slides[0].id,
};
const share = { toolId: "tool-1", owner: "student-9", showNames: false };

describe("follow thinking share (stage 4c)", () => {
  it("keeps the share server-side and stamps a public share id", () => {
    const running = transitionFollow(
      idleFollow(),
      { id: "a", action: "start", target, share },
      actor,
      book,
    );
    expect(running.active).toBe(true);
    if (!running.active) throw new Error("not active");
    expect(running.share).toEqual(share);
    expect(running.target.shareId).toBeTruthy();
    const pub = publicFollow(running);
    expect(JSON.stringify(pub)).not.toContain("student-9");
    expect(JSON.stringify(pub)).not.toContain("tool-1");
    expect(isPublicFollowState(pub)).toBe(true);
    // A heartbeat keeps the same share and share id.
    const beat = transitionFollow(
      running,
      { id: "b", action: "heartbeat", sessionId: running.sessionId },
      actor,
      book,
    );
    if (!beat.active) throw new Error("not active");
    expect(beat.share).toEqual(share);
    expect(beat.target.shareId).toBe(running.target.shareId);
    // Stopping clears everything.
    const stopped = transitionFollow(
      beat,
      { id: "c", action: "stop", sessionId: running.sessionId },
      actor,
      book,
    );
    expect(stopped.active).toBe(false);
  });
  it("rotates the share id when the chart changes and drops it for other modes", () => {
    const running = transitionFollow(
      idleFollow(),
      { id: "a", action: "start", target, share },
      actor,
      book,
    );
    if (!running.active) throw new Error("not active");
    const moved = transitionFollow(
      running,
      {
        id: "b",
        action: "move",
        sessionId: running.sessionId,
        target,
        share: { ...share, owner: "student-7" },
      },
      actor,
      book,
    );
    if (!moved.active) throw new Error("not active");
    expect(moved.share?.owner).toBe("student-7");
    expect(moved.target.shareId).not.toBe(running.target.shareId);
    const paged = transitionFollow(
      moved,
      {
        id: "c",
        action: "move",
        sessionId: running.sessionId,
        target: { mode: "page", sheetId: "main", pageId: book.slides[0].id },
      },
      actor,
      book,
    );
    if (!paged.active) throw new Error("not active");
    expect(paged.share).toBeUndefined();
    expect(paged.target.shareId).toBeUndefined();
  });
  it("rejects a thinking target without a valid share", () => {
    expect(() =>
      transitionFollow(
        idleFollow(),
        { id: "a", action: "start", target },
        actor,
        book,
      ),
    ).toThrow(FollowError);
    expect(() =>
      transitionFollow(
        idleFollow(),
        {
          id: "a",
          action: "start",
          target,
          share: { toolId: "tool-1", owner: "x", showNames: "yes" },
        },
        actor,
        book,
      ),
    ).toThrow(FollowError);
  });
});

describe("follow presenter delegation", () => {
  const guest = {
    host: false,
    connection: "socket-g1",
    user: { id: "student-1", name: "生徒1" },
  };
  const guest2 = {
    host: false,
    connection: "socket-g2",
    user: { id: "student-2", name: "生徒2" },
  };
  const pageTarget = (index: number) => ({
    mode: "page",
    sheetId: "main",
    pageId: book.slides[index].id,
  });
  const start = () =>
    transitionFollow(
      idleFollow(),
      { id: "s", action: "start", target: pageTarget(0) },
      actor,
      book,
      1_000,
      "sess-1",
    );
  const status = (fn: () => unknown) => {
    try {
      fn();
    } catch (error) {
      return (error as FollowError).status;
    }
    return 0;
  };

  it("runs the request -> approve -> move -> release flow", () => {
    let state = start();
    if (!state.active) throw new Error("not active");
    // A guest who is not the presenter cannot move or stop.
    expect(
      status(() =>
        transitionFollow(
          state,
          { id: "1", action: "move", sessionId: "sess-1", target: pageTarget(1) },
          guest,
          book,
          2_000,
        ),
      ),
    ).toBe(403);
    expect(
      status(() =>
        transitionFollow(
          state,
          { id: "2", action: "stop", sessionId: "sess-1" },
          guest,
          book,
          2_000,
        ),
      ),
    ).toBe(403);
    // Request, then the host approves: the requester's connection binds.
    state = transitionFollow(
      state,
      { id: "3", action: "present-request", sessionId: "sess-1" },
      guest,
      book,
      2_000,
    ) as typeof state;
    expect(state.presentRequests).toEqual([
      { id: "student-1", name: "生徒1" },
    ]);
    const pub = publicFollow(state);
    expect(JSON.stringify(pub)).not.toContain("socket-g1");
    expect(isPublicFollowState(pub)).toBe(true);
    state = transitionFollow(
      state,
      {
        id: "4",
        action: "present-approve",
        sessionId: "sess-1",
        presenterId: "student-1",
      },
      actor,
      book,
      3_000,
    ) as typeof state;
    expect(state.presenter).toEqual({ id: "student-1", name: "生徒1" });
    expect(state.presentRequests).toEqual([]);
    // The presenter moves the class; the follow lease is untouched.
    const lease = state.expiresAt;
    state = transitionFollow(
      state,
      { id: "5", action: "move", sessionId: "sess-1", target: pageTarget(1) },
      guest,
      book,
      4_000,
    ) as typeof state;
    expect(state.target.pageId).toBe(book.slides[1].id);
    expect(state.expiresAt).toBe(lease);
    // Another guest still cannot move, and the presenter cannot pin.
    expect(
      status(() =>
        transitionFollow(
          state,
          { id: "6", action: "move", sessionId: "sess-1", target: pageTarget(0) },
          guest2,
          book,
          5_000,
        ),
      ),
    ).toBe(403);
    expect(
      status(() =>
        transitionFollow(
          state,
          { id: "7", action: "pin", sessionId: "sess-1" },
          guest,
          book,
          5_000,
        ),
      ),
    ).toBe(403);
    // The presenter finishing ends the whole follow (the marker
    // tells the host's client to leave the presentation view).
    const ended = transitionFollow(
      state,
      { id: "8", action: "present-release", sessionId: "sess-1" },
      guest,
      book,
      6_000,
    );
    expect(ended.active).toBe(false);
    if (ended.active) throw new Error("follow must have ended");
    expect(ended.endedByPresenter).toBe(true);
  });

  it("lets the presenter pick a page while the class views the map", () => {
    let state = transitionFollow(
      idleFollow(),
      {
        id: "s",
        action: "start",
        target: { mode: "map", sheetId: "main", pageId: book.slides[0].id },
      },
      actor,
      book,
      1_000,
      "sess-1",
    );
    if (!state.active) throw new Error("not active");
    state = transitionFollow(
      state,
      {
        id: "n",
        action: "present-nominate",
        sessionId: "sess-1",
        presenterId: "student-1",
        presenterName: "生徒1",
      },
      actor,
      book,
      1_100,
    );
    if (!state.active) throw new Error("not active");
    const moved = transitionFollow(
      state,
      {
        id: "m",
        action: "move",
        sessionId: "sess-1",
        target: pageTarget(2),
      },
      guest,
      book,
      1_200,
    );
    if (!moved.active) throw new Error("not active");
    expect(moved.target).toEqual(pageTarget(2));
  });

  it("nomination binds on heartbeat; host move and revoke end it; only one presenter", () => {
    let state = start();
    if (!state.active) throw new Error("not active");
    state = transitionFollow(
      state,
      {
        id: "1",
        action: "present-nominate",
        sessionId: "sess-1",
        presenterId: "student-2",
        presenterName: "生徒2",
      },
      actor,
      book,
      2_000,
    ) as typeof state;
    expect(state.presenter).toEqual({ id: "student-2", name: "生徒2" });
    // The nominee's heartbeat binds their connection and renews.
    state = transitionFollow(
      state,
      { id: "2", action: "present-heartbeat", sessionId: "sess-1" },
      guest2,
      book,
      3_000,
    ) as typeof state;
    expect(state.presenterConnection).toBe("socket-g2");
    // A reconnected presenter (same user, new connection — a
    // dropped socket on a classroom device) rebinds and keeps
    // driving; they are never locked out of their own presentation.
    state = transitionFollow(
      state,
      { id: "3", action: "move", sessionId: "sess-1", target: pageTarget(1) },
      { ...guest2, connection: "socket-other" },
      book,
      4_000,
    ) as typeof state;
    expect(state.target).toEqual(pageTarget(1));
    expect(state.presenterConnection).toBe("socket-other");
    // Nominating someone else replaces the presenter at once.
    state = transitionFollow(
      state,
      {
        id: "4",
        action: "present-nominate",
        sessionId: "sess-1",
        presenterId: "student-1",
        presenterName: "生徒1",
      },
      actor,
      book,
      5_000,
    ) as typeof state;
    expect(state.presenter?.id).toBe("student-1");
    // The host moving ends the delegation on the spot.
    state = transitionFollow(
      state,
      { id: "5", action: "move", sessionId: "sess-1", target: pageTarget(1) },
      actor,
      book,
      6_000,
    ) as typeof state;
    expect(state.presenter).toBeUndefined();
    // Revoke after a fresh nomination.
    state = transitionFollow(
      state,
      {
        id: "6",
        action: "present-nominate",
        sessionId: "sess-1",
        presenterId: "student-1",
        presenterName: "生徒1",
      },
      actor,
      book,
      7_000,
    ) as typeof state;
    state = transitionFollow(
      state,
      { id: "7", action: "present-revoke", sessionId: "sess-1" },
      actor,
      book,
      8_000,
    ) as typeof state;
    // Taking the role back ends only the delegation: the
    // gathering itself continues under the host.
    expect(state.active).toBe(true);
    expect(state.presenter).toBeUndefined();
  });

  it("a lapsed presenter lease returns control to the host, follow continues", () => {
    let state = start();
    if (!state.active) throw new Error("not active");
    state = transitionFollow(
      state,
      {
        id: "1",
        action: "present-nominate",
        sessionId: "sess-1",
        presenterId: "student-1",
        presenterName: "生徒1",
      },
      actor,
      book,
      2_000,
    ) as typeof state;
    // The host's heartbeat extends the follow lease only; the
    // presenter's lease still lapses on its own schedule.
    state = transitionFollow(
      state,
      { id: "hb", action: "heartbeat", sessionId: "sess-1" },
      actor,
      book,
      40_000,
    ) as typeof state;
    const expired = expireFollow(state, 2_000 + FOLLOW_LEASE_MS + 1);
    expect(expired.active).toBe(true);
    if (!expired.active) throw new Error("follow ended");
    expect(expired.presenter).toBeUndefined();
    // Deny removes a request.
    let again = transitionFollow(
      expired,
      { id: "2", action: "present-request", sessionId: "sess-1" },
      guest2,
      book,
      3_000,
    ) as typeof state;
    again = transitionFollow(
      again,
      {
        id: "3",
        action: "present-deny",
        sessionId: "sess-1",
        presenterId: "student-2",
      },
      actor,
      book,
      4_000,
    ) as typeof again;
    expect(again.presentRequests).toEqual([]);
  });
});

describe("follow gather-and-present (starting the follow from a guest)", () => {
  const guest = {
    host: false,
    connection: "socket-g1",
    user: { id: "student-1", name: "生徒1" },
  };
  const guest2 = {
    host: false,
    connection: "socket-g2",
    user: { id: "student-2", name: "生徒2" },
  };
  const pageTarget = (index: number) => ({
    mode: "page",
    sheetId: "main",
    pageId: book.slides[index].id,
  });
  const status = (fn: () => unknown) => {
    try {
      fn();
    } catch (error) {
      return (error as FollowError).status;
    }
    return 0;
  };
  const ask = (state = idleFollow(), who = guest, at = pageTarget(2), now = 1_000) =>
    transitionFollow(
      state,
      { id: "g", action: "gather-request", target: at },
      who,
      book,
      now,
    );

  it("collects requests while idle; a repeat ask replaces the page", () => {
    let state = ask();
    if (state.active) throw new Error("must stay idle");
    expect(state.gatherRequests).toHaveLength(1);
    expect(state.gatherRequests?.[0]).toMatchObject({
      id: "student-1",
      name: "生徒1",
      target: pageTarget(2),
    });
    state = ask(state, guest2, pageTarget(0));
    if (state.active) throw new Error("must stay idle");
    expect(state.gatherRequests).toHaveLength(2);
    state = ask(state, guest, pageTarget(1), 2_000);
    if (state.active) throw new Error("must stay idle");
    expect(state.gatherRequests).toHaveLength(2);
    expect(
      state.gatherRequests?.find((r) => r.id === "student-1")?.target,
    ).toEqual(pageTarget(1));
    // The public state carries the requests as-is (names are public).
    expect(isPublicFollowState(publicFollow(state))).toBe(true);
  });

  it("approval starts the follow and the delegation together", () => {
    let state = ask();
    state = transitionFollow(
      state,
      { id: "a", action: "gather-approve", presenterId: "student-1" },
      actor,
      book,
      3_000,
      "sess-g",
    );
    if (!state.active) throw new Error("must be active");
    expect(state.target).toEqual(pageTarget(2));
    expect(state.presenter).toEqual({ id: "student-1", name: "生徒1" });
    expect(state.controller).toBe("socket-a");
    // The presenter binds their connection with a heartbeat and moves.
    state = transitionFollow(
      state,
      { id: "h", action: "present-heartbeat", sessionId: "sess-g" },
      guest,
      book,
      4_000,
    );
    if (!state.active) throw new Error("must be active");
    expect(state.presenterConnection).toBe("socket-g1");
    // If their socket drops and reconnects, the heartbeat from the
    // new connection rebinds instead of locking them out.
    state = transitionFollow(
      state,
      { id: "h2", action: "present-heartbeat", sessionId: "sess-g" },
      { ...guest, connection: "socket-g1-reconnected" },
      book,
      4_500,
    );
    if (!state.active) throw new Error("must be active");
    expect(state.presenterConnection).toBe("socket-g1-reconnected");
    state = transitionFollow(
      state,
      { id: "m", action: "move", sessionId: "sess-g", target: pageTarget(3) },
      guest,
      book,
      5_000,
    );
    if (!state.active) throw new Error("must be active");
    expect(state.target).toEqual(pageTarget(3));
  });

  it("deny and cancel remove requests; wrong roles and states fail", () => {
    let state = ask();
    state = ask(state, guest2);
    state = transitionFollow(
      state,
      { id: "d", action: "gather-deny", presenterId: "student-2" },
      actor,
      book,
      2_000,
    );
    if (state.active) throw new Error("must stay idle");
    expect(state.gatherRequests?.map((r) => r.id)).toEqual(["student-1"]);
    state = transitionFollow(
      state,
      { id: "c", action: "gather-cancel" },
      guest,
      book,
      2_500,
    );
    if (state.active) throw new Error("must stay idle");
    expect(state.gatherRequests).toBeUndefined();
    // A guest cannot approve, and the host cannot ask.
    expect(
      status(() =>
        transitionFollow(
          ask(),
          { id: "x", action: "gather-approve", presenterId: "student-1" },
          guest,
          book,
          1_500,
        ),
      ),
    ).toBe(403);
    expect(status(() => ask(idleFollow(), actor))).toBe(403);
    // Asking or approving while a follow is already running fails.
    const running = transitionFollow(
      idleFollow(),
      { id: "s", action: "start", target: pageTarget(0) },
      actor,
      book,
      1_000,
      "sess-1",
    );
    expect(status(() => ask(running))).toBe(409);
    expect(
      status(() =>
        transitionFollow(
          running,
          { id: "x", action: "gather-approve", presenterId: "student-1" },
          actor,
          book,
          1_500,
        ),
      ),
    ).toBe(409);
    // Approving a request that is not there fails.
    expect(
      status(() =>
        transitionFollow(
          idleFollow(),
          { id: "x", action: "gather-approve", presenterId: "student-9" },
          actor,
          book,
          1_500,
        ),
      ),
    ).toBe(409);
  });

  it("stale gather requests lapse on their own", () => {
    const state = ask(idleFollow(), guest, pageTarget(0), 1_000);
    const fresh = expireFollow(state, 60_000);
    if (fresh.active) throw new Error("must stay idle");
    expect(fresh.gatherRequests).toHaveLength(1);
    const lapsed = expireFollow(state, 121_001);
    if (lapsed.active) throw new Error("must stay idle");
    expect(lapsed.gatherRequests).toBeUndefined();
  });

  it("the presenter finishing ends the gathering; the next student can ask at once", () => {
    let state = ask();
    state = transitionFollow(
      state,
      { id: "a", action: "gather-approve", presenterId: "student-1" },
      actor,
      book,
      2_000,
      "sess-g",
    );
    if (!state.active) throw new Error("must be active");
    state = transitionFollow(
      state,
      { id: "r", action: "present-release", sessionId: "sess-g" },
      guest,
      book,
      3_000,
    );
    if (state.active) throw new Error("the gathering must have ended");
    expect(state.endedByPresenter).toBe(true);
    // On the very state the release produced, another student's
    // request is collected as usual.
    state = ask(state, guest2, pageTarget(1), 4_000);
    if (state.active) throw new Error("must stay idle");
    expect(state.gatherRequests?.map((r) => r.id)).toEqual(["student-2"]);
  });
});
