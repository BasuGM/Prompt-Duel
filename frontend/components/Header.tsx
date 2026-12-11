import type { RefObject } from "react";

type HeaderProps = {
  model: string;
  warning: string | null;
  historyOpen: boolean;
  onHistory: () => void;
  historyButtonRef: RefObject<HTMLButtonElement | null>;
};

export function Header({ model, warning, historyOpen, onHistory, historyButtonRef }: HeaderProps) {
  return (
    <header className="site-header">
      <p className="wordmark">Prompt Duel</p>
      <div className="header-meta">
        <p className="model-pill">
          <span className="sr-only">Active model </span>
          {model}
        </p>
        <button
          ref={historyButtonRef}
          type="button"
          className="button button-quiet button-compact"
          aria-haspopup="dialog"
          aria-expanded={historyOpen}
          onClick={onHistory}
        >
          History
        </button>
      </div>
      {warning ? <p className="model-warning">{warning}</p> : null}
    </header>
  );
}
