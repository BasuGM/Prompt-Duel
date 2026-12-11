"use client";

import { useEffect, useReducer, useRef, useState, useSyncExternalStore } from "react";

import { AnswerCard } from "@/components/AnswerCard";
import { Editors } from "@/components/Editors";
import { Header } from "@/components/Header";
import { HistoryPanel } from "@/components/HistoryPanel";
import { PresetBar } from "@/components/PresetBar";
import { VoteBar } from "@/components/VoteBar";
import { DuelRequestError, getStatus, IncompleteDuelError, streamDuel } from "@/lib/api";
import { createDuelState, duelReducer } from "@/lib/duel-state";
import { timingLine } from "@/lib/format";
import { loadHistory, rememberDuel, serverHistory, subscribeHistory } from "@/lib/history";
import { openingPreset, presets, type Preset } from "@/lib/presets";
import type { HistoryEntry, SideView, Snapshot, StatusResponse, Vote } from "@/lib/types";

const DEFAULT_MODEL = "qwen2.5:1.5b";

const API_DOWN: StatusResponse = {
  model: DEFAULT_MODEL,
  ollamaReachable: false,
  modelInstalled: false,
  message: "The comparison service isn't running. Start the API from the backend folder.",
};

function selectedPreset(input: string, promptA: string, promptB: string): Preset["id"] | null {
  return presets.find((preset) => preset.input === input && preset.promptA === promptA && preset.promptB === promptB)?.id ?? null;
}

function sideTiming(side: SideView, revealed: boolean): string | null {
  if (!revealed || side.timeToFirstTokenMs === null || side.totalMs === null) return null;
  return timingLine(side.timeToFirstTokenMs, side.totalMs);
}

