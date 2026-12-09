"""Only this source generator and the evaluator know scenario labels.

Outputs are raw positions/counts/phases. No dwell, verdict or failed-cycle count
is passed to analytics. World coordinates are the same ones used by the scene.
"""
from __future__ import annotations

import random
import uuid
from analytics import in_zone, POLICY
from response_demo import frame, initial

SCENARIOS = ("normal", "red_light", "dropoff", "obstruction", "authorised_stop", "stale_data", "reroute_trap", "no_queue", "hospital_response")
MAX_QUEUED_CARS = 7


def wrap(x: float) -> float:
    return (x + 22) % 44 - 22


class Replay:
    def __init__(self, scenario="normal", seed=42):
        self.scenario, self.seed, self.t = scenario, seed, 0.0
        self.run_id = uuid.uuid4().hex[:12]
        self.queue = 0.0
        self.last_camera: dict | None = None
        self.hospital_state = initial()
        self.overrides = {"crossing_b": 7, "crossing_c": 0, "route_b_closed": False, "route_c_closed": False,
                          "camera_stale": False, "sensor_conflict": False, "obstacle_removed": False, "paused": False}

    def export(self):
        return self.__dict__.copy()

    @classmethod
    def restore(cls, payload):
        replay = cls()
        replay.__dict__.update(payload)
        return replay

    def next(self, wall: float, dt=1.0, response=None) -> list[dict]:
        self.t += dt
        t, scenario, o = self.t, self.scenario, self.overrides
        rng = random.Random(self.seed)
        event = scenario in {"obstruction", "stale_data", "reroute_trap", "no_queue"} and t >= 5 and not o["obstacle_removed"]
        phase = "RED" if t % 18 < 7 else "GREEN"
        red_wait = scenario == "red_light" and phase == "RED"
        drop = scenario == "dropoff" and 5 <= t < 11
        authorised = scenario == "authorised_stop" and t >= 5
        if event:
            x, z, speed = .3, .8, 0.0
        elif red_wait:
            x, z, speed = -2.2, .8, 0.0
        elif drop or authorised:
            x, z, speed = -6.0, 2.6, 0.0
        else:
            x, z, speed = wrap(-10 + t * (1.35 + rng.random() * .1)), .8, 8.6
        demand = .18 if scenario != "no_queue" else 0.0
        self.queue = max(0.0, min(float(MAX_QUEUED_CARS), self.queue + dt * (demand if event or red_wait else -1.0)))
        queued = int(self.queue)
        tracks = [{"id": "V17", "x": round(x, 3), "z": z, "speed_ms": speed, "heading": 0}]
        # Followers share the lead position, so no vehicle can pass through it.
        tracks += [{"id": f"Q{i}", "x": round(wrap(x - (i + 1) * 1.4), 3), "z": .8,
                    "speed_ms": 0.0 if event or red_wait else 5.0, "heading": 0} for i in range(queued)]
        tracks += [{"id": f"O{i}", "x": round(wrap(19 - t * 1.5 + i * 6), 3), "z": -.8,
                    "speed_ms": 10.0, "heading": 180} for i in range(5)]
        if scenario == 'normal':
            # A slow demonstration site with physically consistent position/speed.
            # One car accelerates once, ten seconds after this run starts.
            tracks[0]['speed_ms'] = 1.35 + random.Random(self.seed).random() * .1
            for car in tracks[1:]:
                car['speed_ms'] = 1.5
            sprint = max(0.0, min(2.0, t - 10))
            car = next(v for v in tracks if v['id'] == 'O0')
            car.update(x=round(wrap(19 - t * 1.5 - sprint * 2.3), 3),
                       speed_ms=3.8 if 10 <= t < 12 else 1.5)
        if scenario == 'hospital_response':
            tracks, _ = frame(self, dt, response or {})
            speed = tracks[0]['speed_ms']
            queued = sum(v['speed_ms'] < .5 and -22 <= v['x'] < POLICY['protected_zone']['x_min'] and abs(v['z'] - .8) < .25 and v.get('kind', 'car') == 'car' for v in tracks)
        access = [v for v in tracks if in_zone(v, POLICY['protected_zone'])]
        present = bool(access)
        radar_speed = access[0]['speed_ms'] if access else speed
        records = []

        def add(source, kind, payload):
            records.append({"observation_id": f"{self.run_id}:{source}:{int(t*1000)}", "run_id": self.run_id,
                            "source_id": source, "source_type": kind, "sequence": int(t * 1000),
                            "observed_at": wall, "received_at": wall, "replay_time_s": t,
                            "clock_domain": "replay", "simulated": True, "quality": "usable",
                            "derived_from": [], "payload": payload})

        freeze = o["camera_stale"] or (scenario == "stale_data" and t >= 9)
        if not freeze:
            add("CAM_ACCESS_01", "camera_vehicle_tracks", {"tracks": tracks, "coordinate_frame": "site-demo-v1", "speed_monitoring": scenario == "normal"})
            self.last_camera = records[-1]
        add("SIGNAL_01", "signal", {"phase": phase, "cycle_id": int(t // 18), "stopline_x": -1.5})
        add("CROSSING_01", "crossing", {"route_b": o["crossing_b"], "route_c": o["crossing_c"]})
        add("RADAR_APPROACH_01", "radar", {"presence_in_access": not present if o["sensor_conflict"] else present,
                                          "speed_ms": radar_speed, "queue_count": queued})
        return records

    def truth(self):
        """Evaluation only. Never include in detector or model inputs."""
        return self.scenario in {"obstruction", "stale_data", "reroute_trap", "no_queue"} and self.t >= 5 and not self.overrides["obstacle_removed"]
