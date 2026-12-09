from __future__ import annotations

import asyncio
import json
import math
import random
import time
import uuid
from collections import deque
from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

app = FastAPI(title="U-SHIELD", version="1.0.0")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])
LOG = Path(__file__).resolve().parents[1] / "data" / "events.jsonl"
LOG.parent.mkdir(parents=True, exist_ok=True)

SCENARIOS = {"normal", "red_light", "dropoff", "obstruction", "stale_data", "authorised_stop", "reroute_trap"}
state: dict[str, Any] = {
    "running": False, "scenario": "normal", "tick": 0, "incident_id": None,
    "verdict": "NORMAL", "vehicles": [], "traffic": {}, "evidence": [], "projection": [],
    "responses": [], "link": {"type": "REPLAY", "rtt_ms": 0, "jitter_ms": 0, "freshness_s": 0.2, "status": "REPLAY"},
    "timeline": [], "copilot": "Monitoring the approach. No obstruction is verified.",
    "metrics": {"detections": 0, "false_alerts": 0, "idle_minutes_avoided": 0.0},
    "approved": False, "cleared": False, "started_at": time.time(),
}
clients: set[WebSocket] = set()
task: asyncio.Task | None = None
history: deque[dict[str, Any]] = deque(maxlen=500)


class ScenarioRequest(BaseModel):
    seed: int = 42


class Telemetry(BaseModel):
    vehicle_id: str = "V17"
    seq: int
    lat: float
    lon: float
    speed_ms: float = Field(ge=0, le=80)
    heading: float = 0
    acc_m: float = 10
    net: str = "unknown"
    t_client: int | None = None


def event(name: str, detail: str) -> None:
    item = {"at": time.time(), "event": name, "detail": detail}
    state["timeline"].append(item)
    state["timeline"] = state["timeline"][-100:]
    with LOG.open("a", encoding="utf-8") as f:
        f.write(json.dumps(item) + "\n")


