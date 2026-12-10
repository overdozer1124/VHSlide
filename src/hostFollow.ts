import type { Deck } from "./model.ts";
export const FOLLOW_LEASE_MS = 45_000;
export type FollowTarget = {
  mode: "map" | "page" | "group" | "thinking" | "editslide";
  sheetId: string;
  pageId?: string;
  /** Group mode only: the webbing map to show, and the deck group
   * whose writings fill it ("" shows the whole map). */
  mapId?: string;
  groupId?: string;
  /** Thinking mode only: an opaque id for the chart being shown.
   * The chart itself (tool, owner, name setting) stays server-side
   * in the follow state's share, so no participant id ever reaches
   * the students' screens through the follow state. */
  shareId?: string;
};
/** The host's request to show one chart to the class: the follow
 * target's slide plus the share it carries. */
export type ChartShowRequest = FollowShare & {
  sheetId: string;
  pageId: string;
};
/** The host's request to show one student's free-edit slide to the
 * class: the definition and author whose snapshot is up, the name
 * setting chosen for this showing, and the base slide it belongs
 * to. The snapshot itself stays server-side. */
export type EditSlideShowRequest = {
  defId: string;
  owner: string;
  showNames: boolean;
  sheetId: string;
  pageId: string;
};
/** Thinking mode only, server-side: which chart the host is showing
 * and whether names may be shown with it. Never broadcast: the
 * public follow state carries only the target's shareId, and the
 * chart data itself is served by a dedicated share endpoint that
 * strips every id and author field. */
export type FollowShare = {
  toolId: string;
  owner: string;
  showNames: boolean;
  /** Edit-slide mode only: the definition whose answer snapshot is
   * being shown (toolId stays empty there). The snapshot itself
   * lives server-side in the deck's shares; students fetch it by
   * the target's shareId. */
  defId?: string;
};
/** A guest the host has handed page movement to (the presenter).
 * The name and id are public (the class sees who is presenting);
 * the connection and the lease stay server-side. */
export type FollowPresenter = { id: string; name: string };
/** A guest asking the host for the presenter role. Public like the
 * presenter: raising a hand is a public act in class. The requester's
 * connection stays server-side (requestConnections below). */
export type FollowPresentRequest = { id: string; name: string };
/** A guest asking the host to start the follow with themselves as
 * the presenter ("gather and present"), while no follow is running
 * yet. Carries the page the guest wants to show. Requests lapse
 * after GATHER_REQUEST_TTL_MS so a forgotten hand does not stay up
 * forever. Public like the presenter: the class sees who asks. */
export type FollowGatherRequest = {
  id: string;
  name: string;
  target: FollowTarget;
  requestedAt: number;
};
export const GATHER_REQUEST_TTL_MS = 120_000;
export type FollowState =
  | {
      active: false;
      revision: number;
      /** Guests waiting for the host to start the follow with them
       * as presenter. Only present while no follow is running. */
      gatherRequests?: FollowGatherRequest[];
      /** Set when the follow ended because the presenter finished
       * their own presentation (present-release): the host's client
       * leaves the presentation view for the editor, so the next
       * request meets the host where it can be handled. Endings by
       * any other route (the host's own stop, a lapsed lease) do
       * not set this. */
      endedByPresenter?: boolean;
    }
  | {
      active: true;
      revision: number;
      sessionId: string;
      controller: string;
      host: { id: string; name: string };
      startedAt: number;
      updatedAt: number;
      expiresAt: number;
      target: FollowTarget;
      pinned?: boolean;
      /** The host is in the presentation view: guests show the slide
       * alone, without any follow chrome. */
      presenting?: boolean;
      /** Thinking targets only: the chart being shown. Server-side
       * only; publicFollow strips it. */
      share?: FollowShare;
      /** The guest currently allowed to move the class between
       * pages. Only ever one; page targets only. */
      presenter?: FollowPresenter;
      /** Server-side only: the presenter's current connection and
       * the delegation lease. The connection rebinds whenever the
       * same user reconnects — a classroom device dropping its
       * socket must not lock the presenter out of their own
       * presentation. The delegation ends when the lease lapses
       * (the presenter heartbeats to renew it), when the host moves
       * or takes the role back, or when the presenter hands it back. */
      presenterConnection?: string;
      presenterUntil?: number;
      /** Guests waiting for the host to approve their request. */
      presentRequests?: FollowPresentRequest[];
      /** Server-side only: requester id -> the connection the
       * request came from, bound as the presenter connection on
       * approval. */
      requestConnections?: Record<string, string>;
    };
