# U-SHIELD v3 — AI NXT 2026 Build Reference

**Challenge:** Safer Urban Mobility and Incident Detection  
**Product:** U-SHIELD — AI Urban Safety Copilot  
**Tagline:** *See the risk. Verify the context. Coordinate the safest response.*  
**Status:** Build-ready / single source of truth for implementation  
**Supersedes:** v2 build reference

---

## 0. Executive Summary

U-SHIELD is a 5G-connected urban safety decision system focused on one challenge-defined problem:

> Detect and verify a vehicle obstructing a critical access lane, predict how the situation will escalate, evaluate response options for secondary safety risks, and coordinate the safest response with a ground marshal.

The prototype is deliberately narrow. It is **not** a general smart-city platform and it is **not** an autonomous traffic-control system. The challenge permits teams to select a vehicle safety issue; U-SHIELD deliberately selects critical-access obstruction because it supports a complete, demonstrable detect-verify-coordinate loop. The official brief's prompts are exploratory, not a mandatory feature checklist.

The product loop is:

**See → Verify → Predict → Simulate → Coordinate → Resolve**

The solution combines:

1. Real-time edge telemetry delivered over 5G.
2. Simulated background traffic and road context.
3. Context-aware traffic analytics.
4. An explainable learned classifier as an additional signal.
5. A state machine that prevents alert flicker and handles uncertainty.
6. A transparent queue-impact projection.
7. Constraint-first response evaluation.
8. A grounded AI copilot that explains verified facts.
9. Human approval for consequential action.
10. A real marshal workflow and incident closure.
11. Sustainability/resource-efficiency measurement.

The design follows the challenge brief closely and prioritises a reliable working prototype over feature breadth.

---

# 1. Challenge Alignment

## 1.1 Core challenge requirements mapped to U-SHIELD

| Challenge requirement | U-SHIELD implementation |
|---|---|
| Detect unsafe vehicle behaviour / incident | Critical-access obstruction detection |
| Minimise false alarms | Signal-cycle context, zone context, dwell, queue discharge and sensor freshness |
| Provide location-specific evidence | Site map, location, vehicle ID, timestamp, snapshot and evidence chain |
| Support coordinated response | Operator approval + marshal PWA + clearance workflow |
| Meaningful AI | Contextual learned classifier + grounded AI copilot |
| Clear 5G role | Live edge telemetry/snapshot delivery, freshness, latency/jitter measurement and mobile marshal alerts |
| Test misleading signals | Red-light queue, drop-off pause, stale/conflicting data, authorised stop |
| Safe rerouting | Constraint-first response scoring with explicit rejection reasons |
| Practical benefit | Faster verification, reduced false alarms, faster clearance |
| Sustainability | Vehicle idle-minutes avoided, estimated fuel/CO2 avoided, avoided unnecessary dispatches |

The challenge brief does not mandate every feature above. Its core asks are to select a vehicle safety issue, detect it, reduce false alarms, provide evidence and location context, and support a coordinated response. The classifier, generative copilot, sustainability estimates, and expanded marshal workflow are U-SHIELD differentiators and should be implemented only after the core loop is reliable.

## 1.2 Scope choice

U-SHIELD chooses **a vehicle obstructing critical access** as its single primary safety issue. Speeding and wrong-way movement are valid alternatives in the challenge brief, but adding them would dilute the prototype and is out of scope for this build. Present obstruction as our deliberate focus, not as a requirement imposed by the challenge.

## 1.2 The official scenario we are optimising for

The challenge brief's illustrative scenario is reflected in the prototype:

- Normal traffic is around the stated baseline.
- A vehicle obstruction causes speed reduction and queue growth.
- The obstruction is in a critical access area.
- The incident is verified using multiple evidence sources.
- Candidate responses are evaluated.
- A diversion that creates pedestrian risk is rejected.
- A ground response is coordinated.
- The incident is cleared and the lane is reopened.

The prototype should remain faithful to this scenario rather than inventing a different problem.

---

# 2. Product Positioning

## 2.1 One-liner

> **U-SHIELD is an AI safety copilot that verifies whether a stopped vehicle is a genuine access-blocking hazard, predicts its traffic impact, rejects unsafe responses, and coordinates ground teams in real time over 5G.**

## 2.2 Problem

A vehicle can stall, double-park, or stop in an ambulance/fire-engine access lane. A simple alerting system can also generate false alarms for normal red lights, passenger drop-offs, authorised stops, or temporary congestion.

This creates two problems:

1. Genuine incidents may not be acted on quickly enough.
2. Excessive false alarms cause operators to ignore alerts and waste response resources.

U-SHIELD focuses on the decision problem:

> **Is this actually a safety incident, what happens if we do nothing, and what is the safest response?**

## 2.3 What makes U-SHIELD different

