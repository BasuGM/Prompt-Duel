"""Local Ollama client.

A single process-wide lock serializes generations across requests, including
duels opened in other tabs. Timers start only after the lock is held so time
spent waiting is not included in latency.
"""

import asyncio
import json
import logging
import os
import time
from collections.abc import AsyncIterator

import httpx

from app.schemas import DuelEvent, RunComplete, RunFailure, RunStart, Side, TextDelta

logger = logging.getLogger("prompt_duel")

OLLAMA_BASE_URL = os.environ.get("OLLAMA_BASE_URL", "http://127.0.0.1:11434").rstrip("/")
OLLAMA_MODEL = os.environ.get("OLLAMA_MODEL", "qwen2.5:1.5b")
GENERATION_OPTIONS = {"temperature": 0.7, "num_predict": 512}
TIMEOUT = httpx.Timeout(connect=3.0, read=180.0, write=30.0, pool=10.0)

generation_lock = asyncio.Lock()


class OllamaUnavailable(Exception):
    def __init__(self, message: str) -> None:
        super().__init__(message)
        self.message = message


class ModelMissing(Exception):
    def __init__(self, message: str) -> None:
        super().__init__(message)
        self.message = message


def unavailable_message() -> str:
    return "Ollama isn't running. Start it with `ollama serve`."


def missing_model_message() -> str:
    return f"Model {OLLAMA_MODEL} isn't installed. Run `ollama pull {OLLAMA_MODEL}`."


def model_installed(names: list[str], model: str) -> bool:
    for name in names:
        if name == model or name.split(":")[0] == model:
            return True
    return False


async def fetch_status() -> dict[str, object]:
    try:
        async with httpx.AsyncClient(timeout=TIMEOUT) as client:
            response = await client.get(f"{OLLAMA_BASE_URL}/api/tags")
            response.raise_for_status()
            payload = response.json()
    except (httpx.HTTPError, OSError, ValueError):
        return {
            "model": OLLAMA_MODEL,
            "ollamaReachable": False,
            "modelInstalled": False,
            "message": unavailable_message(),
        }

    names: list[str] = []
    models = payload.get("models", []) if isinstance(payload, dict) else []
    if isinstance(models, list):
        for item in models:
            if not isinstance(item, dict):
                continue
            raw = item.get("name") or item.get("model") or ""
            if isinstance(raw, str) and raw:
                names.append(raw)

    installed = model_installed(names, OLLAMA_MODEL)
    return {
        "model": OLLAMA_MODEL,
        "ollamaReachable": True,
        "modelInstalled": installed,
        "message": None if installed else missing_model_message(),
    }


async def ensure_ready() -> None:
    status = await fetch_status()
    if not status["ollamaReachable"]:
        raise OllamaUnavailable(str(status["message"]))
    if not status["modelInstalled"]:
        raise ModelMissing(str(status["message"]))


def _ms(seconds: float) -> int:
    return max(0, round(seconds * 1000))


def _failure_from_status(status_code: int, body: str) -> str:
    lowered = body.lower()
    if status_code == 404 or "not found" in lowered:
        return missing_model_message()
    return f"Ollama returned an error ({status_code})."


async def stream_side(side: Side, prompt: str, task_input: str) -> AsyncIterator[DuelEvent]:
    """Run one arm. Emits run_start only after the shared lock is acquired."""

    async with generation_lock:
        yield RunStart(side=side)
        started = time.perf_counter()
        first_token_at: float | None = None
        parts: list[str] = []
        saw_done = False
        failure: str | None = None

        try:
            async with httpx.AsyncClient(timeout=TIMEOUT) as client:
                async with client.stream(
                    "POST",
                    f"{OLLAMA_BASE_URL}/api/chat",
                    json={
                        "model": OLLAMA_MODEL,
                        "messages": [
                            {"role": "system", "content": prompt},
                            {"role": "user", "content": task_input},
                        ],
                        "stream": True,
                        "keep_alive": "10m",
                        "options": GENERATION_OPTIONS,
                    },
                ) as response:
                    if response.status_code >= 400:
                        body = (await response.aread()).decode("utf-8", errors="replace")
                        failure = _failure_from_status(response.status_code, body)
                    else:
                        async for line in response.aiter_lines():
                            if not line.strip():
                                continue
                            try:
                                payload = json.loads(line)
                            except json.JSONDecodeError:
                                failure = "Ollama sent a response that could not be read."
                                break
                            if not isinstance(payload, dict):
                                failure = "Ollama sent a response that could not be read."
                                break
                            error = payload.get("error")
                            if error:
                                failure = str(error)
                                break
                            message = payload.get("message")
                            content = ""
                            if isinstance(message, dict):
                                raw = message.get("content")
                                if isinstance(raw, str):
                                    content = raw
                            if content:
                                if first_token_at is None:
                                    first_token_at = time.perf_counter()
                                parts.append(content)
                                yield TextDelta(side=side, text=content)
                            if payload.get("done") is True:
                                saw_done = True
                                break
        except httpx.TimeoutException:
            failure = "Ollama took too long to respond. Retry the duel."
        except (httpx.HTTPError, OSError):
            failure = (
                "Lost the connection to Ollama while generating. "
                "Check that `ollama serve` is running, then retry."
            )

        if failure is None and not saw_done:
            failure = "The model stream ended before it finished."
        if failure is None and not "".join(parts).strip():
            failure = "The model returned an empty answer."
        if failure is None and first_token_at is None:
            failure = "The model returned an empty answer."

        if failure is not None:
            logger.info("side %s failed: %s", side, failure)
            yield RunFailure(side=side, message=failure)
            return

        total_ms = _ms(time.perf_counter() - started)
        ttft_ms = _ms((first_token_at or started) - started)
        logger.info("side %s complete ttft=%sms total=%sms", side, ttft_ms, total_ms)
        yield RunComplete(side=side, timeToFirstTokenMs=ttft_ms, totalMs=total_ms)
