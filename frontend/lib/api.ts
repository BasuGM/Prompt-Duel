import { createSseParser } from "./sse";
import type { DuelEvent, Snapshot, StatusResponse } from "./types";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8000";

export class DuelRequestError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DuelRequestError";
  }
}

export class IncompleteDuelError extends Error {
  constructor() {
    super("The connection ended before the duel finished.");
    this.name = "IncompleteDuelError";
  }
}

function isStatus(value: unknown): value is StatusResponse {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.model === "string" &&
    typeof record.ollamaReachable === "boolean" &&
    typeof record.modelInstalled === "boolean" &&
    (record.message === null || typeof record.message === "string")
  );
}

async function readError(response: Response): Promise<string> {
  try {
    const data: unknown = await response.json();
    if (data && typeof data === "object" && "detail" in data) {
      const detail = (data as { detail: unknown }).detail;
      if (typeof detail === "string" && detail.trim()) return detail;
    }
  } catch {
    // The body was not JSON.
  }
  if (response.status === 422) {
    return "Enter a task and both prompts before running a duel.";
  }
  return "The duel could not be started.";
}

export async function getStatus(signal?: AbortSignal): Promise<StatusResponse> {
  const response = await fetch(`${API_URL}/api/status`, { signal, cache: "no-store" });
  if (!response.ok) {
    throw new Error("Status request failed.");
  }
  const data: unknown = await response.json();
  if (!isStatus(data)) {
    throw new Error("Status request failed.");
  }
  return data;
}

export async function streamDuel(
  snapshot: Snapshot,
  handlers: {
    onOpen: () => void;
    onEvent: (event: DuelEvent) => void;
  },
  signal: AbortSignal,
): Promise<void> {
  let response: Response;
  try {
    response = await fetch(`${API_URL}/api/duel`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "text/event-stream",
      },
      body: JSON.stringify(snapshot),
      signal,
      cache: "no-store",
    });
  } catch (error) {
    if (signal.aborted) throw error;
    throw new DuelRequestError(
      "The comparison service could not be reached. Start the API with uvicorn on port 8000.",
    );
  }

  if (!response.ok) {
    throw new DuelRequestError(await readError(response));
  }
  if (!response.body) {
    throw new IncompleteDuelError();
  }

  handlers.onOpen();
  const parser = createSseParser();
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let sawComplete = false;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const events = parser.push(decoder.decode(value, { stream: true }));
      for (const event of events) {
        if (event.type === "duel_complete") sawComplete = true;
        handlers.onEvent(event);
      }
    }
  } catch (error) {
    if (signal.aborted || error instanceof IncompleteDuelError) throw error;
    if (!sawComplete) throw new IncompleteDuelError();
    throw error;
  }

  if (!sawComplete) throw new IncompleteDuelError();
}
