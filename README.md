# Prompt Duel

![Node.js 22](https://img.shields.io/badge/Node.js-22-43853D?logo=nodedotjs&logoColor=white)
![Next.js 16](https://img.shields.io/badge/Next.js-16-111827?logo=nextdotjs&logoColor=white)
![React 19](https://img.shields.io/badge/React-19-087EA4?logo=react&logoColor=white)
![TypeScript 5](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![Python 3](https://img.shields.io/badge/Python-3-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.167-009688?logo=fastapi&logoColor=white)
![Ollama](https://img.shields.io/badge/Ollama-local-111111?logo=ollama&logoColor=white)
![Qwen2.5 1.5B](https://img.shields.io/badge/Qwen2.5-1.5B-615CED)

**One task. Two prompts.** Prompt Duel runs both prompts on the same input, with the same local model, then asks which answer you would ship.

- **Compare before you know which prompt wrote it.** Answers stream into Left and Right. Prompt names stay hidden until you vote.
- **See the timing with the reveal.** Time to first token and total time appear together with the prompt labels and your pick.
- **Keep the duels you judged.** A vote saves the task, both prompts, both answers, and the outcome in this browser.

![Prompt Duel workspace with the support reply preset, empty Left and Right cards, and voting still closed](docs/images/hero.jpg)

**Workspace.** The support preset is loaded, so the first duel can run as soon as Ollama is up.

## Quick start

Use Node.js 22 or later and Python 3.12 or later. Ollama serves the model on this machine.

```sh
ollama serve
ollama pull qwen2.5:1.5b
```

From `backend/`:

```sh
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --host 127.0.0.1 --port 8000 --workers 1
```

Keep `--workers 1`. That process holds one lock, so only one generation runs at a time, including requests from other tabs. Timers start after the lock is acquired, so queue time stays out of time to first token and total time.

From `frontend/`:

```sh
npm install
npm run dev
```

Open [Prompt Duel](http://127.0.0.1:3000). The page calls the API at `http://127.0.0.1:8000` unless `NEXT_PUBLIC_API_URL` is set. `OLLAMA_BASE_URL` defaults to `http://127.0.0.1:11434` and `OLLAMA_MODEL` defaults to `qwen2.5:1.5b`.

## Screens

![Both answers complete and unlabeled, with Left wins, Tie, and Right wins enabled](docs/images/compare.jpg)

**Comparison.** Both answers are finished and still unlabeled. Prompt names and timings stay hidden while you pick.

![The same duel after a Left vote, with Prompt A on the left, timings, and a blue outline on the picked card](docs/images/reveal.jpg)

**Reveal.** After the vote, prompt labels, time to first token, total time, and Your pick appear together. The picked card takes the blue outline.

![History dialog listing a saved support duel with Review and Use inputs](docs/images/history.jpg)

**History.** A saved duel can be reviewed on the cards or loaded back into the editors. History is kept in this browser and is written only after a vote.

## How the parts connect

The page, the API, and Ollama stay on this machine. The page never talks to the model directly.

```mermaid
flowchart LR
  page["Next.js page :3000"]
  api["FastAPI :8000"]
  lock["One generation lock"]
  model["Ollama :11434"]
  history["Browser history"]

  page -->|"GET /api/status"| api
  page -->|"POST /api/duel as SSE"| api
  api --> lock
  lock -->|"POST /api/chat"| model
  page -->|"Save after a vote"| history
```

**Page.** Presets, the task, both prompts, the two answer cards, the vote, and the history dialog. It reads status on load and streams a duel with `fetch`. Prompt names stay off the cards until you vote.

**API.** One worker. It checks the task and both prompts, checks that Ollama is up and the model is installed, then assigns Prompt A and Prompt B to Left and Right at random. That assignment is withheld until the last event.

**Lock.** One generation at a time, including duels from other tabs. The timer for a side starts after the lock is acquired, so waiting in the queue is not part of time to first token or total time.

**Ollama.** Both sides use the same model and the same options. The side's prompt is the system message. The shared task is the user message.

**History.** `localStorage` under `prompt-duel.history`, newest first, capped at 30. A duel is stored only after a vote.

### One duel

```mermaid
flowchart TD
  fill["Fill the task and both prompts"] --> run["Run duel"]
  run --> post["Page posts that snapshot"]
  post --> fields{"Task and both prompts present?"}
  fields -->|No| stay["Editors stay. A banner says what is missing."]
  fields -->|Yes| ready{"Ollama up and model installed?"}
  ready -->|No| banner["A banner names the problem. Nothing is saved."]
  ready -->|Yes| assign["API assigns A and B to Left and Right"]
  assign --> left["Generate Left behind the lock"]
  left --> right["Generate Right behind the lock"]
  right --> complete["Last event sends the assignment"]
  complete --> hidden["Cards stay unlabeled"]
  hidden --> vote["Vote Left, Tie, or Right"]
  vote --> reveal["Labels, timings, and Your pick appear together"]
  reveal --> save["The vote is written to history"]
```

**Left, then Right.** The API always generates the left card first, then the right card. Each side emits `run_start`, then `text_delta` chunks, then `run_complete` with both timings. If that side fails, it emits `run_failure` instead, and the other side still runs.

**Reveal.** `duel_complete` carries the model name and which card is Prompt A. The page holds those facts until the vote, then shows them with the timings and Your pick. A tie shows both prompts and both timings, with no Your pick.

**A stream that stops early.** If the browser loses the connection before `duel_complete`, the text already received stays on the cards, voting is disabled, and Retry posts the same snapshot again. That duel is not saved.

### Events on the wire

```mermaid
sequenceDiagram
  participant Page
  participant API
  participant Lock
  participant Ollama

  Page->>API: GET /api/status
  API->>Ollama: Is the model installed?
  Ollama-->>API: Reachable and installed
  API-->>Page: Model name for the header

  Page->>API: POST /api/duel
  API->>Lock: Acquire for Left
  API-->>Page: run_start left
  API->>Ollama: Stream the left prompt and the task
  Ollama-->>API: Token chunks
  API-->>Page: text_delta left
  Ollama-->>API: done
  API-->>Page: run_complete left
  API->>Lock: Release

  API->>Lock: Acquire for Right
  API-->>Page: run_start right
  API->>Ollama: Stream the right prompt and the same task
  Ollama-->>API: Token chunks, then done
  API-->>Page: text_delta right, then run_complete right
  API->>Lock: Release

  API-->>Page: duel_complete with the A and B assignment
  Page->>Page: Vote, then save history
```

The page buffers SSE until it has a whole `data:` frame, so an event split across two reads still parses. Status and the duel call go straight to the API. A Next.js rewrite is not in the path, because it can buffer the stream.

## Stack

| Area | Tools |
| --- | --- |
| Application | Next.js App Router, React, Node.js |
| Language | TypeScript, Python |
| API | FastAPI, Pydantic, Server-Sent Events |
| Inference | Ollama, Qwen2.5 1.5B |
| Measurement | Time to first token, total generation time |
| Judgment | Blind pairwise vote, saved history |
| Styling | CSS tokens, Inter |

Inference runs locally through Ollama. Both sides share one model and one set of options. The vote is the judgment: labels and timings stay hidden until both answers have finished and you pick a side or a tie.

## Checks

```sh
cd frontend && npm test
```

The parser test covers an SSE event split across two reads, and several events delivered in one read.

Inter is stored in `frontend/fonts/` and loaded with `next/font/local`, so the frontend build does not download a typeface. The files are under the [SIL Open Font License](frontend/fonts/LICENSE.txt).
