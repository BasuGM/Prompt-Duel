from typing import Literal

from pydantic import BaseModel

Side = Literal["left", "right"]
PromptId = Literal["A", "B"]


class DuelRequest(BaseModel):
    input: str
    promptA: str
    promptB: str


class StatusResponse(BaseModel):
    model: str
    ollamaReachable: bool
    modelInstalled: bool
    message: str | None = None


class Assignment(BaseModel):
    left: PromptId
    right: PromptId


class RunStart(BaseModel):
    type: Literal["run_start"] = "run_start"
    side: Side


class TextDelta(BaseModel):
    type: Literal["text_delta"] = "text_delta"
    side: Side
    text: str


class RunComplete(BaseModel):
    type: Literal["run_complete"] = "run_complete"
    side: Side
    timeToFirstTokenMs: int
    totalMs: int


class RunFailure(BaseModel):
    type: Literal["run_failure"] = "run_failure"
    side: Side
    message: str


class DuelComplete(BaseModel):
    type: Literal["duel_complete"] = "duel_complete"
    model: str
    assignment: Assignment


DuelEvent = RunStart | TextDelta | RunComplete | RunFailure | DuelComplete