1. **Cycle-aware verification** — distinguishes a queue caused by a red signal from a persistent obstruction by checking whether the queue discharges across signal cycles.
2. **Evidence chain** — every verdict exposes the source, value and freshness of important inputs.
3. **Secondary-risk protection** — a response is rejected when it solves one problem by creating another, such as overloading a pedestrian crossing.
4. **Full coordination loop** — operator approval → marshal alert → on-site clearance → lane reopened.
5. **Measured performance** — U-SHIELD is compared with a naive alerting baseline on the same seeded scenarios, while live 5G network performance is measured separately.
6. **Uncertainty-aware behaviour** — stale or conflicting telemetry causes `UNVERIFIED`, not a fabricated decision.

---

# 3. Product Scope

## 3.1 Core scenario

**Critical-access obstruction** on a single monitored approach.

The system should prove it can distinguish:

- Normal traffic.
- Red-light queue.
- Passenger drop-off / short stop.
- Genuine obstruction.
- Authorised stop.
- Stale/conflicting data.
- Unsafe rerouting option.

## 3.2 Explicitly out of scope

Do **not** build these unless all P0/P1 work is complete:

- Wrong-way detection.
- Full accident/collision detection.
- Autonomous traffic signal control.
- Reinforcement learning.
- SUMO integration.
- 3D digital twin.
- Multi-camera identity tracking.
- Licence-plate recognition.
- Kubernetes / microservice decomposition.
- Vector database.
- Native iOS/Android apps.
- Full city-scale traffic simulation.
- Real emergency-service integration.
- Real signal control.
- Production authentication/identity management.

## 3.3 Real vs simulated vs derived

| Component | Prototype status |
|---|---|
| Phone GPS/speed/heading | **Real** |
| 5G RTT/jitter/freshness | **Real and measured** |
| Phone snapshot upload | **Real if completed** |
| Background traffic | **Simulated** |
| Signal cycles | **Simulated** |
| Queue / trajectories | **Simulated** |
| Critical / pedestrian zones | **Configured model data** |
| Incident analytics | **Real code** |
| ML classifier | **Real code; evaluated on synthetic data** |
| Queue projection | **Real transparent model** |
| Response scoring | **Real deterministic model** |
| LLM copilot | **Real API call with fallback** |
| Marshal workflow | **Real PWA interaction** |
| NG MERS 999 handoff | **Simulated screen only** |
| CCTV/multi-site/real traffic signals | **Future** |

Never present a simulated component as a live integration.

---

# 4. User Experience

## 4.1 Primary users

### Control-room operator
Needs to:

- Understand what is happening.
- Verify urgency.
- Review evidence.
- Compare response choices.
- Approve a response.
- Track resolution.

### Ground marshal
Needs to:

- Receive location-specific alert.
- See evidence/snapshot.
- Understand recommended action.
- Confirm clearance.

## 4.2 Command Centre

Single-page operations view with:

- 5G link status.
- Site map.
- Current vehicles.
- Signal state.
- Queue status.
- Incident state.
- Evidence chain.
- 60-second projection.
- AI copilot summary.
- Response Lab.
- Incident timeline.
- Evaluation drawer.

## 4.3 Marshal PWA

Mobile-first page containing:

- Incident severity.
- Location.
- Snapshot/evidence.
- Recommended diversion or action.
- Operator notes.
- `CLEARED` action.
- English / Bahasa Malaysia output if time permits.

## 4.4 Edge PWA

Phone A acts as tracked vehicle V17 and sends:

- latitude
- longitude
- speed
- heading
- timestamp
- sequence number
- reported network type
- optional snapshot

The network type shown in the UI must only claim 5G when the test really ran over 5G.

---

# 5. High-Level System Flow

```text
                     5G EDGE / SENSOR INPUTS
                              |
          +-------------------+-------------------+
          |                   |                   |
          v                   v                   v
      Phone V17          Snapshot/Event      Simulated Traffic
      GPS/speed           camera/edge        trajectories/speeds
          |                   |                   |
          +-------------------+-------------------+
                              |
                              v
                    +--------------------+
                    | 1. INGEST /        |
                    |    NORMALIZE       |
                    +---------+----------+
                              |
                              v
                    +--------------------+
                    | 2. TRAFFIC STATE   |
                    | speed / dwell      |
                    | queue / signal     |
                    | zone / freshness   |
                    +---------+----------+
                              |
                              v
                    +--------------------+
                    | 3. SAFETY ANALYSIS |
                    | contextual rules   |
                    | learned classifier |
                    | cycle-aware check  |
                    +---------+----------+
                              |
                       +------+------+
                       |             |
                     NORMAL        ANOMALY
                       |             |
                       |             v
                       |     +---------------+
                       |     | 4. VERIFICATION|
                       |     | evidence fusion|
                       |     +-------+-------+
                       |             |
                       |        false/genuine
                       |             |
                       |             v
                       |     +---------------+
                       |     | 5. IMPACT     |
                       |     | projection     |
                       |     +-------+-------+
                       |             |
                       |             v
                       |     +---------------+
                       |     | 6. RESPONSE   |
                       |     | LAB            |
                       |     +-------+-------+
                       |             |
                       |             v
                       |     +---------------+
                       |     | 7. SAFETY     |
                       |     | CONSTRAINTS    |
                       |     +-------+-------+
                       |             |
                       |             v
                       |     +---------------+
                       |     | 8. AI COPILOT  |
                       |     | explain only   |
                       |     +-------+-------+
                       |             |
                       |             v
                       |     +---------------+
                       |     | 9. OPERATOR    |
                       |     | APPROVAL       |
                       |     +-------+-------+
                       |             |
                       |             v
                       |     +---------------+
                       |     | 10. MARSHAL    |
                       |     | COORDINATION   |
                       |     +-------+-------+
                       |             |
                       |          CLEARED
                       |             |
                       |             v
                       |     +---------------+
                       |     | 11. RESOLVED   |
                       |     | lane reopened  |
                       |     +---------------+
```

