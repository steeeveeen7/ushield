"""Transparent, deterministic prototype constraints and a paired fluid-queue model."""
from __future__ import annotations

from analytics import POLICY


def project(queue, action, horizon=60, arrival=.18, clear_after=30, available_capacity=.45):
    q = float(queue)
    idle_seconds, diverted, points = 0.0, 0.0, []
    for second in range(horizon + 1):
        if second % 10 == 0:
            points.append({"seconds": second, "queue": round(q, 1)})
        if second == horizon:
            break
        # All response options include a marshal; clearance delay is an explicit assumption.
        cleared = action != "do_nothing" and second >= clear_after
        divert = min(q + arrival, available_capacity) if action.startswith("route_") and not cleared else 0
        diverted += divert
        q = max(0, q + arrival - (1.0 if cleared else 0) - divert)
        idle_seconds += q + (0 if cleared else 1)
    return {"queue": round(q, 1), "idle_min": round(idle_seconds / 60, 2), "extra_distance_km": round(diverted * .12, 3),
            "residual_queue": round(q, 1), "points": points}


def assess(traffic, conditions):
    queue = traffic["queue"]
    baseline = project(queue, "do_nothing")
    rows = []
    for route, name, capacity in (("route_b", "Route B + marshal", .4), ("route_c", "Route C + marshal", .5), ("marshal", "Marshal · hold approach", 0)):
        pedestrian_count = traffic["crossings"].get(route) if traffic.get("crossings") is not None and route != "marshal" else None
        closed = bool(conditions.get(f"{route}_closed", False)) if route != "marshal" else False
        checks = [{"name": "Current access evidence", "pass": traffic["evidence_quality"] == "sufficient", "value": traffic["evidence_quality"]}]
        if route != "marshal":
            checks += [{"name": "Route open", "pass": not closed, "value": "CLOSED" if closed else "OPEN"},
                       {"name": "Pedestrian exposure", "pass": pedestrian_count is not None and pedestrian_count <= POLICY["crossing_limit"], "value": pedestrian_count, "limit": POLICY["crossing_limit"]},
                       {"name": "Receiving capacity", "pass": capacity >= POLICY["arrival_rate_per_s"], "value": capacity, "unit": "veh/s"}]
        safe = all(c["pass"] for c in checks)
        result = project(queue, route, available_capacity=capacity)
        reason = "; ".join(f"{c['name']}: {c['value'] if c['value'] is not None else 'unknown'}" for c in checks if not c["pass"])
        rows.append({"id": route, "name": name, "safe": safe, "status": "FEASIBLE" if safe else "HELD" if traffic["evidence_quality"] != "sufficient" else "REJECTED",
                     "reason": reason or ("Hold approaching vehicles; field clearance required" if route == "marshal" else "Configured access, crossing and capacity checks pass"),
                     "checks": checks, **result, "idle_avoided_min": round(baseline["idle_min"] - result["idle_min"], 2),
                     "score": result["idle_min"] + result["extra_distance_km"] * 2})
    feasible = sorted((r for r in rows if r["safe"]), key=lambda r: r["score"])
    if feasible:
        feasible[0]["status"] = "RECOMMENDED"
    return {"options": rows, "recommended": feasible[0]["id"] if feasible else None, "baseline": baseline,
            "assumptions": {"label": "Uncalibrated simulated comparison, not observed savings", "horizon_s": 60, "arrival_rate_per_s": .18,
                            "marshal_clearance_after_s": 30, "extra_km_per_diverted_vehicle": .12,
                            "idle_threshold_ms": .5, "ranking": "idle vehicle-minutes + 2 * extra vehicle-km; prototype weights",
                            "residual_queues_included": True, "note": "Receiving capacity limits diversion flow. Residual queues and extra travel are reported; no CO2 conversion."}}
