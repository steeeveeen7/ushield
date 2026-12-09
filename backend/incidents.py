from __future__ import annotations

import copy
import json
import time
import uuid

from analytics import Analytics, PAYLOAD_SCHEMAS, POLICY
from contracts import Observation
from replay import Replay
from responses import assess
from response_demo import frame as response_frame
from sera import presentation, NAME, FULL_NAME
from priority import update_priority


class Conflict(ValueError):
    pass


def uid(prefix):
    return f"{prefix}-{uuid.uuid4().hex[:10]}"


class Engine:
    def __init__(self, store, clock=time.time):
        self.store, self.clock = store, clock
        saved = store.load()
        self.state = saved["state"] if saved else {}
        self.replay = Replay.restore(saved["replay"]) if saved else Replay()
        self.analytics = Analytics(saved["analytics"] if saved else None)
        self._signature = saved.get("signature") if saved else None
        self._vacant_since = saved.get("vacant_since") if saved else None
        if not saved:
            self.start("normal")
        elif self.state["agent"]["status"] == "running":
            self.state["agent"].update(status="interrupted", error="Previous inference was interrupted. Operator may resume within the remaining budget.")
            self.persist()
        if saved:
            p = self.state.get("proposal")
            if p:
                self.state["plans"] = [p if item["version"] == p["version"] else item for item in self.state["plans"]]

    def start(self, scenario, seed=42):
        self.replay = Replay(scenario, seed)
        self.analytics = Analytics()
        self._signature, self._vacant_since = None, None
        self.state = {"schema_version": 2, "event_seq": 0, "run_id": self.replay.run_id, "scenario": scenario, "tick": 0,
                      "running": True, "incident_id": None, "verdict": "NORMAL", "vehicles": [], "traffic": {}, "evidence": [],
                      "hazard": {"status": "monitoring"}, "evidence_quality": {"status": "missing", "gaps": []},
                      "response": {"status": "none"}, "evidence_revision": 0, "plans": [], "proposal": None,
                      "tasks": [], "requests": [], "activity": [], "timeline": [], "source_status": [], "projection": [], "responses": [],
                      "approved": False, "cleared": False, "copilot": "Monitoring observed traffic. Replay inputs are explicitly simulated.",
                      "link": {"type": "REPLAY", "status": "REPLAY", "rtt_ms": None, "jitter_ms": None, "freshness_s": None},
                      "context": {"met": {"status": "not_fetched"}, "jps": {"status": "not_fetched"}}, "device_telemetry": None,
                      "agent": {"status": "unconfigured", "provider": "Tencent-compatible API", "error": None, "calls": 0,
                                "max_calls": 5, "input_tokens": 0, "output_tokens": 0, "usage_complete": True,
                                "estimated_reserved_tokens": 0, "last_decision_key": None, "messages": [], "cost": None},
                      "usage": [], "evidence_transfers": [], "metrics": {"processing_ms": 0, "received_observations": 0, "payload_bytes": 0,
                                               "idle_minutes_avoided": None, "evaluation": None}}
        self.event("RUN_STARTED", "Observation replay started; expected labels remain private to the source/evaluator.")
        self.ingest(self.replay.next(self.clock(), dt=0))
        self.persist()

    def event(self, name, detail):
        item = {"at": self.clock(), "event": name, "detail": detail}
        seq = self.store.event(self.state["run_id"], item)
        item["sequence"] = seq
        self.state["event_seq"] = seq
        self.state["timeline"] = (self.state["timeline"] + [item])[-100:]

    def activity(self, tool, status, result, origin="policy", evidence_refs=None):
        item = {"id": uid("call"), "at": self.clock(), "tool": tool, "status": status, "origin": origin,
                "result": copy.deepcopy(result), "evidence_refs": list(evidence_refs or []), "revision": self.state["evidence_revision"]}
        self.state["activity"] = (self.state["activity"] + [item])[-80:]
        return item

    def persist(self):
        self.store.save({"state": self.state, "replay": self.replay.export(), "analytics": self.analytics.data,
                         "signature": self._signature, "vacant_since": self._vacant_since})

    def snapshot(self):
        state = copy.deepcopy(self.state)
        state["conditions"] = self.replay.overrides.copy()
        state["replay"] = {"time_s": self.replay.t, "speed": 1, "paused": self.replay.overrides["paused"], "label": "SIMULATED OBSERVATIONS"}
        state["agent"].pop("messages", None)
        state["agent"].pop("last_decision_key", None)
        state["agent"].update(name=NAME, full_name=FULL_NAME)
        state["sera"] = presentation(state)
        state["policy"] = POLICY
        return state

    def ingest(self, observations):
        now, accepted = self.clock(), 0
        validated = []
        for raw in observations:
            obs = Observation.model_validate(raw).model_dump()
            if obs["run_id"] != self.state["run_id"]:
                raise Conflict("Observation belongs to a previous run")
            if obs["observed_at"] > now + 2:
                raise ValueError("Observation capture time is in the future")
            if obs["source_type"] in PAYLOAD_SCHEMAS:
                obs["payload"] = PAYLOAD_SCHEMAS[obs["source_type"]].model_validate(obs["payload"]).model_dump()
                if obs["source_type"] == "camera_vehicle_tracks":
                    if obs["payload"]["coordinate_frame"] != "site-demo-v1":
                        raise ValueError("Unknown coordinate frame")
                    ids = [t["id"] for t in obs["payload"]["tracks"]]
                    if len(ids) != len(set(ids)):
                        raise ValueError("Duplicate track identity in one frame")
            obs["received_at"] = now
            validated.append(obs)
        for obs in validated:
            last = self.analytics.data["sources"].get(obs["source_id"])
            if last and (obs["sequence"] <= last["sequence"] or obs["observed_at"] < last["observed_at"]):
                continue
            if not self.store.observation(obs):
                continue
            self.analytics.observe(obs)
            self.state["metrics"]["payload_bytes"] += len(json.dumps(obs).encode("utf-8"))
            accepted += 1
        self.state["metrics"]["received_observations"] += accepted
        self.refresh()
        self.persist()
        return accepted

    def step(self, dt=1):
        if self.state["running"] and not self.replay.overrides["paused"]:
            self.ingest(self.replay.next(self.clock(), dt, self.response_controls()))
            self.state["tick"] = round(self.replay.t, 1)
        else:
            self.refresh()
        self.persist()

    def verification(self, analysis=None):
        a = analysis or self.analytics.current(self.clock())
        fresh = {source['kind'] for source in a['source_status'] if source['status'] == 'fresh'}
        consistent = a['evidence_quality'] == 'sufficient' and not a['conflict']
        sensor_ready = consistent and {'camera_vehicle_tracks', 'radar'}.issubset(fresh)
        field_ready = consistent and 'field' in fresh
        ready = bool(sensor_ready or field_ready)
        required = not ready and self.state['hazard']['status'] not in {'monitoring', 'cleared'}
        return {'ready': ready, 'required': required,
                'basis': 'sensor_evidence' if sensor_ready else 'field_report' if field_ready else 'insufficient',
                'reason': 'Fresh camera and radar observations agree.' if sensor_ready else
                          'A fresh attributed field report supports consistent evidence.' if field_ready else
                          'Fresh consistent camera/radar evidence or a current field report is required.',
                'evidence_refs': a['evidence_refs']}

    def response_controls(self, analysis=None):
        if self.replay.scenario != 'hospital_response':
            return {}
        a = analysis or self.analytics.current(self.clock())
        proposal = self.state.get('proposal')
        task = next((t for t in reversed(self.state['tasks']) if t['incident_id'] == self.state['incident_id'] and t['status'] != 'superseded'), None)
        options = assess(a, self.replay.overrides)['options']
        action = task['action_id'] if task else None
        verified = self.verification(a)['ready']
        valid = bool(task and proposal and proposal['status'] == 'approved' and self.state['approved']
                     and task['plan_version'] == proposal['version'] and a['evidence_quality'] == 'sufficient'
                     and verified and any(r['id'] == action and r['safe'] for r in options))
        return {'verification_ready': verified, 'incident': self.state['incident_id'], 'task_id': task['id'] if task else None,
                'valid': valid, 'route': action, 'cleared': self.state['cleared'],
                'acknowledged': bool(task and task['status'] in {'acknowledged', 'on_site', 'closed'}),
                'on_site': bool(task and task['status'] in {'on_site', 'closed'}),
                'allowed_routes': [r['id'] for r in options if r['safe']]}

    def invalidate(self, reason):
        proposal = self.state.get("proposal")
        if proposal and proposal["status"] in {"current", "approved"}:
            proposal["status"] = "superseded"
            self.state["approved"] = False
            for task in self.state["tasks"]:
                if task["status"] not in {"closed", "superseded"}:
                    task["history"].append({"at": self.clock(), "event": "held", "detail": reason})
                    task["status"] = "superseded"
            self.state["response"]["status"] = "held"
            self.event("PLAN_SUPERSEDED", reason)

    def refresh(self):
        started, now = time.perf_counter(), self.clock()
        a = self.analytics.current(now)
        previous_alerts = {alert['id'] for alert in self.state.get('speed_alerts', [])}
        self.state['speed_alerts'] = a['speed_alerts']
        self.state['speed_limit_kmh'] = a['speed_limit_kmh']
        for alert in a['speed_alerts']:
            if alert['id'] not in previous_alerts:
                self.event('SPEEDING_DETECTED', f"{alert['vehicle_id']}: {alert['speed_kmh']} km/h exceeds the configured {alert['limit_kmh']} km/h site limit. Simulated telemetry; system rules alert.")
        old_hazard = self.state["hazard"]["status"]
        hazard = old_hazard
        if self.state["cleared"] and a["occupied"] and a["dwell_s"] >= POLICY["candidate_s"]:
            self.state.update(cleared=False, approved=False, incident_id=uid("INC"), proposal=None, requests=[], response={"status": "none"})
            self.state["agent"].update(calls=0, status="idle", last_decision_key=None, error=None,
                                       input_tokens=0, output_tokens=0, estimated_reserved_tokens=0, usage_complete=True)
            old_hazard, hazard = "monitoring", "candidate"
            self.event("INCIDENT_REOPENED", "New occupancy after closure requires a new investigation.")
            if self.replay.scenario == 'hospital_response':
                self.replay.hospital_state['security'].update(verified=False, status='requested')
        if self.state["cleared"]:
            hazard = "cleared"
        elif (a["occupied"] or a["conflict"]) and a["dwell_s"] >= POLICY["candidate_s"]:
            hazard = "confirmed" if a["dwell_s"] >= POLICY["verify_s"] and a["evidence_quality"] == "sufficient" else "candidate" if old_hazard not in {"confirmed", "clearance_pending"} else old_hazard
        elif old_hazard in {"confirmed", "clearance_pending"}:
            hazard = "clearance_pending" if not a["occupied"] and a["evidence_quality"] == "sufficient" else old_hazard
        elif a["evidence_quality"] == "sufficient" and not a["occupied"]:
            hazard = "monitoring"
        if hazard in {"candidate", "confirmed"} and not self.state["incident_id"]:
            self.state["incident_id"] = uid("INC")
        if not a["occupied"] and a["evidence_quality"] == "sufficient":
            if self._vacant_since is None:
                self._vacant_since = now
        else:
            self._vacant_since = None
        gaps = []
        if a["evidence_quality"] != "sufficient":
            gaps.append("Access occupancy needs a fresh, consistent camera or attributed field observation")
        if a["crossings"] is None:
            gaps.append("Crossing counts are stale or unavailable for diversion planning")
        vehicle_id = a["blocking_vehicle_id"] or (self.state["hazard"].get("vehicle_id") if hazard != "monitoring" else None)
        self.state.update(hazard={"status": hazard, "zone_id": "access-01", "vehicle_id": vehicle_id},
                          evidence_quality={"status": a["evidence_quality"], "gaps": gaps})
        self.state["traffic"] = {"queue": a["queue"], "dwell_s": a["dwell_s"], "signal": a["signal"],
                                 "approach_speed_kmh": a["approach_speed_kmh"], "tracked_vehicle_speed_kmh": a["speed_kmh"], "baseline": a["baseline"], "approach_vehicle_count": a["approach_vehicle_count"], "stopped": a["speed_kmh"] == 0,
                                 "blocked": a["occupied"], "vacant_s": round(now - self._vacant_since, 1) if self._vacant_since is not None else 0,
                                 "crossings": a["crossings"], "failed_green_cycles": a["failed_green_cycles"]}
        self.state["vehicles"] = [{**v, "speed_kmh": round(v["speed_ms"] * 3.6, 1), "simulated": True} for v in a["tracks"]]
        self.state["source_status"] = a["source_status"]
        self.state["verification"] = self.verification(a)
        self.state["link"].update(type="REPLAY + FIELD" if any(not x["simulated"] for x in a["source_status"]) else "REPLAY",
                                    status="STALE" if a["evidence_quality"] in {"stale", "missing", "conflicting"} else "REPLAY",
                                    freshness_s=a["camera_age_s"])
        signature = [hazard, a["evidence_quality"], a["crossings"], self.replay.overrides["route_b_closed"], self.replay.overrides["route_c_closed"], self.state["verification"]["ready"]]
        if signature != self._signature:
            constraints_changed = self._signature is not None and signature[1:] != self._signature[1:]
            self.state["evidence_revision"] += 1
            self._signature = copy.deepcopy(signature)
            # Fresh vacancy is expected during execution; do not cancel the task needed to report clearance.
            if (hazard != "clearance_pending" or constraints_changed) and not self.state["cleared"]:
                self.invalidate("Material observation or route constraints changed; review a current proposal.")
        if hazard == 'confirmed' and old_hazard != 'confirmed' and self.state['metrics'].get('confirmed_incident_id') != self.state['incident_id']:
            self.state['metrics'].update(confirmed_incident_id=self.state['incident_id'], detection_delay_s=a['dwell_s'])
        if hazard != old_hazard:
            self.event("HAZARD_CHANGED", f"{old_hazard} → {hazard}")
        verdict = "CLEARED" if hazard == "cleared" else "UNVERIFIED" if a["evidence_quality"] != "sufficient" and hazard != "monitoring" else "INCIDENT" if hazard == "confirmed" else "RESOLVING" if hazard == "clearance_pending" else "WATCH" if hazard == "candidate" else "NORMAL"
        self.state["verdict"] = verdict
        assessment = assess({**a, "evidence_quality": a["evidence_quality"]}, self.replay.overrides)
        self.state["assessment"] = assessment
        self.state["responses"] = assessment["options"]
        self.state["projection"] = assessment["baseline"]["points"]
        if hazard == "confirmed" and a["evidence_quality"] == "sufficient":
            proposal = self.state.get("proposal")
            if not proposal or proposal["status"] in {"superseded", "expired"}:
                # Calculated preview is explicitly distinct from an AI proposal.
                self.propose(assessment["recommended"], origin="policy-preview")
        if hazard == "clearance_pending" and a["evidence_quality"] == "sufficient" and not any(t["status"] in {"assigned", "acknowledged", "on_site"} for t in self.state["tasks"]):
            p = self.state.get("proposal")
            if not p or p["status"] != "current" or p["action_id"] != "marshal" or p["evidence_revision"] != self.state["evidence_revision"]:
                self.propose("marshal", origin="policy-preview", rationale="Access is now observed vacant. Approve a fresh on-site inspection task to corroborate closure; no diversion is authorized by this plan.")
        if self.state.get("proposal") and self.state["proposal"]["status"] == "current" and self.state["proposal"]["expires_at"] < now:
            self.state["proposal"]["status"] = "expired"
            self.state["response"]["status"] = "held"
        evidence = [("critical_zone", "Critical access occupied", ("YES" if a["occupied"] else "NO") if a["evidence_quality"] == "sufficient" else "UNKNOWN", "zone geometry", ""),
                    ("dwell_s", "Continuous stationary dwell", a["dwell_s"], "track / radar history", "s"),
                    ("queue_vehicles", "Upstream queue", a["queue"], "observed tracks / radar", "vehicles"),
                    ("queue_not_discharging_cycles", "Observed failed greens", a["failed_green_cycles"], "complete phase history", "cycles"),
                    ("signal_context", "Signal phase", a["signal"], "signal controller", ""),
                    ("authorised_stop", "Permitted stop zone", "YES" if a["permitted_stop"] else "NO", "site policy v1", ""),
                    ("evidence_quality", "Evidence quality", a["evidence_quality"].upper(), "source freshness / consistency", "")]
        kinds = {"critical_zone": {"camera_vehicle_tracks", "field", "radar"}, "dwell_s": {"camera_vehicle_tracks", "radar"},
                 "queue_vehicles": {"camera_vehicle_tracks", "radar"}, "queue_not_discharging_cycles": {"signal", "camera_vehicle_tracks"},
                 "signal_context": {"signal"}, "authorised_stop": {"camera_vehicle_tracks"}, "evidence_quality": set()}
        self.state["evidence"] = []
        for k, label, value, source, unit in evidence:
            contributing = [s for s in a["source_status"] if s["kind"] in kinds[k] and s["status"] == "fresh"]
            self.state["evidence"].append({"key": k, "label": label, "value": value, "source": source, "unit": unit,
                "age_ms": round(max(s["age_s"] for s in contributing) * 1000) if contributing else None,
                "refs": [s["observation_id"] for s in contributing]})
        self.state["copilot"] = ("Access restored following corroborated marshal clearance." if hazard == "cleared" else
                                 "Required observations conflict or have aged. Request fresh field evidence before acting." if verdict == "UNVERIFIED" else
                                 "Zone is now vacant. Awaiting corroborated marshal clearance." if hazard == "clearance_pending" else
                                 "Persistent protected-zone occupancy verified. Review the current calculated proposal and its assumptions." if hazard == "confirmed" else
                                 "A persistent stop is being investigated; confirmation criteria are not yet met." if hazard == "candidate" else
                                 "Monitoring normal approach movement and permitted stops. No protected-access incident verified.")
        verification = self.state['verification']
        if hazard in {'candidate', 'confirmed'} and verification['required']:
            self.ensure_request('Confirm whether access lane 01 is occupied; automatic evidence is missing, stale or conflicting.', origin='policy')
        elif verification['ready']:
            for request in self.state['requests']:
                if request['status'] == 'pending' and request['origin'] in {'policy', 'site response policy'}:
                    request.update(status='superseded', resolved_at=now)
                    self.event('FIELD_CHECK_NOT_REQUIRED', 'Fresh consistent observations resolved the policy evidence gap.')
        if self.replay.scenario == 'hospital_response':
            _, self.state['scene'] = response_frame(self.replay, 0, self.response_controls(a))
        else:
            self.state.pop('scene', None)
        ambulance_seen = any(v.get('kind') == 'ambulance' for v in a['tracks'])
        self.state['urgency'] = {'level': 'urgent' if hazard == 'confirmed' and ambulance_seen else 'high' if hazard == 'confirmed' else 'watch' if hazard == 'candidate' else 'normal',
                                 'reason': 'Protected access obstructed with an ambulance observed on approach' if hazard == 'confirmed' and ambulance_seen else 'Protected access requires a verified site response' if hazard == 'confirmed' else 'Monitoring observed conditions'}
        for request in self.state["requests"]:
            if request["status"] == "pending" and now - request["created_at"] > 90:
                request["status"] = "expired"
                self.event("EVIDENCE_REQUEST_EXPIRED", "Field evidence not received within 90 seconds; review remains held.")
        for task in self.state["tasks"]:
            if task["status"] == "assigned" and not task.get("ack_timeout_reported") and now - task["created_at"] > 30:
                task["ack_timeout_reported"] = True
                self.event("ACKNOWLEDGEMENT_OVERDUE", f"Task {task['id']} has not been acknowledged; operator attention required.")
        before_priority = copy.deepcopy(self.state.get('network_priority', {}).get('session'))
        update_priority(self.state, now, self.replay.overrides.get('qod_mode', 'available'))
        priority = self.state.get('network_priority', {}).get('session')
        if priority and (not before_priority or priority['status'] != before_priority['status']):
            self.event('MOCK_QOD_' + priority['status'].upper(), f"Simulated priority session {priority['id']}: {priority['status']}. No mobile-network provisioning.")
        self.state["metrics"]["processing_ms"] = round((time.perf_counter() - started) * 1000, 3)

    def propose(self, action_id, origin="agent", rationale=""):
        if not action_id:
            return {"held": True, "reason": "No feasible response; field review required"}
        option = next((r for r in self.state.get("responses", []) if r["id"] == action_id and r["safe"]), None)
        valid_hazard = self.state["hazard"]["status"] == "confirmed" or (self.state["hazard"]["status"] == "clearance_pending" and action_id == "marshal")
        if not option or not valid_hazard or self.state["evidence_quality"]["status"] != "sufficient":
            raise Conflict("A fresh confirmed incident and feasible option are required")
        if origin == "agent" and not self.verification()["ready"]:
            raise Conflict("SERA needs sufficient current corroboration before recommending a response")
        self.invalidate("A revised proposal replaced the previous draft.")
        version = max((p["version"] for p in self.state["plans"]), default=0) + 1
        proposal = {"version": version, "incident_id": self.state["incident_id"], "run_id": self.state["run_id"],
                    "evidence_revision": self.state["evidence_revision"], "policy_version": POLICY["version"],
                    "action_id": action_id, "action_name": option["name"], "status": "current", "origin": origin,
                    "created_at": self.clock(), "expires_at": self.clock() + 60, "rationale": rationale[:600],
                    "checks": option["checks"], "evidence_refs": self.analytics.current(self.clock())["evidence_refs"],
                    "forecast": {k: option[k] for k in ("queue", "idle_min", "extra_distance_km", "residual_queue")}}
        self.state["proposal"] = proposal
        self.state["plans"].append(proposal)
        self.state["response"]["status"] = "awaiting_approval"
        self.event("PROPOSAL_CREATED", f"Plan v{version}: {option['name']} ({origin})")
        return proposal

    def ensure_request(self, question, origin="agent"):
        pending = next((r for r in self.state["requests"] if r["status"] == "pending"), None)
        if pending:
            return pending
        if len(self.state["requests"]) >= 2:
            return {"held": True, "reason": "Field request limit reached; operator review required"}
        request = {"id": uid("REQ"), "run_id": self.state["run_id"], "incident_id": self.state["incident_id"], "zone_id": "access-01",
                   "question": question[:600], "status": "pending", "created_at": self.clock(), "origin": origin}
        self.state["requests"].append(request)
        self.activity("request_field_observation", "waiting", request["question"], origin)
        self.event("FIELD_EVIDENCE_REQUESTED", request["question"])
        return request

    def field_response(self, request_id, response):
        request = next((r for r in self.state["requests"] if r["id"] == request_id), None)
        if not request or request["status"] != "pending":
            raise Conflict("This request is no longer pending in the current run")
        now = self.clock()
        if not 0 <= now - response["observed_at"] <= 15:
            raise Conflict("Submit a current observation captured within the last 15 seconds")
        obs = {"observation_id": uid("FIELD"), "run_id": self.state["run_id"], "source_id": "FIELD_OFFICER", "source_type": "field",
               "sequence": int(now * 1000), "observed_at": response["observed_at"], "clock_domain": "wall", "simulated": False,
               "quality": "usable" if response["occupied"] is not None else "uncertain", "payload": response}
        request.update(status="answered", response=response, answered_at=now)
        if self.replay.scenario == 'hospital_response':
            security = self.replay.hospital_state['security']
            recovery_started = self.replay.hospital_state['recovery']['status'] != 'idle'
            # A later vacancy report during recovery confirms progress; it does
            # not erase the historical security verification of this incident.
            verified = response['occupied'] is True or (security['verified'] and recovery_started)
            security.update(verified=verified,
                status='vacancy_report_received' if response['occupied'] is False and recovery_started else 'report_received' if response['occupied'] is True else 'needs_review',
                report_id=obs['observation_id'], received_at=now)
        self.ingest([obs])
        self.activity("field_observation_received", "complete", response["note"], "field", [obs["observation_id"]])
        self.state["agent"]["last_decision_key"] = None
        self.event("FIELD_EVIDENCE_RECEIVED", "An attributed field report was received; photo capture freshness is not inferred from upload time.")
        self.persist()

    def conditions(self, patch):
        if self.replay.scenario == 'hospital_response' and patch.get('obstacle_removed'):
            raise Conflict('In Hospital response, use the approved marshal task to start simulated vehicle recovery.')
        self.replay.overrides.update(patch)
        self.event("DEMO_INPUT_CHANGED", ", ".join(f"{key}={value}" for key, value in patch.items()))
        if any(k in patch for k in ("crossing_b", "crossing_c")):
            now = self.clock()
            obs = {"observation_id": uid("CROSS"), "run_id": self.state["run_id"], "source_id": "CROSSING_01",
                   "source_type": "crossing", "sequence": max(int(self.replay.t * 1000), self.analytics.data["sources"].get("CROSSING_01", {}).get("sequence", 0)) + 1,
                   "observed_at": now, "replay_time_s": self.replay.t, "clock_domain": "replay", "simulated": True,
                   "payload": {"route_b": self.replay.overrides["crossing_b"], "route_c": self.replay.overrides["crossing_c"]}}
            self.ingest([obs])
        self.refresh()
        self.persist()

    def approve(self, incident_id, body):
        proposal = self.state.get("proposal")
        existing = next((t for t in self.state["tasks"] if t["idempotency_key"] == body["idempotency_key"]), None)
        if existing:
            if existing["plan_version"] != body["plan_version"] or incident_id != self.state["incident_id"]:
                raise Conflict("Idempotency key belongs to another approval")
            return existing
        if incident_id != self.state["incident_id"] or not proposal:
            raise Conflict("Incident or proposal is no longer active")
        if proposal["status"] != "current" or proposal["version"] != body["plan_version"] or proposal["evidence_revision"] != body["evidence_revision"] or body["evidence_revision"] != self.state["evidence_revision"]:
            raise Conflict("Proposal changed. Review the current plan version before approval.")
        valid_hazard = self.state["hazard"]["status"] == "confirmed" or (self.state["hazard"]["status"] == "clearance_pending" and proposal["action_id"] == "marshal")
        if proposal["expires_at"] < self.clock() or not valid_hazard:
            raise Conflict("Proposal expired or the hazard changed")
        if not self.verification()['ready']:
            raise Conflict('Fresh consistent camera/radar evidence or a current field report is required before approval.')
        current = assess(self.analytics.current(self.clock()), self.replay.overrides)
        if not any(r["safe"] and r["id"] == proposal["action_id"] for r in current["options"]):
            raise Conflict("Current observations no longer support this response")
        if proposal["origin"] != "agent" and not body.get("manual"):
            raise Conflict("This is a calculated policy preview. Explicit manual approval is required; no AI decision is claimed.")
        task = {"id": uid("TASK"), "incident_id": incident_id, "plan_version": proposal["version"],
                "action_id": proposal["action_id"], "instruction": proposal["action_name"] + ". Inspect protected access and pedestrian conditions before clearance.",
                "status": "assigned", "created_at": self.clock(), "idempotency_key": body["idempotency_key"], "history": [], "evidence_refs": proposal["evidence_refs"]}
        if self.replay.scenario == 'hospital_response':
            route = proposal['action_id']
            instruction = ('Hold vehicles upstream of the west junction; no diversion is authorized.' if route == 'marshal' else
                           'Control the west junction before the blocked zone. Divert approaching traffic via ' + ('the north loop (Route C).' if route == 'route_c' else 'the south loop (Route B), protecting the pedestrian crossing.'))
            task['instruction'] = instruction + ' Keep the ambulance staged. Coordinate simulated V17 recovery to the permitted bay, inspect access, and confirm clearance before ambulance entry.'
        proposal["status"] = "approved"
        proposal["approved_at"] = self.clock()
        proposal["approved_by"] = "operator"
        self.state.update(approved=True, response={"status": "assigned"})
        self.state["tasks"].append(task)
        self.event("OPERATOR_RESPONSE_APPROVED", f"Command operator authorized plan v{proposal['version']}; recommendation source: {proposal['origin']}.")
        self.event("TASK_ASSIGNED", f"Task {task['id']} for plan v{proposal['version']}; waiting for device acknowledgement.")
        if self.replay.scenario == 'hospital_response':
            self.refresh()
        self.persist()
        return task

    def task_action(self, task_id, action, body):
        task = next((t for t in self.state["tasks"] if t["id"] == task_id), None)
        if not task or task["plan_version"] != body["plan_version"]:
            raise Conflict("Task/version not found in this run")
        if any(h.get("idempotency_key") == body["idempotency_key"] and h["event"] == action for h in task["history"]):
            return task
        if task["status"] == "superseded":
            raise Conflict("This instruction was superseded. Wait for an updated approved task.")
        if action == "received":
            task.setdefault("received_at", self.clock())
            task["delivery_receipt_ms"] = round((task["received_at"] - task["created_at"]) * 1000)
        elif action == "ack":
            if task["status"] != "assigned":
                raise Conflict("Only an assigned task can be acknowledged")
            task["status"] = "acknowledged"
            task["acknowledged_at"] = self.clock()
            task["operator_to_ack_s"] = round(self.clock() - task["created_at"], 2)
        elif action == "on-site":
            if task["status"] != "acknowledged":
                raise Conflict("Acknowledge this task before arrival")
            if self.replay.scenario == 'hospital_response' and self.replay.hospital_state['marshal']['status'] != 'arrived':
                raise Conflict('The simulated marshal is still travelling to the control point. Wait for arrival.')
            task["status"] = "on_site"
        elif action == 'recover':
            if self.replay.scenario != 'hospital_response' or task['status'] != 'on_site' or not self.response_controls()['valid']:
                raise Conflict('An on-site marshal and a current, checked approval are required for simulated recovery.')
            recovery = self.replay.hospital_state['recovery']
            if recovery['status'] != 'idle':
                raise Conflict('Simulated recovery has already started. Follow its current progress.')
            recovery['status'] = 'moving'
            self.event('SIMULATED_RECOVERY_STARTED', 'Marshal initiated V17 movement to the permitted recovery bay. Vacancy is checked from new observations.')
        elif action == "clearance":
            if task["status"] not in {"on_site", "clearance_submitted"}:
                raise Conflict("Mark arrival before submitting clearance")
            if self.replay.scenario == 'hospital_response' and self.replay.hospital_state['recovery']['status'] != 'parked':
                raise Conflict('Wait until simulated recovery has parked V17 in the permitted bay.')
            a = self.analytics.current(self.clock())
            if a["occupied"] or a["evidence_quality"] != "sufficient" or self._vacant_since is None or self.clock() - self._vacant_since < POLICY["vacancy_s"]:
                raise Conflict("Fresh consistent vacancy evidence for five seconds is required; the clearance button cannot create it.")
            task["status"] = "closed"
            self.state.update(cleared=True, approved=True, response={"status": "closed"})
            self.state["hazard"]["status"] = "cleared"
            self.event("INCIDENT_CLOSED", "Marshal confirmation and observed vacancy agree. Access restored.")
        task["history"].append({"at": self.clock(), "event": action, "idempotency_key": body["idempotency_key"], "note": body.get("note", "")})
        self.state["response"]["status"] = task["status"]
        self.event("TASK_UPDATED", f"{task['id']}: {task['status']}")
        self.refresh()
        self.persist()
        return task