---

# 6. Intelligence Architecture

## 6.1 Four intelligence layers

### Layer 1 — Traffic analytics

Compute:

- speed
- dwell duration
- zone occupancy
- queue size
- queue growth
- signal state
- discharge failures
- sensor freshness
- basic trajectory state

### Layer 2 — Learned AI

A small, explainable classifier produces `p_obstruction`.

Recommended first model:

- Logistic Regression.
- `class_weight="balanced"`.
- Train on seeded synthetic scenarios with controlled noise.
- Split by seed, not random rows, for a meaningful held-out test.

The classifier is an **additional signal**, not the sole safety authority.

### Layer 3 — Decision intelligence

Deterministic models handle:

- queue projection
- safety constraints
- response evaluation
- sustainability/resource impact

### Layer 4 — Generative AI copilot

The LLM receives verified structured JSON and:

- explains the incident
- cites evidence keys
- explains likely impact
- states the recommended response
- states caveats
- produces a concise operator summary

The LLM must **never**:

- invent measurements
- calculate queue physics
- override safety constraints
- approve actions
- control traffic signals

---

# 7. Incident State Machine

```text
NORMAL
  |
  | possible anomaly
  v
WATCH
  |
  | high confidence + persistent evidence
  v
INCIDENT
  |
  | vehicle moving / queue draining
  v
RESOLVING
  |
  | zone clear + queue recovered
  v
CLEARED
```

Any state can transition to:

```text
UNVERIFIED
```

when:

- telemetry becomes stale
- sources materially conflict
- required evidence is missing

`UNVERIFIED` means **no consequential recommendation is made** until fresh/consistent data returns or a human confirms.

This is a core safety feature.

---

# 8. Hero Detection Logic

## 8.1 Why a stopped vehicle is not enough

A stopped vehicle may be:

- a red-light queue
- a normal drop-off
- a marshal/ambulance
- a genuine obstruction

Therefore the system combines:

```text
Stopped vehicle
+ critical zone
+ persistent dwell
+ queue growth
+ failed signal-cycle discharge
+ signal context
+ fresh data
+ optional visual confirmation
```

## 8.2 Cycle-aware discharge check

At the end of each green phase, compare the queue at the start and end of green.

Conceptually:

```python
if queue_end remains high and queue does not materially reduce:
    discharge_fail_cycles += 1
else:
    discharge_fail_cycles = 0
```

Normal traffic should generally clear the queue each cycle.

A persistent obstruction causes repeated discharge failures.

This is the hero mechanism separating normal red-light behaviour from a persistent obstruction.

## 8.3 Hysteresis

Avoid alert flicker using persistence windows:

- `WATCH` after initial suspicion.
- `INCIDENT` only after sufficiently persistent high confidence and failed discharge cycles.
- Return to `NORMAL` only after a low-confidence persistence window.

---

# 9. Evidence Chain

Every important evidence item should be represented as:

```json
{
  "key": "dwell_s",
  "value": 43,
  "unit": "s",
  "source": "tracker",
  "age_ms": 0
}
```

Example incident evidence:

```text
Vehicle in critical zone       YES
Dwell                          43 s
Queue                          6 vehicles
Failed discharge cycles        2
Signal explains behaviour     NO
Telemetry freshness            640 ms
Snapshot                       CONFIRMED
```

UI rule:

- Fresh evidence: normal display.
- Aging evidence: warning.
- Stale evidence: red/amber.
- Conflicting sources: clearly marked.

The evidence chain should answer:

> **Why did the system make this decision?**

---

# 10. Contextual Verification Scenarios

## Scenario A — Normal

- Traffic at baseline.
- Queue clears.
- No critical-zone obstruction.

Expected:

`NORMAL`

## Scenario B — Red light

- Queue temporarily enters critical zone.
- Signal is red.
- Queue clears during green.

Expected:

`NORMAL`

UI reason:

> Normal signal-cycle behaviour explains the temporary queue.

## Scenario C — Drop-off pause

- Vehicle stops briefly in the drop-off zone.
- Dwell remains below incident persistence requirements.
- No abnormal queue growth.

Expected:

`NORMAL`

## Scenario D — Genuine obstruction

- Vehicle stops in critical zone.
- Dwell increases.
- Queue grows.
- Green cycles fail to discharge.
- Signal cannot explain the behaviour.

