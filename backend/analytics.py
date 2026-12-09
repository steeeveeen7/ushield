"""Observation-only analytics. No scenario name or expected answer is accepted here."""
from __future__ import annotations

from pydantic import Field
from typing import Literal
from contracts import StrictModel
from speeding import observe_speeds, SPEED_LIMIT_KMH

FRESHNESS = {"camera_vehicle_tracks": 2.5, "radar": 2.5, "signal": 2.5, "crossing": 3.0, "field": 15.0, "device_telemetry": 10.0}
POLICY = {"version": "site-demo-v1", "stationary_ms": .5, "candidate_s": 3, "verify_s": 12,
          "vacancy_s": 5, "protected_zone": {"x_min": -.7, "x_max": 1.4, "z_min": .1, "z_max": 1.5},
          "permitted_stop_zone": {"x_min": -7, "x_max": -5, "z_min": 2, "z_max": 3},
          "crossing_limit": 4, "arrival_rate_per_s": .18,
          "note": "Prototype thresholds and geometry; not validated road-safety limits."}


class Track(StrictModel):
    id: str = Field(min_length=1, max_length=40)
    x: float = Field(ge=-10000, le=10000)
    z: float = Field(ge=-10000, le=10000)
    speed_ms: float = Field(ge=0, le=80)
    heading: float = Field(default=0, ge=0, le=360)
    kind: Literal['car', 'ambulance'] = 'car'


class CameraPayload(StrictModel):
    tracks: list[Track] = Field(max_length=100)
    coordinate_frame: str
    speed_monitoring: bool = False


class SignalPayload(StrictModel):
    phase: str = Field(pattern="^(RED|GREEN|AMBER)$")
    cycle_id: int = Field(ge=0)
    stopline_x: float


class CrossingPayload(StrictModel):
    route_b: int = Field(ge=0, le=100)
    route_c: int = Field(ge=0, le=100)


class RadarPayload(StrictModel):
    presence_in_access: bool
    speed_ms: float = Field(ge=0, le=80)
    queue_count: int = Field(ge=0, le=100)


PAYLOAD_SCHEMAS = {"camera_vehicle_tracks": CameraPayload, "signal": SignalPayload, "crossing": CrossingPayload, "radar": RadarPayload}


def in_zone(track, zone):
    return zone["x_min"] <= track["x"] <= zone["x_max"] and zone["z_min"] <= track["z"] <= zone["z_max"]


def observation_time(obs):
    return obs["replay_time_s"] if obs["clock_domain"] == "replay" else obs["observed_at"]


