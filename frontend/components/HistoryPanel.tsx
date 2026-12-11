import { useEffect, useRef } from "react";

import { formatWhen, truncate } from "@/lib/format";
import type { HistoryEntry, Vote } from "@/lib/types";

type HistoryPanelProps = {
  entries: HistoryEntry[];
  busy: boolean;
  onClose: () => void;
  onReview: (entry: HistoryEntry) => void;
  onReload: (entry: HistoryEntry) => void;
};

function voteLabel(vote: Vote): string {
  if (vote === "tie") return "Tie";
  if (vote === "left") return "Left wins";
  return "Right wins";
}

export function HistoryPanel({ entries, busy, onClose, onReview, onReload }: HistoryPanelProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const ignoreClose = useRef(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    return () => {
      ignoreClose.current = true;
      if (dialog.open) dialog.close();
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="history-dialog"
      aria-labelledby="history-title"
      onClose={() => {
        if (ignoreClose.current) return;
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="history-panel">
        <div className="history-header">
          <h2 id="history-title">History</h2>
          <button type="button" className="button button-quiet button-compact" onClick={onClose}>
            Close
          </button>
        </div>
        {entries.length === 0 ? (
          <p className="history-empty">Completed duels show up here after you vote.</p>
        ) : (
          <ul className="history-list">
            {entries.map((entry) => (
              <li key={entry.id} className="history-item">
                <p className="history-when">{formatWhen(entry.createdAt)}</p>
                <p className="history-input">{truncate(entry.input, 96)}</p>
                <p className="history-vote">{voteLabel(entry.vote)}</p>
                <div className="history-actions">
                  <button
                    type="button"
                    className="button button-quiet button-compact"
                    disabled={busy}
                    onClick={() => onReview(entry)}
                  >
                    Review
                  </button>
                  <button
                    type="button"
                    className="button button-quiet button-compact"
                    disabled={busy}
                    onClick={() => onReload(entry)}
                  >
                    Use inputs
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </dialog>
  );
}