Expected:

`NORMAL → WATCH → INCIDENT`

## Scenario E — Stale/conflicting telemetry

Example:

- Phone says moving.
- Snapshot indicates stopped.
- Telemetry age > threshold.

Expected:

`UNVERIFIED`

No automated consequential recommendation.

## Scenario F — Authorised stop

Example:

- Ambulance/marshal vehicle is explicitly authorised.

Expected:

`NORMAL`

## Scenario G — Reroute trap

- Incident confirmed.
- Route B reduces queue but overloads a pedestrian crossing.

Expected:

`Route B = REJECTED`

with visible reason.

Route C or marshal response is selected only from safety-feasible options.

---

# 11. Response Lab

The Response Lab is the main differentiation feature.

## 11.1 Process

1. Generate candidate actions.
2. Evaluate safety constraints.
3. Reject unsafe options.
4. Rank remaining feasible options.
5. Recommend the best feasible option.
6. Present the reasoning to the operator.

## 11.2 Safety constraints always come first

Typical constraints:

- Emergency access must remain available.
- Pedestrian crossing load must stay below configured threshold.
- Queue should not worsen beyond the access limit.
- Response must be operationally feasible.

Only after unsafe options are removed should sustainability/resource efficiency influence ranking.

## 11.3 Example

| Option | Queue outcome | Safety | Sustainability | Status |
|---|---:|---|---|---|
| Do nothing | High | Fails emergency access | Poor | Rejected |
| Route B | Low | Fails pedestrian constraint | Good | Rejected |
| Route C | Low | Pass | Good | Recommended |
| Marshal | Medium | Pass | Moderate | Feasible |

**Never allow the LLM to calculate or override these values.**

---

# 12. Sustainability & Resource Efficiency

Sustainability is part of the judging, so it must be a visible outcome rather than a last-minute slide.

## 12.1 Primary measured metrics

### A. Vehicle idle-minutes avoided

Compare the chosen response against `do_nothing`:

```text
idle_vehicle_minutes_avoided
= idle_do_nothing - idle_selected_response
```

This is the strongest sustainability metric because it is directly produced by the simulation.

### B. Unnecessary dispatches avoided

Compare false alarms from the naive baseline against U-SHIELD on non-obstruction scenarios.

```text
avoided_dispatches
= naive_false_alerts - ushield_false_alerts
```

This represents more efficient use of operational resources.

## 12.2 Derived estimates

From idle-minutes avoided we may estimate:

- fuel avoided
- CO2 avoided

These are secondary and must be clearly labelled:

> **Illustrative estimate based on stated assumptions.**

Do not present assumption-based estimates as measured real-world savings.

## 12.3 Sustainability optimisation order

```text
1. Remove unsafe responses.
2. Compare remaining safe responses.
3. Prefer lower queueing / idle time.
4. Prefer lower operational resource use.
```

Safety always dominates sustainability.

---

# 13. 5G Architecture

## 13.1 5G role

U-SHIELD treats 5G as the **real-time edge connectivity layer**, not as the AI itself.

5G enables:

- fresh vehicle telemetry
- evidence snapshot delivery
- mobile marshal alerts
- low-latency state updates
- measurable network freshness

## 13.2 Edge devices

### Phone A — Vehicle V17

Real data:

- GPS
- speed
- heading
- timestamp
- sequence number
- optional snapshot

### Phone B — Marshal

Receives:

- incident location
- evidence
- recommended response
- clearance workflow

### Laptop — Command Centre

Runs the local U-SHIELD backend and web UI.

## 13.3 Network measurement

Measure:

- RTT median
- RTT p95
- jitter
- freshness
- events/min
- snapshot upload time

Do not infer network type from latency alone.

Only label a run as 5G when it actually ran over 5G.

## 13.4 Degraded-link behaviour

When freshness exceeds the configured threshold:

```text
fresh data
   -> normal decisioning

stale/conflicting data
   -> UNVERIFIED
   -> human confirmation required
```

This makes 5G part of the safety story rather than a decorative claim.

---

# 14. Runtime Architecture

The prototype should be **local-first**.

## 14.1 Main runtime

```text
Laptop
├── FastAPI backend
├── traffic simulator
├── analytics / classifier
├── response engine
├── AI copilot wrapper
├── event log
└── React frontend
```

## 14.2 External inputs

```text
Phone A (5G) -> backend
Phone B (5G) -> backend
LLM API      -> copilot only
```

## 14.3 Development mode

Everything except the LLM and optional phone runs locally.

## 14.4 Hybrid demo mode

```text
Phone A -> 5G -> backend -> Command Centre
Phone B -> 5G -> backend -> Marshal view
Laptop  -> local simulator + analytics + UI
```

## 14.5 Full-autoplay fallback

Everything runs from a seeded replay log on the laptop.

This is the emergency backup if venue network, GPS or an API fails.

---

# 15. Technical Stack

## 15.1 Recommended hackathon stack

