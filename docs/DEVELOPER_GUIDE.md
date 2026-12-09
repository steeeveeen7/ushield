# U-SHIELD developer guide

For a plain-language introduction and setup steps, start with the [project README](../README.md).

A local-first frontend and backend for protected-access obstruction detection, bounded agent investigation, operator approval and one field-officer workflow. The existing dark 3D Command Centre theme is retained. The road, tracks, signals, crossings and traffic outcomes are explicitly simulated; phone reports, approval, device receipts and persistence use real API operations.

## Start the application

From `ushield/backend` (PowerShell):

```powershell
.venv\Scripts\python.exe -m uvicorn app:app --host 0.0.0.0 --port 8000
```

Open **http://localhost:8000** and enter the operator access code printed by the backend. Use the **Field officer** sidebar view for evidence and task execution, or use **Settings → Field access & audit export → Create field access link** to grant the same combined workflow to one phone at `/field`. There are no separate field/marshal pairing codes. Tokens stay in session storage, expire after 24 hours and are stored hashed on the backend. Field access cannot approve plans, reset demos or create further field links. Old `/edge` and `/marshal` paths resolve to the combined field screen.

On a fresh installation, create a Python 3.10+ virtual environment and install `backend/requirements.txt`. Build the frontend using Node 22+ and pnpm 10:

```powershell
cd ushield/frontend
pnpm install
pnpm build
```

For development, `pnpm dev` serves port 5173 and proxies API/WebSocket traffic to port 8000. If the pnpm shim is unavailable, the installed local tools can be run with `node_modules/.bin/tsc.cmd -b` and `node_modules/.bin/vite.cmd build`.

## Tencent configuration

Copy `backend/.env.example` to `backend/.env`, fill in the organizer-supplied endpoint, API key and tool-capable model, then start with:

```powershell
.venv\Scripts\python.exe -m uvicorn app:app --env-file .env --host 0.0.0.0 --port 8000
```

`TENCENT_API_BASE` accepts a compatible `/v1` base or complete `/chat/completions` URL and requires HTTPS. No key enters the frontend or audit export. The adapter uses native function tools. Compatibility and billing must be verified with the actual supplied model. Optional input/output prices per million tokens enable an inference-cost estimate in the configured currency. Missing usage is flagged as incomplete; prices and CO₂ savings are never fabricated.

Without credentials, the UI says **unconfigured**. Calculated proposals remain available as **manual policy previews**, with a distinct approval label. Templates are not represented as live AI. Each incident permits at most five inference calls including failures/replans, two field requests, and 650 reserved output tokens per call. Normal traffic and the persistence timer use zero calls. Photos are stored for operator review; vision inference is not implemented or claimed.

## Two-phone demonstration

Use one shared **HTTPS origin** reachable by all three devices; HTTP localhost works only on the laptop. A phone's localhost is the phone itself. Browser GPS/camera permissions and actual 5G transport require device testing. The application labels network claims conservatively; the header measures browser-to-service WebSocket RTT, not radio latency.

1. Laptop: select **Obstruction** in Demo controls. V17 stops at replay second 5; confirmation follows 12 seconds of persistence. The detector sees raw tracks and sensor observations, never the scenario label.
2. Inspect Route B's crossing rejection and Route C's calculated impact. If Tencent is configured, inspect the model-selected evidence and comparison tools before its proposal. Otherwise demonstrate the explicitly labelled manual fallback.
3. Change crossing C to 10, or close a route. Old approvals/tasks become superseded. The next feasible proposal changes; when both diversions fail, it requests marshal/approach control. Return crossing C to 0 for a fresh proposal.
4. Laptop: approve the current version. Field officer at `/field`: receive the task, acknowledge, then mark arrival. A clearance attempt while occupied is rejected by the API.
5. Laptop: switch **Obstacle removed** on. With fresh consistent observations, wait at least five seconds. the field officer confirms clearance. Closure and task history persist after reload.
6. Evidence branch: select **Stale data**. Field officer at `/field` receives a real request. Submit an attributed current observation, optionally with a JPEG/PNG photo (5 MB maximum). Unknown/conflicting answers hold the response. A field observation expires after 15 seconds; it is not permanent proof. If conditions subsequently invalidate an executed task, a fresh inspection plan can be approved once vacancy is observed.
7. Export the audit JSON. Inspect observation IDs, timestamps, policy/plan versions, tool activity, usage and task receipts. The Checks tab runs 21 isolated synthetic regression cases without changing the active incident or calling an LLM.

Crossing inputs, route closures, camera freshness, sensor disagreement and pause are judge-controlled raw inputs. Pausing replay does not freeze wall-clock evidence age. Route colours reflect the current calculated feasibility. Scene vehicles use a shared 1.1-second playback buffer to interpolate steadily between canonical observed positions. Playback freezes at the final observation when updates stop; there is no velocity extrapolation or independent traffic simulation.

## Public context and sustainability

The Context tab fetches cached MET Malaysia regional forecast/warning records from data.gov.my. Fetch errors, unmatched coverage and uncertain validity remain visible. Context does not establish road closure or override local safety checks. JPS is explicitly disabled/unverified until station mapping, units, thresholds, coverage and licensing are validated. No live public-feed success was verified in the development environment.

