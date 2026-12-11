import type { DuelEvent, Side, SideView, Snapshot, Vote } from "./types";

export type Phase = "idle" | "running" | "voting" | "revealed" | "failed";

export type DuelState = {
  phase: Phase;
  busy: boolean;
  left: SideView;
  right: SideView;
  assignment: { left: "A" | "B"; right: "A" | "B" } | null;
  model: string | null;
  snapshot: Snapshot | null;
  vote: Vote | null;
  rationale: string;
  banner: string | null;
  announcement: string;
};

export type DuelAction =
  | { type: "run-requested" }
  | { type: "run-started"; snapshot: Snapshot }
  | { type: "http-error"; message: string }
  | { type: "event"; event: DuelEvent }
  | { type: "stream-ended-early" }
  | { type: "set-rationale"; rationale: string }
  | { type: "vote"; vote: Vote };

export function emptySide(): SideView {
  return {
    status: "idle",
    text: "",
    timeToFirstTokenMs: null,
    totalMs: null,
    error: null,
  };
}

export function createDuelState(): DuelState {
  return {
    phase: "idle",
    busy: false,
    left: emptySide(),
    right: emptySide(),
    assignment: null,
    model: null,
    snapshot: null,
    vote: null,
    rationale: "",
    banner: null,
    announcement: "",
  };
}

function sideName(side: Side): string {
  return side === "left" ? "Left" : "Right";
}

function patchSide(state: DuelState, side: Side, patch: Partial<SideView>): DuelState {
  return {
    ...state,
    [side]: { ...state[side], ...patch },
  };
}

function failureBanner(state: DuelState): string {
  const leftFailed = state.left.status === "failed";
  const rightFailed = state.right.status === "failed";
  if (leftFailed && rightFailed) {
    return "Both answers failed. Retry to run the same snapshot again.";
  }
  return "One answer failed. The other is still here. Retry to run the same snapshot again.";
}

function applyEvent(state: DuelState, event: DuelEvent): DuelState {
  switch (event.type) {
    case "run_start":
      return {
        ...patchSide(state, event.side, { status: "generating", error: null }),
        announcement: `${sideName(event.side)} is generating.`,
      };
    case "text_delta":
      return patchSide(state, event.side, {
        status: "generating",
        text: state[event.side].text + event.text,
      });
    case "run_complete":
      return {
        ...patchSide(state, event.side, {
          status: "complete",
          timeToFirstTokenMs: event.timeToFirstTokenMs,
          totalMs: event.totalMs,
          error: null,
        }),
        announcement: `${sideName(event.side)} is complete.`,
      };
    case "run_failure":
      return {
        ...patchSide(state, event.side, {
          status: "failed",
          error: event.message,
        }),
        announcement: `${sideName(event.side)} failed. ${event.message}`,
      };
    case "duel_complete": {
      const failed = state.left.status === "failed" || state.right.status === "failed";
      return {
        ...state,
        busy: false,
        assignment: event.assignment,
        model: event.model,
        phase: failed ? "failed" : "voting",
        banner: failed ? failureBanner(state) : null,
        announcement: failed
          ? "This duel did not finish. Voting is unavailable."
          : "Both answers are ready. You can vote.",
      };
    }
    default:
      return state;
  }
}

function failUnfinished(side: SideView): SideView {
  if (side.status === "complete") return side;
  return {
    ...side,
    status: "failed",
    error: side.error ?? "The connection ended before the duel finished.",
  };
}

export function duelReducer(state: DuelState, action: DuelAction): DuelState {
  switch (action.type) {
    case "run-requested":
      return { ...state, busy: true, banner: null, announcement: "Starting the duel." };
    case "run-started":
      return {
        ...state,
        busy: true,
        phase: "running",
        left: { ...emptySide(), status: "queued" },
        right: { ...emptySide(), status: "queued" },
        assignment: null,
        model: null,
        snapshot: action.snapshot,
        vote: null,
        rationale: "",
        banner: null,
        announcement: "Duel started. Left and right are queued.",
      };
    case "http-error":
      return {
        ...state,
        busy: false,
        banner: action.message,
        announcement: action.message,
      };
    case "event":
      return applyEvent(state, action.event);
    case "stream-ended-early":
      if (state.phase !== "running") {
        return {
          ...state,
          busy: false,
          banner: "The connection ended before the duel finished. Retry to run the same snapshot again.",
          announcement: "The connection ended before the duel finished. Voting is unavailable.",
        };
      }
      return {
        ...state,
        busy: false,
        phase: "failed",
        left: failUnfinished(state.left),
        right: failUnfinished(state.right),
        banner: "The connection ended before the duel finished. Retry to run the same snapshot again.",
        announcement: "The connection ended before the duel finished. Voting is unavailable.",
      };
    case "set-rationale":
      if (state.phase === "revealed") return state;
      return { ...state, rationale: action.rationale };
    case "vote":
      if (state.phase !== "voting") return state;
      return {
        ...state,
        phase: "revealed",
        vote: action.vote,
        announcement: action.vote === "tie" ? "Tie recorded." : `You picked the ${action.vote} answer.`,
      };
    default:
      return state;
  }
}
