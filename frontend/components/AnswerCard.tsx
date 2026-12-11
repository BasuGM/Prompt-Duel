import type { PromptId, SideView } from "@/lib/types";

const STATUS_LABEL: Record<SideView["status"], string | null> = {
  idle: null,
  queued: "Queued",
  generating: "Generating",
  complete: "Complete",
  failed: "Failed",
};

type AnswerCardProps = {
  title: "Left" | "Right";
  side: SideView;
  promptId: PromptId | null;
  timing: string | null;
  picked: boolean;
};

export function AnswerCard({ title, side, promptId, timing, picked }: AnswerCardProps) {
  const headingId = `answer-${title.toLowerCase()}`;
  const status = STATUS_LABEL[side.status];
  const placeholder =
    side.text.length > 0
      ? null
      : side.status === "idle"
        ? "Waiting for a duel."
        : side.status === "queued"
          ? "Waiting to start."
          : side.status === "generating"
            ? "Generating…"
            : null;

  return (
    <article
      className={picked ? "answer-card is-pick" : "answer-card"}
      aria-labelledby={headingId}
      aria-busy={side.status === "generating"}
    >
      <div className="answer-heading">
        <h3 id={headingId}>{title}</h3>
        {picked ? <p className="pick-label">Your pick</p> : null}
        {status ? (
          <p className="answer-status" data-status={side.status}>
            {status}
          </p>
        ) : null}
      </div>
      {promptId ? <p className="prompt-label">Prompt {promptId}</p> : null}
      {timing ? <p className="timing-label">{timing}</p> : null}
      {side.text ? <div className="answer-body">{side.text}</div> : null}
      {placeholder ? <p className="answer-placeholder">{placeholder}</p> : null}
      {side.error ? <p className="answer-error">{side.error}</p> : null}
    </article>
  );
}
