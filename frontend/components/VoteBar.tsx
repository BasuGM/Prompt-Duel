import type { Vote } from "@/lib/types";

type VoteBarProps = {
  canVote: boolean;
  vote: Vote | null;
  rationale: string;
  note: string;
  tie: boolean;
  onRationale: (value: string) => void;
  onVote: (vote: Vote) => void;
};

const CHOICES: { id: Vote; label: string }[] = [
  { id: "left", label: "Left wins" },
  { id: "tie", label: "Tie" },
  { id: "right", label: "Right wins" },
];

export function VoteBar({ canVote, vote, rationale, note, tie, onRationale, onVote }: VoteBarProps) {
  return (
    <section className="vote" aria-labelledby="vote-title">
      <h2 id="vote-title">Vote</h2>
      {tie ? <p className="tie-result">Tie</p> : null}
      <p className="vote-note">{note}</p>
      <div className="vote-choices" role="group" aria-label="Which answer would you ship?">
        {CHOICES.map((choice) => {
          const selected = vote === choice.id;
          return (
            <button
              key={choice.id}
              type="button"
              className={selected ? "button button-quiet is-selected" : "button button-quiet"}
              aria-pressed={selected}
              disabled={!canVote}
              onClick={() => onVote(choice.id)}
            >
              {choice.label}
            </button>
          );
        })}
      </div>
      <div className="field reason-field">
        <label className="field-label" htmlFor="vote-reason">
          Reason <span className="optional">optional</span>
        </label>
        <textarea
          id="vote-reason"
          rows={2}
          value={rationale}
          readOnly={!canVote}
          placeholder={canVote ? "What made this answer the one you would ship?" : undefined}
          onChange={(event) => onRationale(event.target.value)}
        />
      </div>
    </section>
  );
}