export const idleFollow = (revision = 0): FollowState => ({
  active: false,
  revision,
});
export class FollowError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
export function followTarget(value: unknown, book: Deck): FollowTarget {
  const v = value as FollowTarget;
  if (
    !v ||
    !["map", "page", "group", "thinking", "editslide"].includes(v.mode) ||
    typeof v.sheetId !== "string" ||
    !v.sheetId ||
    v.sheetId.length > 100 ||
    !(book.sheets ?? [{ id: "main" }]).some((s) => s.id === v.sheetId)
  )
    throw new FollowError(400, "追従先のシートが正しくありません。");
  if (
    v.pageId !== undefined &&
    (typeof v.pageId !== "string" ||
      v.pageId.length > 100 ||
      !book.slides.some(
        (s) => s.id === v.pageId && (s.sheetId ?? "main") === v.sheetId,
      ))
  )
    throw new FollowError(400, "追従先のページが見つかりません。");
  if (
    (v.mode === "page" ||
      v.mode === "group" ||
      v.mode === "thinking" ||
      v.mode === "editslide") &&
    !v.pageId
  )
    throw new FollowError(400, "追従先のページを指定してください。");
  if (v.mode === "thinking" || v.mode === "editslide")
    return { mode: v.mode, sheetId: v.sheetId, pageId: v.pageId };
  if (v.mode === "group") {
    if (
      typeof v.mapId !== "string" ||
      !v.mapId ||
      v.mapId.length > 100 ||
      typeof v.groupId !== "string" ||
      v.groupId.length > 100
    )
      throw new FollowError(400, "追従先のマップが正しくありません。");
    return {
      mode: v.mode,
      sheetId: v.sheetId,
      pageId: v.pageId,
      mapId: v.mapId,
      groupId: v.groupId,
    };
  }
  return {
    mode: v.mode,
    sheetId: v.sheetId,
    ...(v.pageId === undefined ? {} : { pageId: v.pageId }),
  };
}
function followShare(value: unknown): FollowShare {
  const v = value as FollowShare;
  if (
    !v ||
    typeof v.toolId !== "string" ||
    v.toolId.length > 100 ||
    typeof v.owner !== "string" ||
    v.owner.length > 100 ||
    typeof v.showNames !== "boolean" ||
    (v.defId !== undefined &&
      (typeof v.defId !== "string" || !v.defId || v.defId.length > 100)) ||
    (!v.toolId && !v.defId)
  )
    throw new FollowError(400, "見せるチャートの指定が正しくありません。");
  return {
    toolId: v.toolId,
    owner: v.owner,
    showNames: v.showNames,
    ...(v.defId ? { defId: v.defId } : {}),
  };
}
/** Apply a target the host sent: for a thinking target, validate
 * the share it carries and stamp the public shareId, keeping the
 * existing id while the same chart stays up (a new chart gets a
 * new id, so a stale share id stops working). Other modes carry
 * no share. */
function withShare(
  target: FollowTarget,
  value: unknown,
  current: FollowState,
): { target: FollowTarget; share?: FollowShare } {
  if (target.mode !== "thinking" && target.mode !== "editslide")
    return { target };
  const share = followShare(value);
  const keep =
    current.active &&
    current.share &&
    current.share.toolId === share.toolId &&
    current.share.defId === share.defId &&
    current.share.owner === share.owner &&
    current.share.showNames === share.showNames
      ? current.target.shareId
      : undefined;
  return { target: { ...target, shareId: keep ?? crypto.randomUUID() }, share };
}
/** The active state without any presenter delegation. */
function withoutPresenter(
  state: Extract<FollowState, { active: true }>,
): Extract<FollowState, { active: true }> {
  const {
    presenter: _p,
    presenterConnection: _c,
    presenterUntil: _u,
    ...rest
  } = state;
  return rest;
}