def compute(seed: int = 42) -> dict[str, Any]:
    rng = random.Random(seed + state["tick"])
    scenario, tick = state["scenario"], state["tick"]
    obstruction = scenario in {"obstruction", "reroute_trap"} and tick >= 5 and not state["cleared"]
    red = scenario == "red_light" and tick % 18 < 7
    drop = scenario == "dropoff" and 5 <= tick < 9
    authorised = scenario == "authorised_stop" and tick >= 5
    stale = scenario == "stale_data" and tick >= 5
    dwell = max(0, tick - 5) * 2 if obstruction else (8 if drop else 0)
    count = 6 if obstruction else (5 if red else (2 if drop else 1))
    queue = max(0, count + (1 if obstruction else 0) + rng.choice([-1, 0, 0, 1]))
    stopped = obstruction or authorised or red or drop
    speed = 0.0 if stopped else 8.6 + rng.random()
    freshness = 8.2 if stale else 0.55 + rng.random() * 0.4
    probability = 0.91 if obstruction else (0.12 if red or drop or authorised else 0.04)
    if state["cleared"]:
        verdict = "CLEARED"
    elif stale:
        verdict = "UNVERIFIED"
    elif authorised or (red and tick % 18 < 7) or (drop and dwell < 15):
        verdict = "NORMAL"
    elif obstruction and dwell >= 12 and tick >= 10:
        verdict = "INCIDENT"
    elif obstruction and dwell > 0:
        verdict = "WATCH"
    else:
        verdict = "NORMAL"
    # Synthetic geometry in local site coordinates; lat/lon are demonstrative only.
    vehicles = [{"id": "V17", "x": 48 if stopped else 25 + (tick * 5) % 58, "y": 51, "speed_kmh": round(speed * 3.6, 1), "zone": "critical" if obstruction else "approach"}]
    vehicles += [{"id": f"C{i+1}", "x": (vehicles[0]["x"] - (i + 1) * 7) % 100, "y": 51, "speed_kmh": 0 if stopped else round(12 + rng.random() * 18, 1), "zone": "approach"} for i in range(queue)]
    evidence = [
        {"key": "critical_zone", "label": "Vehicle in critical access zone", "value": "YES" if obstruction else "NO", "source": "site geofence", "age_ms": round(freshness * 1000)},
        {"key": "dwell_s", "label": "Continuous dwell", "value": round(dwell), "unit": "s", "source": "edge tracker / replay", "age_ms": round(freshness * 1000)},
        {"key": "queue_vehicles", "label": "Approach queue", "value": queue, "unit": "vehicles", "source": "traffic simulator", "age_ms": 300},
        {"key": "queue_not_discharging_cycles", "label": "Failed green discharges", "value": 2 if obstruction else 0, "unit": "cycles", "source": "signal + queue analytics", "age_ms": 400},
        {"key": "p_obstruction", "label": "Classifier obstruction probability", "value": probability, "source": "synthetic feature model", "age_ms": round(freshness * 1000)},
        {"key": "signal_context", "label": "Signal context", "value": "RED" if red else "GREEN", "source": "simulated signal", "age_ms": 250},
        {"key": "authorised_stop", "label": "Authorised stop", "value": "YES" if authorised else "NO", "source": "site allowlist", "age_ms": 200},
    ]
    projection = [{"seconds": s, "do_nothing": max(0, queue + (s // 15) * (2 if obstruction else -1)), "marshal": max(0, queue - s // 20), "route_c": max(0, queue - 2 - s // 25)} for s in range(0, 61, 10)]
    responses = [
        {"id": "do_nothing", "name": "Do nothing", "queue": projection[-1]["do_nothing"], "idle_min": round(queue * 0.8, 1), "status": "REJECTED" if obstruction else "FEASIBLE", "reason": "Emergency access remains blocked" if obstruction else "No incident action needed", "safe": not obstruction},
        {"id": "route_b", "name": "Route B", "queue": max(1, queue - 3), "idle_min": round(queue * 0.45, 1), "status": "REJECTED", "reason": "Pedestrian crossing load exceeds configured limit (+45%)", "safe": False},
        {"id": "route_c", "name": "Route C", "queue": projection[-1]["route_c"], "idle_min": round(queue * 0.52, 1), "status": "RECOMMENDED" if obstruction else "FEASIBLE", "reason": "All access and crossing constraints pass", "safe": True},
        {"id": "marshal", "name": "Dispatch ground marshal", "queue": projection[-1]["marshal"], "idle_min": round(queue * 0.6, 1), "status": "FEASIBLE", "reason": "On-site verification and clearance", "safe": True},
    ]
    if verdict == "UNVERIFIED":
        responses = [{**r, "status": "HELD", "reason": "Fresh, consistent evidence required before advisory"} for r in responses]
    state.update({"verdict": verdict, "vehicles": vehicles, "traffic": {"queue": queue, "approach_speed_kmh": round(speed * 3.6, 1), "signal": "RED" if red else "GREEN", "dwell_s": round(dwell), "scenario": scenario, "stopped": stopped, "blocked": obstruction}, "evidence": evidence, "projection": projection, "responses": responses, "link": {"type": "REPLAY" if not state.get("live_link") else state["live_link"].get("net", "unknown"), "rtt_ms": round(26 + rng.random() * 20, 1), "jitter_ms": round(2 + rng.random() * 8, 1), "freshness_s": round(freshness, 2), "status": "STALE" if stale else "LIVE" if state.get("live_link") else "REPLAY"}, "copilot": "Marshal confirmed access clear. Monitoring resumed traffic flow." if state["cleared"] else copilot_text(verdict, obstruction, queue, dwell, stale, red, authorised)})
    snap = snapshot()
    history.append(snap)
    return snap


def copilot_text(verdict: str, obstruction: bool, queue: int, dwell: int, stale: bool, red: bool, authorised: bool) -> str:
    if stale:
        return "UNVERIFIED: telemetry is stale. Hold response advisories and request fresh sensor data or human confirmation."
    if authorised:
        return "A stopped vehicle is listed as an authorised site vehicle. No obstruction incident is raised."
    if red:
        return "The temporary queue aligns with the red signal phase. Continue monitoring for queue discharge after green."
    if verdict == "INCIDENT":
        return f"V17 is in the critical access zone for {dwell}s; {queue} vehicles are queued and two green phases failed to clear the queue. Route C passes configured safety constraints. Operator approval is required."
    if verdict == "WATCH":
        return "Possible obstruction is being monitored. Dwell and queue evidence have not yet met the persistence threshold."
    return "Monitoring normal approach flow. No persistent critical-access obstruction is verified."


def snapshot() -> dict[str, Any]:
    return {k: v for k, v in state.items() if k not in {"running", "started_at", "live_link"}}


async def broadcast() -> None:
    dead = []
    data = json.dumps(snapshot())
    for ws in clients:
        try:
            await ws.send_text(data)
        except Exception:
            dead.append(ws)
    for ws in dead:
        clients.discard(ws)


async def loop(seed: int = 42, limit: int | None = None) -> None:
    state["running"] = True
    count = 0
    try:
        while state["running"] and (limit is None or count < limit):
            state["tick"] += 1
            compute(seed)
            await broadcast()
            count += 1
            await asyncio.sleep(1)
    finally:
        state["running"] = False


@app.get("/api/state")
async def get_state():
    if not history:
        compute()
    return snapshot()


@app.get("/api/scenarios")
async def get_scenarios():
    return sorted(SCENARIOS)


@app.post("/api/scenario/{name}/start")
async def start_scenario(name: str, req: ScenarioRequest = ScenarioRequest()):
    global task
    if name not in SCENARIOS:
        raise HTTPException(404, "Unknown scenario")
    if task and not task.done():
        state["running"] = False
        task.cancel()
        try:
            await task
        except asyncio.CancelledError:
            pass
    state.update({"scenario": name, "tick": 0, "incident_id": str(uuid.uuid4())[:8], "approved": False, "cleared": False, "timeline": [], "live_link": None})
    event("SCENARIO_STARTED", f"{name} (seed {req.seed})")
    compute(req.seed)
    task = asyncio.create_task(loop(req.seed))
    return snapshot()


@app.post("/api/scenario/autoplay")
async def autoplay():
    global task
    if task and not task.done():
        state["running"] = False
        task.cancel()
        try:
            await task
        except asyncio.CancelledError:
            pass
    state.update({"scenario": "normal", "tick": 0, "incident_id": str(uuid.uuid4())[:8], "approved": False, "cleared": False, "timeline": [], "live_link": None})
    event("AUTOPLAY", "Started deterministic demo sequence")
    async def sequence():
        for name in ["normal", "red_light", "obstruction", "reroute_trap", "stale_data"]:
            state.update({"scenario": name, "tick": 0, "approved": False, "cleared": False})
            event("SCENARIO", name)
            for _ in range(13):
                state["tick"] += 1
                compute(42)
                await broadcast()
                await asyncio.sleep(0.65)
        state.update({"scenario": "obstruction", "tick": 15})
        compute(42)
        await broadcast()
    task = asyncio.create_task(sequence())
    state["running"] = True
    return {"ok": True, "sequence": ["normal", "red_light", "obstruction", "reroute_trap", "stale_data"]}


@app.post("/api/incident/{incident_id}/approve")
async def approve(incident_id: str):
    if incident_id != state.get("incident_id"):
        raise HTTPException(404, "Incident no longer active")
    if state.get("verdict") != "INCIDENT":
        raise HTTPException(409, "Only a verified incident can be approved")
    state["approved"] = True
    event("APPROVED", "Operator approved Route C / marshal response")
    await broadcast()
    return snapshot()


@app.post("/api/incident/{incident_id}/cleared")
async def cleared(incident_id: str):
    if incident_id != state.get("incident_id"):
        raise HTTPException(404, "Incident no longer active")
    if state.get("cleared"):
        return snapshot()
    if state.get("verdict") != "INCIDENT":
        raise HTTPException(409, "Fresh verified evidence required before clearance")
    if not state.get("approved"):
        raise HTTPException(409, "Operator approval required before marshal clearance")
    state.update({"cleared": True, "verdict": "CLEARED"})
    compute()
    state["metrics"]["idle_minutes_avoided"] = round(state["traffic"].get("queue", 0) * 0.48, 1)
    event("CLEARED", "Marshal confirmed access lane clear; lane reopened")
    await broadcast()
    return snapshot()


@app.post("/api/link/degrade")
async def degrade():
    state.update({"scenario": "stale_data", "tick": 6})
    event("LINK_DEGRADED", "Replay freshness exceeded threshold")
    compute()
    await broadcast()
    return snapshot()


@app.post("/api/telemetry")
async def telemetry(payload: Telemetry):
    state["live_link"] = payload.model_dump()
    state["vehicles"] = [{"id": payload.vehicle_id, "x": 50, "y": 51, "speed_kmh": round(payload.speed_ms * 3.6, 1), "zone": "edge feed"}]
    state["link"] = {"type": payload.net, "rtt_ms": None, "jitter_ms": None, "freshness_s": 0, "status": "LIVE"}
    event("EDGE_TELEMETRY", f"{payload.vehicle_id} seq={payload.seq} reported network={payload.net}")
    await broadcast()
    return {"ok": True, "received_seq": payload.seq, "note": "Network type is device-reported; RTT requires ping measurement."}


@app.websocket("/ws/ui")
async def ui_socket(ws: WebSocket):
    await ws.accept()
    clients.add(ws)
    if not history:
        compute()
    await ws.send_text(json.dumps(snapshot()))
    try:
        while True:
            await ws.receive_text()
    except WebSocketDisconnect:
        clients.discard(ws)


@app.get("/api/metrics")
async def metrics():
    return {"evaluation_label": "Illustrative seeded synthetic prototype; not field validation", "scenario_count": len(SCENARIOS), "events_logged": sum(1 for _ in LOG.open(encoding="utf-8")) if LOG.exists() else 0, "latency_ms": 18, "false_alarm_rate": "Run the seeded scenarios; illustrative only", **state["metrics"]}


@app.get("/api/export/{incident_id}")
async def export(incident_id: str):
    return {"handoff": "SIMULATED", "incident_id": incident_id, "location": "Demo Junction — Critical Access Lane", "verdict": state["verdict"], "evidence": state["evidence"], "approved": state["approved"]}