export default function HomePage() {
  const [input, setInput] = useState(openingPreset.input);
  const [promptA, setPromptA] = useState(openingPreset.promptA);
  const [promptB, setPromptB] = useState(openingPreset.promptB);
  const [state, dispatch] = useReducer(duelReducer, undefined, createDuelState);
  const history = useSyncExternalStore(subscribeHistory, loadHistory, serverHistory);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [review, setReview] = useState<HistoryEntry | null>(null);
  const [status, setStatus] = useState<StatusResponse | null>(null);
  const historyButtonRef = useRef<HTMLButtonElement>(null);
  const reviewCloseRef = useRef<HTMLButtonElement>(null);
  const busyRef = useRef(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    getStatus(controller.signal)
      .then((next) => {
        if (!controller.signal.aborted) setStatus(next);
      })
      .catch(() => {
        if (!controller.signal.aborted) setStatus(API_DOWN);
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  const reviewing = review !== null && !state.busy;
  const revealed = reviewing || state.phase === "revealed";
  const left = reviewing
    ? {
        status: "complete" as const,
        text: review.left.answer,
        timeToFirstTokenMs: review.left.timeToFirstTokenMs,
        totalMs: review.left.totalMs,
        error: null,
      }
    : state.left;
  const right = reviewing
    ? {
        status: "complete" as const,
        text: review.right.answer,
        timeToFirstTokenMs: review.right.timeToFirstTokenMs,
        totalMs: review.right.totalMs,
        error: null,
      }
    : state.right;
  const vote = reviewing ? review.vote : state.vote;
  const rationale = reviewing ? review.rationale : state.rationale;
  const assignment = reviewing ? { left: review.left.prompt, right: review.right.prompt } : revealed ? state.assignment : null;
  const canVote = !reviewing && state.phase === "voting" && !state.busy;
  const retrySnapshot = !state.busy && state.phase === "failed" ? state.snapshot : null;

  async function start(snapshot: Snapshot) {
    if (busyRef.current) return;
    busyRef.current = true;
    setReview(null);
    dispatch({ type: "run-requested" });
    const controller = new AbortController();
    abortRef.current = controller;
    let opened = false;
    try {
      await streamDuel(
        snapshot,
        {
          onOpen: () => {
            opened = true;
            dispatch({ type: "run-started", snapshot });
          },
          onEvent: (event) => dispatch({ type: "event", event }),
        },
        controller.signal,
      );
    } catch (error) {
      if (controller.signal.aborted) return;
      if (error instanceof DuelRequestError) {
        dispatch({ type: "http-error", message: error.message });
      } else if (opened || error instanceof IncompleteDuelError) {
        dispatch({ type: "stream-ended-early" });
      } else {
        dispatch({
          type: "http-error",
          message: "The comparison service could not be reached. Start the API with uvicorn on port 8000.",
        });
      }
    } finally {
      busyRef.current = false;
      if (abortRef.current === controller) abortRef.current = null;
      if (!controller.signal.aborted) {
        getStatus()
          .then(setStatus)
          .catch(() => setStatus(API_DOWN));
      }
    }
  }

  function castVote(choice: Vote) {
    if (state.phase !== "voting" || !state.snapshot || !state.assignment || !state.model) return;
    const { left: liveLeft, right: liveRight } = state;
    if (
      liveLeft.timeToFirstTokenMs === null ||
      liveLeft.totalMs === null ||
      liveRight.timeToFirstTokenMs === null ||
      liveRight.totalMs === null
    ) {
      return;
    }
    const entry: HistoryEntry = {
      id: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
      model: state.model,
      input: state.snapshot.input,
      promptA: state.snapshot.promptA,
      promptB: state.snapshot.promptB,
      left: {
        prompt: state.assignment.left,
        answer: liveLeft.text,
        timeToFirstTokenMs: liveLeft.timeToFirstTokenMs,
        totalMs: liveLeft.totalMs,
      },
      right: {
        prompt: state.assignment.right,
        answer: liveRight.text,
        timeToFirstTokenMs: liveRight.timeToFirstTokenMs,
        totalMs: liveRight.totalMs,
      },
      vote: choice,
      rationale: state.rationale.trim(),
    };
    rememberDuel(entry);
    dispatch({ type: "vote", vote: choice });
  }

  function closeHistory() {
    setHistoryOpen(false);
    historyButtonRef.current?.focus();
  }

  function applyPreset(preset: Preset) {
    setInput(preset.input);
    setPromptA(preset.promptA);
    setPromptB(preset.promptB);
  }

  const note = reviewing
    ? "This is a saved duel. Prompt labels and timings are already revealed."
    : canVote
      ? "Pick the answer you would ship. Prompt labels and timings stay hidden until you vote."
      : state.phase === "failed"
        ? "Voting stays closed because this duel did not finish."
        : state.phase === "revealed" && vote === "tie"
          ? "Both answers stay on equal footing."
          : state.phase === "revealed"
            ? "Prompt labels, timings, and your pick are now visible."
            : "Voting opens when both answers finish.";

  const warning = status?.message ?? null;

  return (
    <div className="app">
      <a className="skip-link" href="#answers">
        Skip to answers
      </a>
      <Header
        model={status?.model ?? DEFAULT_MODEL}
        warning={warning}
        historyOpen={historyOpen}
        onHistory={() => setHistoryOpen(true)}
        historyButtonRef={historyButtonRef}
      />
      <main className="workspace">
        <div className="intro">
          <h1>Which answer would you ship?</h1>
          <p className="lede">One task. Two prompts.</p>
        </div>

        {state.banner ? <p className="banner">{state.banner}</p> : null}
        {reviewing ? (
          <div className="banner banner-review">
            <p>Reviewing a saved duel. The editors above stay as they are until you load these inputs.</p>
            <button
              ref={reviewCloseRef}
              type="button"
              className="button button-quiet button-compact"
              onClick={() => setReview(null)}
            >
              Close review
            </button>
          </div>
        ) : null}

        <PresetBar selectedId={selectedPreset(input, promptA, promptB)} onSelect={applyPreset} />
        <Editors
          input={input}
          promptA={promptA}
          promptB={promptB}
          onInput={setInput}
          onPromptA={setPromptA}
          onPromptB={setPromptB}
        />

        <div className="actions">
          <button
            type="button"
            className="button button-primary"
            disabled={state.busy}
            onClick={() => void start({ input, promptA, promptB })}
          >
            {state.busy ? "Running duel" : "Run duel"}
          </button>
          {retrySnapshot ? (
            <button type="button" className="button button-quiet" onClick={() => void start(retrySnapshot)}>
              Retry
            </button>
          ) : null}
        </div>

        <p className="sr-only" aria-live="polite" aria-atomic="true">
          {reviewing ? "Reviewing a saved duel." : state.announcement}
        </p>

        <section className="comparison" id="answers" aria-labelledby="answers-title">
          <h2 id="answers-title">Answers</h2>
          <div className="answers">
            <AnswerCard
              title="Left"
              side={left}
              promptId={assignment?.left ?? null}
              timing={sideTiming(left, revealed)}
              picked={revealed && vote === "left"}
            />
            <AnswerCard
              title="Right"
              side={right}
              promptId={assignment?.right ?? null}
              timing={sideTiming(right, revealed)}
              picked={revealed && vote === "right"}
            />
          </div>
        </section>

        <VoteBar
          canVote={canVote}
          vote={vote}
          rationale={rationale}
          note={note}
          tie={revealed && vote === "tie"}
          onRationale={(value) => dispatch({ type: "set-rationale", rationale: value })}
          onVote={castVote}
        />
      </main>

      {historyOpen ? (
        <HistoryPanel
          entries={history}
          busy={state.busy}
          onClose={closeHistory}
          onReview={(entry) => {
            setReview(entry);
            setHistoryOpen(false);
            requestAnimationFrame(() => reviewCloseRef.current?.focus());
          }}
          onReload={(entry) => {
            setInput(entry.input);
            setPromptA(entry.promptA);
            setPromptB(entry.promptB);
            setReview(null);
            setHistoryOpen(false);
          }}
        />
      ) : null}
    </div>
  );
}