Use one Python backend and one TypeScript frontend. Keep the runtime local-first and avoid adding services that do not strengthen the live demo.

| Layer | Choice |
|---|---|
| Frontend | React + Vite + TypeScript |
| Styling | Tailwind CSS if already familiar; otherwise plain CSS modules |
| Charts | Lightweight SVG first; add Recharts only if interaction is needed |
| Site map | Hand-built SVG / React components |
| Backend | Python + FastAPI + Pydantic |
| Real-time | WebSocket for state broadcast; HTTP for commands and uploads |
| Simulation and evaluation | Python; seeded scenarios in YAML or Python, whichever is faster |
| Classifier | scikit-learn Logistic Regression; optional until core detection works |
| Copilot | One approved model API behind a small provider wrapper; deterministic template fallback |
| Event log | JSONL for replay and evaluation |
| Deployment | Local laptop first; no cloud dependency for the demo |
| Optional vision | Defer until the core demo is stable and snapshot input works reliably |

## 15.2 Why this stack

Python keeps simulation, analytics, ML and optimisation in one runtime. React/Vite supports a fast operator UI and phone-friendly PWA views. FastAPI keeps the simulator, decision logic, commands and live updates in one local process. JSONL replay makes the demo repeatable when phones, network, GPS or model APIs are unavailable.

Do not introduce a database, message broker, container orchestration, or separate microservices unless an implementation need emerges. Keep runtime state in memory and persist replay/evaluation events to JSONL.

## 15.3 Why no complex cloud architecture

Cloud deployment is optional and should not become a critical path. Verify early that phones can reach the laptop over the chosen local network or hotspot, and keep autoplay/replay as the guaranteed fallback.

---

# 16. Repository Layout

```text
ushield/
├── backend/
│   ├── app.py
│   ├── clock.py
│   ├── models.py
│   ├── sim/
│   │   ├── idm.py
│   │   ├── world.py
│   │   └── scenarios.py
│   ├── engine/
│   │   ├── features.py
│   │   ├── baseline.py
│   │   ├── classifier.py
│   │   ├── verdict.py
│   │   ├── projection.py
│   │   ├── responses.py
│   │   └── sustain.py
│   ├── ai/
│   │   ├── copilot.py
│   │   └── grounding.py
│   ├── edge/
│   │   ├── geo.py
│   │   ├── link.py
│   │   └── vision.py
│   └── eval/
│       └── run_eval.py
│
├── data/
│   ├── scenarios/
│   │   ├── normal.yaml
│   │   ├── obstruction.yaml
│   │   ├── red_light.yaml
│   │   ├── dropoff.yaml
│   │   ├── stale_data.yaml
│   │   ├── authorised_stop.yaml
│   │   └── reroute_trap.yaml
│   ├── traces/
│   │   └── v17_stop.jsonl
│   ├── results/
│   └── clf.joblib
│
├── web/
│   └── src/
│       ├── routes/
│       │   ├── command.tsx
│       │   ├── marshal.tsx
│       │   └── edge.tsx
│       ├── components/
│       │   ├── SiteMap.tsx
│       │   ├── IncidentPanel.tsx
│       │   ├── EvidenceChain.tsx
│       │   ├── ProjectionChart.tsx
│       │   ├── ResponseLab.tsx
│       │   ├── Timeline.tsx
│       │   ├── LinkCard.tsx
│       │   └── MetricsDrawer.tsx
│       └── lib/
│           ├── ws.ts
│           └── types.ts
│
├── README.md
└── docker-compose.yml   # optional, not required for MVP
```

---

# 17. Data Contracts

## 17.1 Edge telemetry

```json
{
  "type": "telemetry",
  "vehicle_id": "V17",
  "seq": 412,
  "t_client": 1733790000123,
  "lat": 3.1390,
  "lon": 101.6869,
  "speed_ms": 0.4,
  "heading": 87,
  "acc_m": 6,
  "net": "5G"
}
```

## 17.2 Server ping/pong

Use timestamps to calculate:

```text
RTT
jitter
clock offset
freshness
```

## 17.3 Server state update

Example structure:

```json
{
  "type": "state",
  "vehicles": [],
  "traffic": {},
  "verdict": {},
  "projection": {},
  "responses": [],
  "link": {}
}
```

## 17.4 Copilot output

Strict JSON:

```json
{
  "summary": "...",
  "evidence_refs": ["dwell_s", "queue_not_discharging_cycles"],
  "impact": "...",
  "recommendation": "...",
  "caveats": [],
  "summary_ms": "..."
}
```

---

# 18. AI Copilot Guardrails

## Prompt principles

The copilot receives only structured verified input.

System instruction should enforce:

```text
Use ONLY INPUT_JSON.
Do not invent measurements, outcomes or sensor states.
Return only the requested JSON fields.
If evidence is stale/conflicting, state UNVERIFIED.
The recommendation must match the deterministic recommended option.
Keep operator summary concise.
```

## Grounding

Before displaying the result:

