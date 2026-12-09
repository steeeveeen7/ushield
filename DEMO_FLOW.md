# U-SHIELD: Simple Demo Flow

We help site security and traffic teams protect a hospital entrance. Traffic and sensor inputs are simulated.

## How monitoring works

The **Python/FastAPI backend** checks timestamped observations for every vehicle in the feed. The **React/Three.js scene** displays those same vehicle positions; the animation itself does not make detection decisions.

| Input used now | What it tells us |
| --- | --- |
| Simulated camera-track events | Each vehicle's ID, position, direction and reported speed. No actual video is processed yet. |
| Configured site zones | Where protected access, allowed stopping areas and diversion routes are located. |
| Simulated radar events | An additional access-occupancy and movement signal. Both camera and radar inputs are synthetic. |
| Simulated signal and crossing events | Signal phase, whether queues clear during observed green cycles, and pedestrian counts for diversion checks. |
| Observation timestamps | Whether evidence is recent enough to use. |
| Field Officer screen | A real human observation, optional photo, task acknowledgement and clearance confirmation. |

The backend checks zone occupancy, continuous stopped duration, speed limits, queues and source consistency. Ordinary monitoring uses rules; it does not call an AI model for every frame. The reference approach speed is learned from clear-access, queue-free observations during green.

**For a real deployment:** roadside camera video would first pass through a vehicle detector and tracker. Calibrated road geometry and timestamps would turn image movement into positions and speed estimates. These observations could then enter our backend, alongside available roadside sensors. That camera-processing integration is proposed, not built. Photos submitted by the officer are stored for review, not automatically analysed.

**5G's role:** carry roadside observations, requested evidence and field updates. A mock QoD adapter demonstrates requesting incident-specific priority; it does not provision or accelerate a real link. Actual clip uploads record bytes and application upload time. Connection labels are self-reported; a real 4G/5G comparison must be performed and documented.

## 1. Normal traffic

Vehicles move through the site. The system monitors all visible vehicles, approach speed, queues, signal phases and observation timestamps.

Brief stops outside protected access, such as a red-light wait, do not count as an access obstruction. No AI calls are needed for routine monitoring.

About 10 seconds into Normal, one car automatically accelerates once. A speed alert appears after one second above the configured **10 km/h** demo-site limit (recorded speed about **13.7 km/h**). The car turns red; the highlight remains for 10 seconds after it slows. Select the compact side alert to see timestamped evidence and its actual current status. The recorded alert remains available. This is a rules-based speed detection, separate from the obstruction workflow. Restart Normal to replay it.

## 2. One obstruction

For our selected safety issue, a vehicle remains stopped in the designated hospital entrance lane, obstructing critical access. Cars begin queuing behind it. A queue supports the assessment; it is not required to detect a blockage. This is one permitted challenge scenario, not a requirement to detect every stopped vehicle.

| Classification | Meaning |
| --- | --- |
| Monitoring | No persistent protected-access obstruction detected. |
| Checking | A vehicle has remained stationary in protected access for at least 3 seconds. |
| Confirmed obstruction | The stop persists for at least 12 seconds and occupancy evidence is sufficient. |
| Needs verification | Evidence for a suspected incident is missing, stale or conflicting. |
| Access restored | Fresh, consistent vacancy evidence lasts at least 5 seconds and the field officer confirms clearance. |

Stationary means below **0.5 m/s**. These thresholds are demo settings. A red signal does not excuse blocking protected access.

## 3. System rules and SERA

**System rules — works now without AI:** Calculate location, stopped duration, queues and freshness. Raise an alert and calculate response options using route and crossing checks. The operator reviews and approves a manual response. Insufficient corroboration requires a current field report before approval.

**SERA — when an AI model is connected:** Uses the same observations and safety checks to investigate the incident, compare options, request missing evidence and recommend a response with reasons. Fresh, consistent camera and radar evidence can avoid a redundant field report. SERA's recommendation still needs operator authorization for physical traffic control.

Current demo status: **SERA is not connected.** Its live AI decision flow is implemented but has not been validated with Tencent. Rule-based results are labelled **system rules assessment**.

When connected, SERA uses a **Tencent-compatible model API with bounded tool calling** to read evidence, compare calculated responses and request missing information. It recommends actions; it does not directly detect vehicles from video or authorize physical traffic movement.

## 4. Presentation sequence

1. Select **Normal**: show baseline traffic, then the automatic speeding event and its evidence.
2. Select **Hospital Response**: a vehicle obstructs protected access. Click the car to open **Incident camera**, a live local view of the simulated scene. Inspect timestamps and stopped duration.
3. Show the automatically requested **mock priority session**. It is simulated, not a real network grant. Optionally upload a recorded clip and show actual application upload timing. Close the camera and review the system assessment or SERA recommendation. Submit a field report only if requested, then approve the response as operator.
4. In **Field Officer**, acknowledge the task and mark arrival. New arrivals divert; cars already past the junction wait.
5. Select **Simulate vehicle recovery**. Wait for fresh vacancy evidence, then confirm clearance. Waiting traffic clears and the ambulance enters when the approach is safe.

The reports, approvals and task actions are real app interactions. Vehicle recovery and traffic movement remain simulated.

## One sentence for judges

“We simulate the observations a roadside camera and sensor system would provide, detect hazards using location, speed, duration and freshness checks, and use SERA when connected to investigate uncertainty and recommend a response for human authorization.”
