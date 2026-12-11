export type Side = "left" | "right";
export type PromptId = "A" | "B";
export type Vote = "left" | "right" | "tie";
export type SideStatus = "idle" | "queued" | "generating" | "complete" | "failed";

export type RunStartEvent = {
  type: "run_start";
  side: Side;
};

export type TextDeltaEvent = {
  type: "text_delta";
  side: Side;
  text: string;
};

export type RunCompleteEvent = {
  type: "run_complete";
  side: Side;
  timeToFirstTokenMs: number;
  totalMs: number;
};

export type RunFailureEvent = {
  type: "run_failure";
  side: Side;
  message: string;
};

export type Assignment = {
  left: PromptId;
  right: PromptId;
};

export type DuelCompleteEvent = {
  type: "duel_complete";
  model: string;
  assignment: Assignment;
};

export type DuelEvent =
  | RunStartEvent
  | TextDeltaEvent
  | RunCompleteEvent
  | RunFailureEvent
  | DuelCompleteEvent;

export type SideView = {
  status: SideStatus;
  text: string;
  timeToFirstTokenMs: number | null;
  totalMs: number | null;
  error: string | null;
};

export type Snapshot = {
  input: string;
  promptA: string;
  promptB: string;
};

export type HistorySide = {
  prompt: PromptId;
  answer: string;
  timeToFirstTokenMs: number;
  totalMs: number;
};

export type HistoryEntry = {
  id: string;
  createdAt: string;
  model: string;
  input: string;
  promptA: string;
  promptB: string;
  left: HistorySide;
  right: HistorySide;
  vote: Vote;
  rationale: string;
};

export type StatusResponse = {
  model: string;
  ollamaReachable: boolean;
  modelInstalled: boolean;
  message: string | null;
};