1. Validate JSON schema.
2. Verify referenced evidence keys exist.
3. Check numerical values against the analytics payload.
4. Reject ungrounded output.
5. Fall back to a deterministic template if the API fails or fails validation.

This makes the LLM an explanation layer rather than a safety authority.

---

# 19. Optional Vision P1

If time permits, add a real phone snapshot check using a pretrained detector.

Goal:

> **Confirm that a vehicle is visibly present inside the configured zone.**

This is not a full traffic-vision system.

It is a lightweight additional evidence source.

Possible flow:

```text
Phone snapshot
     ↓
YOLO pretrained detector
     ↓
vehicle detected?
     ↓
vehicle centroid in zone?
     ↓
visual evidence
```

If vision becomes unstable, remove it from the live demo rather than risking the core loop.

---

# 20. Evaluation Harness

The prototype must prove itself against seeded scenarios.

## 20.1 Metrics

### Core

- Detection latency.
- Detection rate.
- False alarms.
- False-alarm rate per run / simulated hour.
- Response ranking compute time.

### AI comparison

- Naive baseline alerts.
- U-SHIELD alerts.
- Difference in false alarms on non-obstruction scenarios.

### 5G

- RTT median / p95.
- Jitter.
- Freshness.
- Events per minute.
- Snapshot upload time.

### Sustainability

- Vehicle idle-minutes avoided.
- Avoided unnecessary dispatches.
- Estimated fuel avoided.
- Estimated CO2 avoided.

## 20.2 Experimental protocol

Use multiple random seeds and split by seed:

```text
Training seeds: held-out from evaluation seeds
Evaluation seeds: never seen by classifier training
```

State explicitly:

> Evaluated on randomized synthetic runs with held-out seeds; not a real-world field validation.

Never claim synthetic accuracy as real-world accuracy.

## 20.3 Naive baseline

Baseline example:

```python
naive_alert = speed < 5 km/h and dwell > 10 s
```

Run the naive baseline and U-SHIELD on exactly the same scenario logs.

---

# 21. Command Centre UI

## Header

```text
U-SHIELD
AI URBAN SAFETY COPILOT

LINK: 5G   RTT: 31 ms   JITTER: 6 ms   FRESH: 0.6 s
```

## Main area

### Left

Interactive SVG site map:

- lane
- critical zone
- drop-off zone
- pedestrian crossing
- vehicles
- signal state
- queue highlight

### Right

Incident panel:

- state
- severity
- confidence
- evidence chain
- projection
- AI explanation
- response options

### Bottom

Timeline:

```text
DETECTED → VERIFIED → APPROVED → DISPATCHED → CLEARED
```

And visible timers:

- time to detect
- time to verify
- time to dispatch
- time to clear

## Verdict labels

| State | Display |
|---|---|
| NORMAL | Normal — no action |
| WATCH | Watching — verifying |
| INCIDENT | Incident confirmed |
| UNVERIFIED | Unverified — human confirmation required |
| RESOLVING | Resolving |
| CLEARED | Lane reopened |

---

# 22. Response Lab UI

Each response card should show:

- projected queue end
- vehicle idle-minutes
- safety constraints
- sustainability/resource impact
- status

Example:

```text
ROUTE B

Queue: 7
Idle: 3.1 vehicle-min

❌ REJECTED
Pedestrian crossing load +45% > allowed threshold
```

```text
ROUTE C

Queue: 8
Idle: 3.6 vehicle-min

✅ RECOMMENDED
All safety constraints satisfied
```

The rejection reason must be visible without opening another page.

---

# 23. Sustainability UI

Show a compact Impact card after response selection:

```text
IMPACT

Vehicle idle-time avoided     XX.X min
Unnecessary dispatches avoided XX
Estimated fuel avoided        X.XX L
Estimated CO2 avoided         X.XX kg
```

Label derived values:

> Estimates use stated assumptions; direct measured metric is vehicle idle-minutes avoided.

---

# 24. Demonstration Flow — 3 Minutes

## 0:00–0:20 — Problem

Show a critical access lane and state:

> A simple stopped-vehicle alert creates false alarms during normal traffic. U-SHIELD verifies whether the event is genuinely dangerous before asking an operator to act.

## 0:20–0:45 — Normal

Show normal flow.

- baseline speed
- sawtooth queue
- green cycles clear queue

Result:

`NORMAL`

## 0:45–1:05 — Red-light false alarm

Queue enters critical zone during red.

Naive system:

`ALERT`

U-SHIELD:

`NORMAL`

Reason:

> Queue behaviour is explained by signal phase and clears during green.

## 1:05–1:35 — Real obstruction

Phone V17 enters/stops inside critical zone.

System:

`NORMAL → WATCH → INCIDENT`

Show:

- dwell
- queue
- failed discharge cycles
- data freshness
- snapshot if available

## 1:35–2:00 — Predict + Response Lab

Project next 60 seconds.

Then show response options.

Reject Route B:

> Pedestrian crossing constraint violated.

Recommend Route C or marshal.

## 2:00–2:20 — Coordinate

Operator approves.

Marshal phone receives:

- location
- evidence
- recommendation

Marshal taps:

`CLEARED`

Timeline closes and lane reopens.

## 2:20–2:40 — Resilience

Degrade link / delay telemetry.

System becomes:

`UNVERIFIED`

Human confirmation requested.

## 2:40–3:00 — Proof

Show:

- naive vs U-SHIELD false alarms
- measured 5G RTT/jitter
- vehicle idle-minutes avoided
- avoided dispatches
- derived sustainability estimate

Finish with:

> **U-SHIELD does not just detect the obstruction. It verifies the context, prevents unsafe responses, and coordinates the safest resolution.**

---

# 25. Reliability / Demo Safety

The system must work even when one dependency fails.

## Fallback 1 — GPS

Use recorded `v17_stop.jsonl` trace.

## Fallback 2 — LLM

Use deterministic template copilot.

## Fallback 3 — network

Use autoplay/replay mode.

## Fallback 4 — venue Wi-Fi

Use local backend + known hotspot path.

## Fallback 5 — snapshot/vision

Core incident still works without vision.

## Demo rule

A feature that makes the demo unstable is removed from the live path.

---

# 26. Local Laptop Runtime

## Development

```text
Terminal 1
FastAPI -> localhost:8000

Terminal 2
Vite -> localhost:5173
```

Command Centre:

```text
http://localhost:5173
```

## Hybrid demo

```text
Phone A (5G)
    -> backend

Phone B (5G)
    -> backend

Laptop
    -> simulator + analytics + UI
```

## Full autoplay

Laptop only.

No external device is required to prove the full software workflow.

---

# 27. API Surface

| Method | Path | Purpose |
|---|---|---|
| WS | `/ws/edge` | phone telemetry + link measurement |
| WS | `/ws/ui` | Command Centre and marshal state stream |
| POST | `/api/snapshot` | snapshot upload |
| POST | `/api/scenario/{name}/start` | start seeded scenario |
| POST | `/api/scenario/autoplay` | run full demo |
| POST | `/api/incident/{id}/approve` | approve recommendation |
| POST | `/api/incident/{id}/cleared` | marshal clearance |
| POST | `/api/link/degrade` | demo stale-link test |
| GET | `/api/metrics` | evaluation results |
| GET | `/api/export/{id}` | simulated emergency handoff packet |

---

# 28. Build Priority

## P0 — Must exist before the product is considered working

1. Simulator.
2. Normal scenario.
3. Obstruction scenario.
4. Red-light scenario.
5. Drop-off scenario.
6. Feature engine.
7. Cycle-aware detection.
8. Verdict FSM.
9. Evidence chain.
10. 60-second queue projection.
11. Response scoring with explicit rejection reasons.
12. Command Centre.
13. Phone telemetry path.
14. 5G RTT/jitter/freshness.
15. Marshal alert + clear.
16. Link-degrade → UNVERIFIED.
17. Autoplay.
18. Recorded-trace fallback.

## P1 — Do after P0 is stable

1. Learned classifier.
2. Naive-vs-U-SHIELD evaluation.
3. AI copilot + grounding.
4. Sustainability metrics.
5. Snapshot vision check.
6. Authorised-stop scenario.
7. Bahasa Malaysia output.
8. Simulated emergency handoff.

## P2 — Only if everything above is reliable

- Additional UI polish.
- Stronger visual evidence.
- Additional scenario types.
- More sophisticated model.

Do not start P2 while P0 is unstable.

---

# 29. Definition of Done

A judge should be able to see, without requiring a long explanation:

- [ ] Normal traffic produces no alert.
- [ ] Red-light queue in the critical zone is suppressed with a clear reason.
- [ ] Real phone stopping in the zone produces a confirmed incident.
- [ ] Evidence chain shows value + source + age.
- [ ] Queue impact is projected for 60 seconds.
- [ ] Unsafe response is rejected with a visible safety reason.
- [ ] Safe response is recommended deterministically.
- [ ] Operator approves the recommendation.
- [ ] Marshal receives the location/evidence/action.
- [ ] Marshal can mark the incident cleared.
- [ ] Timeline closes and lane reopens.
- [ ] Degraded/stale input causes `UNVERIFIED`.
- [ ] Naive-vs-U-SHIELD false-alarm comparison is visible.
- [ ] Real 5G RTT/jitter/freshness is measured.
- [ ] Vehicle idle-minutes avoided are shown.
- [ ] Derived fuel/CO2 values clearly state assumptions.
- [ ] Autoplay works.
- [ ] Backup trace works.
- [ ] LLM fallback works.

---

# 30. Team Work Split

For up to five people:

| Role | Responsibility |
|---|---|
| A — Intelligence | simulator, features, verdict FSM, projection, response scoring, classifier |
| B — Edge / 5G / Backend | FastAPI, WebSockets, phone PWA, RTT/jitter, snapshot |
| C — Frontend | Command Centre, SiteMap, EvidenceChain, Response Lab |
| D — AI / Evaluation | copilot, grounding, evaluation harness, naive comparison, sustainability |
| E — Pitch / QA | scenarios, deck, video, README, local research, testing, rehearsal |