class Analytics:
    def __init__(self, restored=None):
        self.data = restored or {"sources": {}, "stationary": {}, "history": [], "radar_since": None,
                                 "green": None, "failed_cycles": 0, "last_phase": None}

    def observe(self, obs):
        source, kind, payload = obs["source_id"], obs["source_type"], obs["payload"]
        self.data["sources"][source] = obs
        t = observation_time(obs)
        if kind == "camera_vehicle_tracks":
            if payload.get("speed_monitoring", False):
                observe_speeds(self.data, obs)
            seen = set()
            for track in payload["tracks"]:
                track_id = track["id"]
                seen.add(track_id)
                previous = self.data["stationary"].get(track_id)
                parked = track["speed_ms"] < POLICY["stationary_ms"]
                contiguous = previous and previous["parked"] and 0 <= t - previous["last"] <= 2.5 and abs(track["x"] - previous["x"]) < .25 and abs(track["z"] - previous["z"]) < .25
                start = previous["start"] if parked and contiguous else t
                self.data["stationary"][track_id] = {"start": start, "last": t, "x": track["x"], "z": track["z"], "parked": parked}
            self.data["stationary"] = {k: v for k, v in self.data["stationary"].items() if k in seen}
            self.data["history"].append({"time": t, "observation_id": obs["observation_id"], "tracks": payload["tracks"]})
            self.data["history"] = self.data["history"][-60:]
        elif kind == "radar":
            prev = self.data.get("radar_last_time")
            if payload["presence_in_access"] and payload["speed_ms"] < .5:
                if self.data["radar_since"] is None or prev is None or not 0 <= t - prev <= 2.5:
                    self.data["radar_since"] = t
            else:
                self.data["radar_since"] = None
            self.data["radar_last_time"] = t

    def current(self, now):
        sources = self.data["sources"]

        def latest(kind):
            return max((s for s in sources.values() if s["source_type"] == kind), key=lambda s: s["observed_at"], default=None)

        def usable(obs):
            return obs is not None and obs["quality"] == "usable" and -.5 <= now - obs["observed_at"] <= FRESHNESS[obs["source_type"]]

        camera, radar, signal, crossing, field = [latest(k) for k in ("camera_vehicle_tracks", "radar", "signal", "crossing", "field")]
        camera_ok, radar_ok, field_ok = usable(camera), usable(radar), usable(field)
        tracks = camera["payload"]["tracks"] if camera else []
        access_tracks = [v for v in tracks if in_zone(v, POLICY["protected_zone"]) and v["speed_ms"] < .5]
        camera_occupied = any(in_zone(v, POLICY['protected_zone']) for v in tracks)
        radar_occupied = radar["payload"]["presence_in_access"] if radar_ok else None
        reported = field["payload"]["occupied"] if field_ok else None
        # A field report is a point-in-time observation. A newer primary camera
        # frame can show recovery; that is not a simultaneous contradiction.
        field_superseded = bool(field_ok and camera_ok and camera['observed_at'] - field['observed_at'] > 2.5)
        if field_superseded:
            reported = None
        occupied = camera_occupied if camera_ok else reported if reported is not None else bool(radar_occupied)
        conflict = (camera_ok and radar_ok and camera_occupied != radar_occupied) or (reported is not None and radar_ok and reported != radar_occupied) or (reported is not None and camera_ok and reported != camera_occupied)
        primary_ok = camera_ok or reported is not None
        quality = "conflicting" if conflict else "sufficient" if primary_ok else "stale" if camera else "missing"
        # Select the longest stationary track in the zone, regardless of ID.
        # Keep the incident identity attached to the evidence that earned dwell.
        access_tracks.sort(key=lambda v: self.data['stationary'].get(v['id'], {}).get('last', 0) - self.data['stationary'].get(v['id'], {}).get('start', 0), reverse=True)
        dwell = max((self.data["stationary"].get(v["id"], {}).get("last", 0) - self.data["stationary"].get(v["id"], {}).get("start", 0) for v in access_tracks), default=0)
        # Radar adds temporal persistence during camera loss, but does not resolve a missing primary observation.
        if radar_ok and radar_occupied and self.data["radar_since"] is not None:
            dwell = max(dwell, observation_time(radar) - self.data["radar_since"])
        queue = sum(v["speed_ms"] < .5 and -22 <= v["x"] < POLICY["protected_zone"]["x_min"] and abs(v["z"] - .8) < .25 and v.get("kind", "car") == "car" for v in tracks)
        if not camera_ok and radar_ok:
            queue = radar["payload"]["queue_count"]
        phase = signal["payload"]["phase"] if usable(signal) else "UNKNOWN"
        if signal and usable(signal):
            last_phase = self.data["last_phase"]
            if phase == "GREEN" and last_phase != "GREEN":
                self.data["green"] = {"start": observation_time(signal), "queue": queue, "valid": camera_ok and last_phase is not None}
            elif phase == "GREEN" and self.data["green"] and not camera_ok:
                self.data["green"]["valid"] = False
            elif phase != "GREEN" and last_phase == "GREEN":
                green = self.data["green"]
                if green and green["valid"] and observation_time(signal) - green["start"] >= 5:
                    baseline = self.data.setdefault('baseline', {'speed_sum': 0.0, 'samples': 0, 'completed_greens': 0, 'cleared_greens': 0})
                    baseline['completed_greens'] += 1
                    if queue == 0:
                        baseline['cleared_greens'] += 1
                    failed = green["queue"] > 0 and queue >= green["queue"]
                    self.data["failed_cycles"] = self.data["failed_cycles"] + 1 if failed else 0
                self.data["green"] = None
            self.data["last_phase"] = phase
        else:
            if self.data["green"]:
                self.data["green"]["valid"] = False
        # Same-direction approach, excluding cross traffic and vehicles beyond access.
        approach = [v for v in tracks if -22 <= v['x'] <= 1.4 and abs(v['z'] - .8) < .25 and v.get('kind', 'car') == 'car']
        approach_speed = round(sum(v['speed_ms'] for v in approach) / len(approach) * 3.6, 1) if camera_ok and approach else None
        baseline = self.data.setdefault('baseline', {'speed_sum': 0.0, 'samples': 0, 'completed_greens': 0, 'cleared_greens': 0})
        # Sample once per fresh observation; missing data never becomes zero speed.
        if camera_ok and camera['observation_id'] != baseline.get('last_camera'):
            baseline['last_camera'] = camera['observation_id']
            if not camera_occupied and not conflict and phase == 'GREEN' and queue == 0 and approach_speed is not None:
                baseline['speed_sum'] += approach_speed
                baseline['samples'] += 1
        source_status = [{"id": s["source_id"], "kind": s["source_type"], "age_s": round(max(0, now - s["observed_at"]), 2),
                          "status": "historical" if s is field and field_superseded else "fresh" if usable(s) else "stale", "simulated": s["simulated"], "observation_id": s["observation_id"],
                          "observed_at": s["observed_at"], "derived_from": s.get("derived_from", [])} for s in sources.values()]
        hero = access_tracks[0] if access_tracks else None
        permissions = any(v["speed_ms"] < .5 and in_zone(v, POLICY["permitted_stop_zone"]) for v in tracks)
        return {"speed_alerts": [{**alert, "fresh": camera_ok and now - alert.get("last_observed_at", alert["observed_at"]) <= FRESHNESS["camera_vehicle_tracks"]} for alert in self.data.get("speeding", {}).get("alerts", [])],
                "speed_limit_kmh": SPEED_LIMIT_KMH, "occupied": occupied, "dwell_s": round(max(0, dwell), 1), "queue": int(queue), "signal": phase,
                "blocking_vehicle_id": access_tracks[0]["id"] if camera_ok and access_tracks else None,
                "evidence_quality": quality, "primary_fresh": primary_ok, "conflict": conflict,
                "failed_green_cycles": self.data["failed_cycles"], "tracks": tracks,
                "approach_speed_kmh": approach_speed, "approach_vehicle_count": len(approach) if camera_ok else 0,
                "baseline": {"speed_kmh": round(baseline['speed_sum'] / baseline['samples'], 1) if baseline['samples'] else None,
                             "samples": baseline['samples'], "completed_greens": baseline['completed_greens'], "cleared_greens": baseline['cleared_greens'],
                             "scope": "Same-direction cars in approach zone; clear-access green observations only"},
                "speed_kmh": round(hero["speed_ms"] * 3.6, 1) if hero and camera_ok else None,
                "permitted_stop": permissions, "crossings": crossing["payload"] if usable(crossing) else None,
                "source_status": source_status, "camera_age_s": round(max(0, now - camera["observed_at"]), 2) if camera else None,
                "evidence_refs": [s["observation_id"] for s in (camera, radar, signal, crossing, field) if usable(s) and not (s is field and field_superseded)]}
