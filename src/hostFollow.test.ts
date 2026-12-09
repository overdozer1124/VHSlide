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
    // The presenter hands the role back.
    state = transitionFollow(
      state,
      { id: "8", action: "present-release", sessionId: "sess-1" },
      guest,
      book,
      6_000,
    ) as typeof state;
    expect(state.presenter).toBeUndefined();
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
    // A different connection for the same user cannot move.
    expect(
      status(() =>
        transitionFollow(
          state,
          { id: "3", action: "move", sessionId: "sess-1", target: pageTarget(1) },
          { ...guest2, connection: "socket-other" },
          book,
          4_000,
        ),
      ),
    ).toBe(409);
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
