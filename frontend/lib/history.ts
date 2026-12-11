import type { HistoryEntry, HistorySide, PromptId, Vote } from "./types";

const STORAGE_KEY = "prompt-duel.history";
const MAX_ENTRIES = 30;
const listeners = new Set<() => void>();
const emptyHistory: HistoryEntry[] = [];
let cachedRaw: string | null = null;
let cachedEntries: HistoryEntry[] = emptyHistory;

function isPromptId(value: unknown): value is PromptId {
  return value === "A" || value === "B";
}

function isVote(value: unknown): value is Vote {
  return value === "left" || value === "right" || value === "tie";
}

function isDuration(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function isHistorySide(value: unknown): value is HistorySide {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return (
    isPromptId(record.prompt) &&
    typeof record.answer === "string" &&
    isDuration(record.timeToFirstTokenMs) &&
    isDuration(record.totalMs)
  );
}

export function isHistoryEntry(value: unknown): value is HistoryEntry {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.id === "string" &&
    typeof record.createdAt === "string" &&
    typeof record.model === "string" &&
    typeof record.input === "string" &&
    typeof record.promptA === "string" &&
    typeof record.promptB === "string" &&
    isHistorySide(record.left) &&
    isHistorySide(record.right) &&
    isVote(record.vote) &&
    typeof record.rationale === "string"
  );
}

function parseHistory(raw: string | null): HistoryEntry[] {
  if (!raw) return emptyHistory;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return emptyHistory;
    const entries = parsed.filter(isHistoryEntry).slice(0, MAX_ENTRIES);
    return entries.length === 0 ? emptyHistory : entries;
  } catch {
    return emptyHistory;
  }
}

export function loadHistory(): HistoryEntry[] {
  if (typeof window === "undefined") return emptyHistory;
  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (raw === cachedRaw) return cachedEntries;
  cachedRaw = raw;
  cachedEntries = parseHistory(raw);
  return cachedEntries;
}

export function subscribeHistory(listener: () => void): () => void {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function serverHistory(): HistoryEntry[] {
  return emptyHistory;
}

export function rememberDuel(entry: HistoryEntry): HistoryEntry[] {
  const next = [entry, ...loadHistory().filter((item) => item.id !== entry.id)].slice(0, MAX_ENTRIES);
  const raw = JSON.stringify(next);
  window.localStorage.setItem(STORAGE_KEY, raw);
  cachedRaw = raw;
  cachedEntries = next;
  for (const listener of listeners) listener();
  return next;
}
