import type { Assignment, DuelEvent, PromptId, Side } from "./types";

function isSide(value: unknown): value is Side {
  return value === "left" || value === "right";
}

function isPromptId(value: unknown): value is PromptId {
  return value === "A" || value === "B";
}

function isMilliseconds(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isAssignment(value: unknown): value is Assignment {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return isPromptId(record.left) && isPromptId(record.right) && record.left !== record.right;
}

export function parseDuelEvent(value: unknown): DuelEvent | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;

  switch (record.type) {
    case "run_start":
      if (!isSide(record.side)) return null;
      return { type: "run_start", side: record.side };
    case "text_delta":
      if (!isSide(record.side) || typeof record.text !== "string") return null;
      return { type: "text_delta", side: record.side, text: record.text };
    case "run_complete":
      if (!isSide(record.side) || !isMilliseconds(record.timeToFirstTokenMs) || !isMilliseconds(record.totalMs)) {
        return null;
      }
      return {
        type: "run_complete",
        side: record.side,
        timeToFirstTokenMs: record.timeToFirstTokenMs,
        totalMs: record.totalMs,
      };
    case "run_failure":
      if (!isSide(record.side) || typeof record.message !== "string") return null;
      return { type: "run_failure", side: record.side, message: record.message };
    case "duel_complete":
      if (typeof record.model !== "string" || !isAssignment(record.assignment)) return null;
      return { type: "duel_complete", model: record.model, assignment: record.assignment };
    default:
      return null;
  }
}

function dataFromFrame(frame: string): string | null {
  const lines = frame.split("\n");
  const dataLines: string[] = [];
  for (const line of lines) {
    if (!line.startsWith("data:")) continue;
    const raw = line.slice(5);
    dataLines.push(raw.startsWith(" ") ? raw.slice(1) : raw);
  }
  if (dataLines.length === 0) return null;
  return dataLines.join("\n");
}

export function createSseParser(): { push: (chunk: string) => DuelEvent[] } {
  let buffer = "";

  return {
    push(chunk: string): DuelEvent[] {
      buffer += chunk;
      const events: DuelEvent[] = [];
      let boundary = buffer.indexOf("\n\n");
      while (boundary !== -1) {
        const frame = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);
        const data = dataFromFrame(frame);
        if (data) {
          let payload: unknown;
          try {
            payload = JSON.parse(data);
          } catch {
            throw new Error("Could not read a duel event.");
          }
          const event = parseDuelEvent(payload);
          if (!event) throw new Error("Could not read a duel event.");
          events.push(event);
        }
        boundary = buffer.indexOf("\n\n");
      }
      return events;
    },
  };
}