The response comparison uses the same starting queue, arrivals and 60-second horizon for baseline and alternatives. It reports simulated idle vehicle-minutes, residual queue and extra vehicle-km, with a stated 30-second marshal-clearance assumption. It is an uncalibrated fluid-queue model, not a measured city impact or carbon result. Phone screens lazy-load without the 3D command bundle.

## Verify

From `ushield/backend`:

```powershell
.venv\Scripts\python.exe -m unittest discover -s tests -v
.venv\Scripts\python.exe -m evaluation.replay_suite
# Optional live localhost smoke test; starts/resets replay, requires the running development server:
.venv\Scripts\python.exe tests/api_smoke.py
```

The live smoke test uses the operator access code from the default database and one operator-issued field session and leaves a normal replay running. It does not call Tencent. Provider orchestration tests use an explicitly fake test provider; they verify the real tool loop, not external inference quality. Run TypeScript checking and Vite production build from the frontend directory.

Latest SERA verification: **52 backend tests passed**, including actual model-tool orchestration with a fake test provider, conditional evidence verification, completed hospital clearance and ASGI role boundaries. TypeScript and production build passed. This does not validate live Tencent inference, browser layout or physical phones. The production build retains a large 3D chunk warning; the field screen loads separately from the command scene.

## Persistence and scope

SQLite WAL stores observations, transitions, sessions, model usage, snapshots and evaluation results under `backend/data` (configurable with `USHIELD_DATA_DIR`). Photos are stored under that directory with generated IDs and authenticated access. Data is local and has no automatic retention cleanup yet; avoid personal imagery in demos. Pairing-code environment overrides apply on startup. This is a single-worker prototype; run one uvicorn worker against one database.

Completed core: observation-only analytics; separate hazard/evidence/response states; persistent bounded tools; versioned/rechecked approval; idempotent task assignment; acknowledgement/arrival/corroborated clearance; field requests/photos; public-context health; usage/audit export; synthetic regression checks.

Still requiring external validation: a successful call against the provided Tencent model, provider-specific total-token ceilings after measurement, hosted HTTPS, both physical phones and 5G measurements, calibrated route capacities/emissions, independent traffic validation, all three planned experimental baselines, optional vision/JPS integration and three full stage rehearsals. The configurable UI models two schematic diversion paths; it is not a live routing engine or production signal controller.

The full target and remaining validation are recorded in `../../U_SHIELD_v3_Build_Reference.md` and `implementation-plan.json`.


## Coordinated response replay

Select `hospital_response` (Hospital Response) in Demo controls. Raw tracks now reflect approved response actions: no diversion until sufficient evidence verification, operator approval, marshal acknowledgement and arrival; no recovery until the field officer starts it; no ambulance entry until human clearance and a clear approach. The recovery car moves to the permitted bay and the detector checks newly emitted positions. Changed route constraints hold traffic without rewriting committed routes. All responders, traffic and cones are simulated; no emergency service is contacted.

The server implementation is `response_demo.py`, controlled through `Engine.response_controls()` and versioned task actions. It does not provide expected labels to analytics or the model. Fresh primary camera frames supersede older point-in-time field snapshots; contemporaneous disagreements and stale required sources still hold the response. Mandatory security waiting is a zero-model path.

Additional live test (resets the active demo):

```powershell
.venv\Scripts\python.exe tests/hospital_api_smoke.py
```

Frontend checks (verified locally with Node 26.13, which supports direct TypeScript execution):

```powershell
node --test --test-isolation=none tests/labelPlacement.test.ts tests/vehiclePlayback.test.ts
```

The local API sequence through ambulance arrival passed. Native browser visual inspection was unavailable in this environment; the actual field-phone/Tencent/5G stage rehearsal remains outstanding.

### SERA and conditional verification

`sera.py` derives public AI-copilot status from actual activity and the current versioned proposal. `Engine.snapshot()` exposes `sera` and agent identity; model-origin recommendations require a completed `propose_response` tool record for AI attribution. `verification` explains whether fresh agreeing camera/radar evidence or a current consistent field report supports the response. Missing evidence triggers field requests; there is no mandatory hospital-report wait when sensors suffice. The model workflow runs automatically for confirmed incidents, with existing budgets and revision checks. Physical authorization remains with the operator; closure requires an officer and fresh vacancy evidence.

### Incident camera and mock QoD

`IncidentCamera.tsx` captures the existing WebGL canvas through `captureStream(15)` in a native dialog. It changes to a closer camera angle and restores the previous focus on close. Tracks are stopped on cleanup. This feed is local simulation, not a remote media service. `priority.py` provides an explicitly mocked per-incident QoD session lifecycle; operator-only retry and availability controls never affect actual networking. `NetworkEvidencePanel.tsx` uploads real bounded clips using `/api/evidence/clips`, records client timing through the receipt endpoint, and plays authenticated blob downloads. Ledger records include hash, size, unverified transport label, unknown capture time and run/incident correlation. Uploads that span a replay reset are rejected. Clip metadata, not video pixels, is available to SERA.

52 backend checks plus TypeScript and production build passed. Automated browser review remains blocked by the unavailable browser access host; local MediaStream playback and physical 4G/5G comparisons still need rehearsal.
