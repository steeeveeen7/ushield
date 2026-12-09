from __future__ import annotations

from typing import Any, Literal
from pydantic import BaseModel, ConfigDict, Field, model_validator


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)


class Observation(StrictModel):
    observation_id: str = Field(min_length=1, max_length=100)
    run_id: str = Field(min_length=1, max_length=100)
    source_id: str = Field(min_length=1, max_length=60)
    source_type: Literal["camera_vehicle_tracks", "signal", "crossing", "radar", "field", "device_telemetry"]
    sequence: int = Field(ge=0)
    observed_at: float
    received_at: float = 0
    replay_time_s: float | None = Field(default=None, ge=0)
    clock_domain: Literal["replay", "wall"] = "wall"
    simulated: bool = False
    quality: Literal["usable", "uncertain", "invalid"] = "usable"
    derived_from: list[str] = Field(default_factory=list, max_length=20)
    payload: dict[str, Any]

    @model_validator(mode="after")
    def validate_clock(self):
        if self.clock_domain == "replay" and self.replay_time_s is None:
            raise ValueError("Replay observations require replay_time_s")
        return self


class ObservationBatch(StrictModel):
    observations: list[Observation] = Field(min_length=1, max_length=100)


class StartRequest(StrictModel):
    seed: int = Field(default=42, ge=0, le=1000000)


class Conditions(StrictModel):
    qod_mode: Literal["available", "rejected", "unavailable"] | None = None
    crossing_b: int | None = Field(default=None, ge=0, le=100)
    crossing_c: int | None = Field(default=None, ge=0, le=100)
    route_b_closed: bool | None = None
    route_c_closed: bool | None = None
    camera_stale: bool | None = None
    sensor_conflict: bool | None = None
    obstacle_removed: bool | None = None
    paused: bool | None = None


class Approval(StrictModel):
    plan_version: int = Field(ge=1)
    evidence_revision: int = Field(ge=0)
    idempotency_key: str = Field(min_length=8, max_length=100)
    manual: bool = False


class Rejection(StrictModel):
    plan_version: int = Field(ge=1)
    feedback: str = Field(default="", max_length=600)


class EvidenceResponse(StrictModel):
    occupied: bool | None
    note: str = Field(min_length=3, max_length=1000)
    observed_at: float
    attachment_id: str | None = Field(default=None, max_length=100)


class TaskAction(StrictModel):
    plan_version: int = Field(ge=1)
    idempotency_key: str = Field(min_length=8, max_length=100)
    note: str = Field(default="", max_length=1000)
    attachment_id: str | None = Field(default=None, max_length=100)


class OperatorLogin(StrictModel):
    code: str = Field(min_length=4, max_length=100)


class Telemetry(StrictModel):
    vehicle_id: str = Field(default="V17", max_length=40)
    seq: int = Field(ge=0)
    lat: float = Field(ge=-90, le=90)
    lon: float = Field(ge=-180, le=180)
    speed_ms: float = Field(ge=0, le=80)
    heading: float = Field(default=0, ge=0, le=360)
    acc_m: float = Field(default=10, ge=0, le=10000)
    net: str = Field(default="device-reported", max_length=50)
    t_client: int | None = None


class UploadReceipt(StrictModel):
    elapsed_ms: float = Field(gt=0, le=3600000)
