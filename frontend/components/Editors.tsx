type EditorsProps = {
  input: string;
  promptA: string;
  promptB: string;
  onInput: (value: string) => void;
  onPromptA: (value: string) => void;
  onPromptB: (value: string) => void;
};

export function Editors({ input, promptA, promptB, onInput, onPromptA, onPromptB }: EditorsProps) {
  return (
    <div className="editors">
      <div className="field">
        <label className="field-label" htmlFor="task-input">
          Task
        </label>
        <textarea
          id="task-input"
          value={input}
          rows={4}
          onChange={(event) => onInput(event.target.value)}
        />
      </div>
      <div className="prompt-grid">
        <div className="field">
          <label className="field-label" htmlFor="prompt-a">
            Prompt A
          </label>
          <textarea
            id="prompt-a"
            value={promptA}
            rows={6}
            onChange={(event) => onPromptA(event.target.value)}
          />
        </div>
        <div className="field">
          <label className="field-label" htmlFor="prompt-b">
            Prompt B
          </label>
          <textarea
            id="prompt-b"
            value={promptB}
            rows={6}
            onChange={(event) => onPromptB(event.target.value)}
          />
        </div>
      </div>
    </div>
  );
}