export function transitionFollow(
  current: FollowState,
  value: unknown,
  actor: {
    host: boolean;
    connection: string;
    user: { id: string; name: string };
  },
  book: Deck,
  now = Date.now(),
  sessionId: string = crypto.randomUUID(),
): FollowState {
  const v = value as {
    id: string;
    action: string;
    sessionId?: string;
    target?: unknown;
    presenting?: unknown;
    share?: unknown;
    presenterId?: unknown;
    presenterName?: unknown;
  };
  if (
    !v ||
    typeof v.id !== "string" ||
    !v.id ||
    v.id.length > 80 ||
    ![
      "start",
      "move",
      "stop",
      "heartbeat",
      "pin",
      "resume",
      "present-request",
      "present-cancel",
      "present-approve",
      "present-deny",
      "present-nominate",
      "present-revoke",
      "present-release",
      "present-heartbeat",
      "gather-request",
      "gather-cancel",
      "gather-approve",
      "gather-deny",
    ].includes(v.action)
  )
    throw new FollowError(400, "追従の通信形式が正しくありません。");
  // ---- Gather-and-present: while no follow is running, a guest
  // asks the host to start one with the guest as presenter. ----
  if (
    v.action === "gather-request" ||
    v.action === "gather-cancel" ||
    v.action === "gather-approve" ||
    v.action === "gather-deny"
  ) {
    if (v.action === "gather-request") {
      if (actor.host)
        throw new FollowError(403, "集合はホストが開始できます。");
      if (current.active)
        throw new FollowError(409, "すでに集合中です。");
      const target = followTarget(v.target, book);
      if (target.mode !== "page")
        throw new FollowError(
          400,
          "発表したいページを表示してから求めてください。",
        );
      const requests = current.active
        ? []
        : (current.gatherRequests ?? []);
      const entry: FollowGatherRequest = {
        id: actor.user.id,
        name: actor.user.name,
        target,
        requestedAt: now,
      };
      const replaced = requests.some((r) => r.id === actor.user.id);
      if (!replaced && requests.length >= 50)
        throw new FollowError(409, "いまは求めを受け付けられません。");
      return {
        active: false,
        revision: current.revision + 1,
        gatherRequests: replaced
          ? requests.map((r) => (r.id === actor.user.id ? entry : r))
          : [...requests, entry],
      };
    }
    if (v.action === "gather-cancel") {
      if (current.active) return current;
      const requests = (current.gatherRequests ?? []).filter(
        (r) => r.id !== actor.user.id,
      );
      if (requests.length === (current.gatherRequests ?? []).length)
        return current;
      return {
        active: false,
        revision: current.revision + 1,
        ...(requests.length ? { gatherRequests: requests } : {}),
      };
    }
    // Host decisions on a pending gather request.
    if (!actor.host)
      throw new FollowError(403, "判断できるのはホストだけです。");
    if (current.active)
      throw new FollowError(409, "すでに集合中です。");
    if (
      typeof v.presenterId !== "string" ||
      !v.presenterId ||
      v.presenterId.length > 100
    )
      throw new FollowError(400, "発表者の指定が正しくありません。");
    const requests = current.gatherRequests ?? [];
    const request = requests.find((r) => r.id === v.presenterId);
    if (v.action === "gather-deny") {
      if (!request) return current;
      const rest = requests.filter((r) => r.id !== v.presenterId);
      return {
        active: false,
        revision: current.revision + 1,
        ...(rest.length ? { gatherRequests: rest } : {}),
      };
    }
    // gather-approve: the follow and the delegation begin together,
    // at the page the guest asked to show. The presenter's
    // connection binds on their first heartbeat or move, exactly
    // like a nomination.
    if (!request)
      throw new FollowError(409, "その申請はもうありません。");
    return {
      active: true,
      revision: current.revision + 1,
      sessionId,
      controller: actor.connection,
      host: { id: actor.user.id, name: actor.user.name },
      startedAt: now,
      updatedAt: now,
      expiresAt: now + FOLLOW_LEASE_MS,
      target: request.target,
      presenter: { id: request.id, name: request.name },
      presenterUntil: now + FOLLOW_LEASE_MS,
    };
  }
  if (v.action === "start") {
    if (!actor.host)
      throw new FollowError(403, "追従を操作できるのはホストだけです。");
    if (current.active)
      throw new FollowError(
        409,
        "すでに追従中です。終了してから開始してください。",
      );
    const applied = withShare(followTarget(v.target, book), v.share, current);
    return {
      active: true,
      revision: current.revision + 1,
      sessionId,
      controller: actor.connection,
      host: { id: actor.user.id, name: actor.user.name },
      startedAt: now,
      updatedAt: now,
      expiresAt: now + FOLLOW_LEASE_MS,
      target: applied.target,
      ...(applied.share ? { share: applied.share } : {}),
      ...(v.presenting === true ? { presenting: true } : {}),
    };
  }
  if (!current.active || v.sessionId !== current.sessionId)
    throw new FollowError(
      409,
      "追従の状態が変わりました。現在の状態を確認してください。",
    );
  const presenterLive =
    !!current.presenter && (current.presenterUntil ?? 0) > now;
  const isPresenter =
    presenterLive && current.presenter!.id === actor.user.id;
  /** Guest actions never extend the host's follow lease. */
  const guestResult = (
    next: Extract<FollowState, { active: true }>,
  ): FollowState => ({
    ...next,
    revision: current.revision + 1,
    updatedAt: now,
  });

  if (!actor.host) {
    // ---- Guest actions: the presenter delegation only. ----
    if (v.action === "present-request") {
      if (isPresenter)
        throw new FollowError(409, "すでに発表者です。");
      const requests = current.presentRequests ?? [];
      if (requests.some((r) => r.id === actor.user.id)) return current;
      return guestResult({
        ...current,
        presentRequests: [
          ...requests,
          { id: actor.user.id, name: actor.user.name },
        ],
        requestConnections: {
          ...(current.requestConnections ?? {}),
          [actor.user.id]: actor.connection,
        },
      });
    }
    if (v.action === "present-cancel") {
      const requests = (current.presentRequests ?? []).filter(
        (r) => r.id !== actor.user.id,
      );
      if (requests.length === (current.presentRequests ?? []).length)
        return current;
      const connections = { ...(current.requestConnections ?? {}) };
      delete connections[actor.user.id];
      return guestResult({
        ...current,
        presentRequests: requests,
        requestConnections: connections,
      });
    }
    if (v.action === "present-release") {
      if (!isPresenter)
        throw new FollowError(403, "発表者だけが発表を終えられます。");
      // Finishing your own presentation ends the gathering too:
      // the class is released and the next student can ask to
      // present right away. This is the ONLY presenter-side ending
      // that stops the follow — the host taking the role back
      // (present-revoke, a host move) and the presenter dropping
      // off (lease lapse) end just the delegation, and the
      // gathering itself continues under the host.
      return {
        active: false,
        revision: current.revision + 1,
        endedByPresenter: true,
      };
    }
    if (v.action === "present-heartbeat") {
      if (!presenterLive || current.presenter!.id !== actor.user.id)
        throw new FollowError(403, "発表者だけが発表を続けられます。");
      return guestResult({
        ...current,
        presenterConnection: actor.connection,
        presenterUntil: now + FOLLOW_LEASE_MS,
      });
    }
    if (v.action === "move") {
      if (!isPresenter)
        throw new FollowError(403, "ページを移動できるのは発表者だけです。");
      if (current.target.mode !== "page" && current.target.mode !== "map")
        throw new FollowError(
          400,
          "いま見せている画面では、発表者はページを移動できません。",
        );
      if (current.pinned)
        throw new FollowError(400, "固定中は発表者はページを移動できません。");
      const target = followTarget(v.target, book);
      if (target.mode !== "page")
        throw new FollowError(
          400,
          "発表者が移動できるのはスライドのページだけです。",
        );
      return guestResult({
        ...current,
        target,
        presenterConnection: actor.connection,
        presenterUntil: now + FOLLOW_LEASE_MS,
      });
    }
    throw new FollowError(403, "追従を操作できるのはホストだけです。");
  }

  // ---- Host actions. ----
  if (v.action === "stop") return idleFollow(current.revision + 1);
  if (actor.connection !== current.controller)
    throw new FollowError(409, "追従を開始した画面から操作してください。");
  if (
    v.action === "present-approve" ||
    v.action === "present-deny" ||
    v.action === "present-nominate" ||
    v.action === "present-revoke"
  ) {
    if (v.action === "present-revoke")
      return { ...withoutPresenter(current), revision: current.revision + 1, updatedAt: now };
    if (
      typeof v.presenterId !== "string" ||
      !v.presenterId ||
      v.presenterId.length > 100
    )
      throw new FollowError(400, "発表者の指定が正しくありません。");
    if (v.action === "present-deny") {
      const connections = { ...(current.requestConnections ?? {}) };
      delete connections[v.presenterId];
      return {
        ...current,
        revision: current.revision + 1,
        updatedAt: now,
        presentRequests: (current.presentRequests ?? []).filter(
          (r) => r.id !== v.presenterId,
        ),
        requestConnections: connections,
      };
    }
    if (v.action === "present-approve") {
      const request = (current.presentRequests ?? []).find(
        (r) => r.id === v.presenterId,
      );
      if (!request)
        throw new FollowError(409, "その申請はもうありません。");
      const { requestConnections: _rc, ...rest } = current;
      return {
        ...rest,
        revision: current.revision + 1,
        updatedAt: now,
        presentRequests: [],
        presenter: { id: request.id, name: request.name },
        presenterConnection: current.requestConnections?.[request.id],
        presenterUntil: now + FOLLOW_LEASE_MS,
      };
    }
    // present-nominate: the host names a participant directly. The
    // name comes from the host's own member list; the connection
    // binds when the nominee's client heartbeats as presenter.
    if (
      typeof v.presenterName !== "string" ||
      !v.presenterName ||
      v.presenterName.length > 100
    )
      throw new FollowError(400, "発表者の指定が正しくありません。");
    const { requestConnections: _rc2, ...rest2 } = current;
    return {
      ...rest2,
      revision: current.revision + 1,
      updatedAt: now,
      presentRequests: [],
      presenter: { id: v.presenterId, name: v.presenterName },
      presenterConnection: undefined,
      presenterUntil: now + FOLLOW_LEASE_MS,
    };
  }
  if (v.action === "pin" && current.target.mode !== "page")
    throw new FollowError(400, "固定するスライドを表示してください。");
  const replaced =
    v.action === "resume"
      ? followTarget(v.target, book)
      : v.action === "move" && !current.pinned
        ? followTarget(v.target, book)
        : current.target;
  const applied =
    replaced === current.target
      ? { target: current.target, share: current.share }
      : withShare(replaced, v.share, current);
  const { share: _dropped, ...rest } = current;
  // The host moving (or replacing the target) ends any delegation
  // on the spot: control is back with the host.
  const base =
    v.action === "move" || v.action === "resume"
      ? withoutPresenter(rest)
      : rest;
  return {
    ...base,
    revision: current.revision + 1,
    updatedAt: now,
    expiresAt: now + FOLLOW_LEASE_MS,
    pinned:
      v.action === "pin"
        ? true
        : v.action === "resume"
          ? false
          : current.pinned,
    target: applied.target,
    ...(applied.share ? { share: applied.share } : {}),
    ...(typeof v.presenting === "boolean"
      ? { presenting: v.presenting }
      : {}),
  };
}
export function publicFollow(state: FollowState) {
  if (!state.active) return state;
  const {
    controller: _,
    share: _share,
    presenterConnection: _pc,
    presenterUntil: _pu,
    requestConnections: _rc,
    ...result
  } = state;
  return result;
}
export type PublicFollowState = ReturnType<typeof publicFollow>;
export function isPublicFollowState(
  value: unknown,
): value is PublicFollowState {
  const v = value as PublicFollowState;
  if (
    !v ||
    !Number.isSafeInteger(v.revision) ||
    v.revision < 0 ||
    typeof v.active !== "boolean"
  )
    return false;
  if (!v.active)
    return (
      (v.endedByPresenter === undefined ||
        typeof v.endedByPresenter === "boolean") &&
      (v.gatherRequests === undefined ||
      (Array.isArray(v.gatherRequests) &&
        v.gatherRequests.length <= 50 &&
        v.gatherRequests.every(
          (r) =>
            !!r &&
            typeof r.id === "string" &&
            r.id.length <= 100 &&
            typeof r.name === "string" &&
            r.name.length <= 100 &&
            !!r.target &&
            ["map", "page", "group", "thinking", "editslide"].includes(
              r.target.mode,
            ) &&
            typeof r.target.sheetId === "string" &&
            (r.target.pageId === undefined ||
              typeof r.target.pageId === "string") &&
            Number.isFinite(r.requestedAt),
        )))
    );
  return (
    typeof v.sessionId === "string" &&
    v.sessionId.length <= 100 &&
    !!v.host &&
    typeof v.host.id === "string" &&
    typeof v.host.name === "string" &&
    !!v.target &&
    ["map", "page", "group", "thinking", "editslide"].includes(v.target.mode) &&
    typeof v.target.sheetId === "string" &&
    (v.pinned === undefined || typeof v.pinned === "boolean") &&
    (v.presenting === undefined || typeof v.presenting === "boolean") &&
    (v.presenter === undefined ||
      (!!v.presenter &&
        typeof v.presenter.id === "string" &&
        v.presenter.id.length <= 100 &&
        typeof v.presenter.name === "string" &&
        v.presenter.name.length <= 100)) &&
    (v.presentRequests === undefined ||
      (Array.isArray(v.presentRequests) &&
        v.presentRequests.length <= 100 &&
        v.presentRequests.every(
          (r) =>
            !!r &&
            typeof r.id === "string" &&
            r.id.length <= 100 &&
            typeof r.name === "string" &&
            r.name.length <= 100,
        ))) &&
    (v.target.pageId === undefined || typeof v.target.pageId === "string") &&
    (v.target.mapId === undefined || typeof v.target.mapId === "string") &&
    (v.target.groupId === undefined || typeof v.target.groupId === "string") &&
    (v.target.shareId === undefined ||
      (typeof v.target.shareId === "string" && v.target.shareId.length <= 100)) &&
    Number.isFinite(v.startedAt) &&
    Number.isFinite(v.updatedAt) &&
    Number.isFinite(v.expiresAt)
  );
}

export function expireFollow(
  state: FollowState,
  now = Date.now(),
): FollowState {
  if (!state.active) {
    // Gather requests lapse on their own so a hand raised and
    // forgotten does not wait for the host forever.
    if (!state.gatherRequests?.length) return state;
    const kept = state.gatherRequests.filter(
      (r) => now - r.requestedAt < GATHER_REQUEST_TTL_MS,
    );
    if (kept.length === state.gatherRequests.length) return state;
    return {
      active: false,
      revision: state.revision + 1,
      ...(kept.length ? { gatherRequests: kept } : {}),
    };
  }
  if (!Number.isFinite(state.expiresAt) || state.expiresAt <= now)
    return idleFollow(state.revision + 1);
  // The follow itself continues under the host, but a presenter
  // whose lease lapsed (closed or stalled client) loses the role:
  // control returns to the host on its own.
  if (state.presenter && (state.presenterUntil ?? 0) <= now)
    return {
      ...withoutPresenter(state),
      revision: state.revision + 1,
      updatedAt: now,
    };
  return state;
}