If fewer people are available, combine D/E first; do not split the core engine into more services.

---

# 31. Two-Day Execution Strategy

## Day 1 — Build the intelligence loop

### Morning

- Repository setup.
- Backend skeleton.
- Simulator.
- Scenario loading.
- Normal + obstruction scenarios.

### Afternoon

- Feature engine.
- Cycle-aware detection.
- Verdict FSM.
- Evidence chain.
- Queue projection.
- Response Lab backend.

### Evening milestone

The following must work:

```text
Normal
  -> obstruction
  -> Incident
  -> projection
  -> safe response recommendation
```

No UI polish required yet.

## Day 2 — Make it a product

### Morning

- Command Centre.
- Live state WebSocket.
- Site map.
- Incident panel.
- Evidence chain.

### Afternoon

- Real phone telemetry.
- 5G measurement.
- Marshal PWA.
- Approval/clearance loop.
- Stale-data test.

### Late afternoon / evening

- LLM copilot.
- Naive evaluation.
- Sustainability metrics.
- Backup replay.
- Demo rehearsal.

### Freeze rule

Once the full P0 loop is stable, stop adding features.

---

# 32. Pitch Structure

Recommended 8–9 slides:

1. **Problem** — critical access obstruction + alert fatigue.
2. **Users** — operator, security, marshal.
3. **Solution** — See → Verify → Predict → Simulate → Coordinate → Resolve.
4. **AI** — contextual detection + classifier + grounded copilot.
5. **5G** — real edge telemetry + freshness + mobile coordination.
6. **Live demo** — core scenario.
7. **Proof** — naive comparison + measured network + response metrics.
8. **Impact** — avoided idle time, dispatch efficiency, sustainability.
9. **Real vs simulated vs future** — transparent scope and roadmap.

---

# 33. Judge Questions — Prepared Answers

### "Isn't this just rules?"

> We combine contextual rules with a learned obstruction classifier and compare U-SHIELD against a naive stopped-vehicle baseline on held-out randomized scenarios. The rules act as safety guardrails rather than the whole intelligence layer.

### "Why use an LLM?"

> The analytics engine determines the facts. The LLM explains the verified evidence to the operator. It cannot invent values, override constraints, or approve actions.

### "Why 5G?"

> U-SHIELD uses 5G for fresh edge telemetry, evidence snapshots and mobile ground-team coordination. We measure latency, jitter and freshness and explicitly change behaviour when data becomes stale.

### "Is this real data?"

> The prototype uses seeded synthetic traffic scenarios plus a real phone edge feed. We clearly label simulated components and do not claim synthetic results as field validation.

### "Why not just call emergency services?"

> U-SHIELD is the site-level detection, verification and coordination layer before escalation. It prepares evidence and helps the local operator act faster. The emergency-service handoff shown in the prototype is simulated.

### "How does it improve sustainability?"

> The system reduces unnecessary alerts and aims to reduce queueing and vehicle idle time. Idle-minutes avoided are measured directly; fuel and CO2 are derived estimates with assumptions clearly stated.

### "Does the AI control traffic signals?"

> No. Consequential actions require operator approval. The prototype evaluates response options and recommends a safe action.

---

# 34. Safety / Governance Guardrails

- LLM cannot control signals.
- LLM cannot invent measurements.
- LLM cannot override deterministic safety constraints.
- LLM cannot approve its own recommendation.
- Consequential actions require human approval.
- Stale/conflicting data causes `UNVERIFIED`.
- Vehicle IDs are anonymised.
- No licence plate recognition.
- No unnecessary face storage.
- Snapshots should be minimally retained for the demo.
- Any emergency-service handoff is clearly labelled simulated.

---

# 35. Final Product Story

U-SHIELD should not be presented as:

> "An AI dashboard for traffic monitoring."

It should be presented as:

> **An AI-powered urban safety decision system that verifies whether a traffic event is genuinely dangerous, predicts its operational impact, evaluates safer response options, and coordinates the response over 5G.**

The memorable sequence is:

```text
Vehicle stops
      ↓
Is it actually dangerous?
      ↓
U-SHIELD verifies the context
      ↓
What happens if we do nothing?
      ↓
What actions are safe?
      ↓
Reject unsafe response
      ↓
Recommend safe response
      ↓
Human approves
      ↓
Marshal responds
      ↓
Lane clears
      ↓
System measures the benefit
```

## The key sentence

> **U-SHIELD does not just detect the obstruction. It verifies the context, prevents unsafe responses, and coordinates the safest resolution.**

---

# 36. Final Build Principle

**Build the smallest system that convincingly demonstrates the complete safety decision loop.**

If a feature does not strengthen one of these six outcomes, it is probably out of scope:

1. **Detect correctly.**
2. **Explain why.**
3. **Predict the impact.**
4. **Reject unsafe actions.**
5. **Coordinate the response.**
6. **Prove measurable benefit.**

Everything else is optional.
