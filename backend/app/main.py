import logging
import random
from collections.abc import AsyncIterator

logging.basicConfig(level=logging.INFO)
logging.getLogger("httpx").setLevel(logging.WARNING)
logging.getLogger("httpcore").setLevel(logging.WARNING)

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse

from app.ollama import (
    OLLAMA_MODEL,
    ModelMissing,
    OllamaUnavailable,
    ensure_ready,
    fetch_status,
    stream_side,
)
from app.schemas import Assignment, DuelComplete, DuelEvent, DuelRequest, PromptId, StatusResponse

app = FastAPI(title="Prompt Duel")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ],
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type", "Accept"],
)


def _assignment() -> Assignment:
    if random.choice((True, False)):
        return Assignment(left="A", right="B")
    return Assignment(left="B", right="A")


def _prompt_for(prompt_id: PromptId, prompt_a: str, prompt_b: str) -> str:
    return prompt_a if prompt_id == "A" else prompt_b


def _sse(event: DuelEvent) -> str:
    return f"data: {event.model_dump_json()}\n\n"


@app.get("/api/status", response_model=StatusResponse)
async def status() -> StatusResponse:
    payload = await fetch_status()
    return StatusResponse.model_validate(payload)


@app.post("/api/duel")
async def duel(body: DuelRequest) -> StreamingResponse:
    task_input = body.input.strip()
    prompt_a = body.promptA.strip()
    prompt_b = body.promptB.strip()
    if not task_input or not prompt_a or not prompt_b:
        raise HTTPException(
            status_code=422,
            detail="Enter a task and both prompts before running a duel.",
        )

    try:
        await ensure_ready()
    except OllamaUnavailable as exc:
        raise HTTPException(status_code=503, detail=exc.message) from exc
    except ModelMissing as exc:
        raise HTTPException(status_code=404, detail=exc.message) from exc

    assignment = _assignment()

    async def events() -> AsyncIterator[str]:
        for side in ("left", "right"):
            prompt_id = assignment.left if side == "left" else assignment.right
            prompt = _prompt_for(prompt_id, prompt_a, prompt_b)
            async for event in stream_side(side, prompt, task_input):
                yield _sse(event)
        yield _sse(DuelComplete(model=OLLAMA_MODEL, assignment=assignment))

    return StreamingResponse(
        events(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
