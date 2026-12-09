# UShield: AI and 5G workflows

Updated: 9 December 2026

## What this document covers

UShield has two proposed operational flows: speeding enforcement and incident response with recovery. This document explains the intended architecture and compares it with the code currently in this repository.

**Current status: the main command-centre experience is a browser simulation. Its speeding, collision, fire, priority, agency handoffs, and responder movements are scripted. A separate backend contains an optional model-driven investigation workflow for protected-access obstructions. The main demo does not run that backend agent.**

The diagrams below describe the proposed system unless marked “current implementation.” Dashed agency connections require authorised integrations; they are simulated in the demo.

## 1. System overview

```mermaid
flowchart TD
    Camera[Roadside cameras] --> Edge[Edge gateway and vision processing]
    Sensors[Radar / thermal / facility alarms] --> Edge
    Edge -->|Event metadata and relevant clips over 5G| Platform[UShield incident platform]
    Platform --> Agent[AI investigation and response planning]
    Agent --> Checks[Evidence checks and authorised decisions]
    Checks -.-> JPJ[JPJ enforcement integration]
    Checks -.-> Emergency[NG MERS 999 coordination]
    Emergency --> Teams[Agency dispatch and response teams]
    Teams -->|Location and field updates over mobile network| Platform
    Platform --> Recovery[Verify recovery and close case]
```

### What each part does

| Part | Responsibility |
| --- | --- |
| Camera and sensors | Observe the physical scene and provide timestamped measurements. |
| Edge gateway | Run local detection, retain a rolling video buffer, associate sensor readings, and upload relevant events. |
| AI models | Detect objects, track vehicles, read plates with OCR, or detect smoke/fire using suitable trained models. |
| Investigation agent | Retrieve evidence, resolve gaps, consult tools, recommend priorities and resources, and prepare handoff packages. |
| Deterministic controls | Check freshness, confidence, duplicates, permissions and required evidence before actions. |
| 5G connection | Carry observations, video, notifications and responder updates between endpoints. |
| Agency systems and responders | Accept cases through approved channels, make operational decisions, dispatch teams and confirm outcomes. |

A camera can connect through a 5G router; it does not need a built-in 5G modem. Facility sensors can use wired or local wireless connections to the same gateway. 5G transports data; it does not itself detect a collision or determine priority.

## 2. Speeding workflow

```mermaid
flowchart TD
    Observe[Camera observes vehicle] --> Track[Detect and maintain vehicle track]
    Track --> Measure[Associate calibrated speed measurement]
    Track --> Plate[Locate plate and run OCR]
    Measure --> Check{Evidence sufficient and consistent?}
    Plate --> Check
    Check -->|No| Review[Collect more evidence or request review]
    Check -->|Yes| Package[Create evidence package]
    Package --> Upload[Upload through secure 5G connection]
    Upload -.-> JPJ[Authorised JPJ processing]
    JPJ --> Outcome[Receive acknowledgement and enforcement outcome]
    Outcome --> Monitor[Track case and continued dangerous behaviour]
```

### Detection and measurement

- **Camera:** records the vehicle and supporting images.
- **YOLO detector plus tracker:** identifies vehicles and associates the same vehicle across frames. YOLO alone does not read plates or measure enforcement-grade speed.
- **Speed source:** a prototype can use calibrated video geometry and elapsed time. An operational enforcement deployment needs approved, calibrated measurement equipment and procedures; radar paired with a camera is one approach.
- **Plate recognition:** a plate detector crops the plate; OCR reads the characters. Multiple frames help identify inconsistent readings.
- **GPS:** optional telemetry from cooperating vehicles or fleet devices. It cannot be assumed available from every road user. A fixed camera's position can be surveyed and stored in its device configuration.

### Evidence package

Include case ID, vehicle track ID, plate candidates and confidence, images, video reference, measurement source, device ID, calibration reference, timestamp, location, applicable speed limit, measured or estimated speed, and evidence integrity references.

Check that the plate and measurement belong to the same vehicle. Preserve unknown values rather than inventing a confident reading. A plate links to a vehicle; it does not verify the driver or occupants.

### What AI does

The vision pipeline extracts observations. The agent retrieves missing evidence, checks consistency, explains why the case is actionable or needs review, and prepares the submission. It must not invent owner details or decide that a simulation is an official summons.

The proposed JPJ adapter sends evidence through an authorised interface and records acknowledgement, rejection, retry and outcome. The demo currently creates a local reference instead.

### Follow-up

Monitor whether dangerous driving continues and surface relevant operator alerts. Track submission status and the agency's outcome. This flow normally ends with case follow-up rather than physical recovery.

## 3. Incident detection, coordination and recovery

```mermaid
flowchart TD
    Inputs[Camera observations and supporting sensors] --> Candidate[Create incident candidate]
    Candidate --> Verify[Check persistence, freshness and corroboration]
    Verify --> Confirm{Enough evidence to confirm?}
    Confirm -->|No| Investigate[Retrieve another view or request field report]
    Investigate --> Verify
    Confirm -->|Yes| Classify[Classify incident and explain uncertainty]
    Classify --> Prioritise[Assess urgency and required capabilities]
    Prioritise --> Plan[Check available teams, routes and hospitals]
    Plan -.-> Handoff[Authorised NG MERS 999 handoff]
    Handoff --> Ack[Record receipt and agency acceptance]
    Ack --> Dispatch[Agency dispatches appropriate responders]
    Dispatch --> Arrive[Track travel and arrival]
    Arrive --> Work[Rescue, isolation, treatment and clearance]
    Work --> Recovery{Fresh observations and responder confirmation?}
    Recovery -->|No| Work
    Recovery -->|Yes| Close[Authorised reopening and final report]
```

### Road collision

Primary observations could include converging tracks, apparent impact, abrupt stopping, and persistent lane obstruction. Supporting evidence may come from a second camera, radar, a connected-vehicle crash alert where available, or a public/field report.

A stopped car or converging tracks alone do not establish a collision. Injury count and medical severity cannot be reliably inferred from a vehicle count. Keep these uncertain until assessed by responders.

Possible response: ambulance assessment, PDRM traffic control, towing and, where needed, JBPM specialist rescue. Hospital selection should consider travel time, capability and current availability, not distance alone.

### Electrical substation fire

Use a suitable smoke/flame detector, ideally corroborated by thermal, smoke/heat alarms, or facility information. Standard COCO vehicle-detection weights do not provide a fire detector automatically.

Possible response: JBPM, TNB technical coordination, perimeter control and EMS standby. Electrical isolation and safe access require confirmation by the responsible personnel. Smoke does not establish occupancy, injuries or the cause of the fire.

Our fictional substation scene is inspired by the Pantai PMU fire of 8 December 2026. It is not a reconstruction of that incident, its location, casualties or response.

### How to prioritise two incidents

Use evidence about immediate danger to people, escalation potential, access restrictions, time sensitivity, required capabilities and evidence uncertainty. Record the reason and reevaluate when new information arrives.

For the current demo, the collision is assigned priority 2 and the electrical fire priority 1. These values are hard-coded. The demo does not compute a general priority score or optimise competing resources.

In a proposed operational system, a collision with confirmed trapped or critically injured people could outrank a contained fire. Resource assignment should run in parallel: sending a fire engine to a fire should not automatically delay a separate available ambulance for the collision. An unavailable specialist resource must produce an escalation or alternative plan, not a false dispatch confirmation.

## 4. Agentic workflow and NG MERS 999

An agent is useful when it performs inspectable tool actions rather than only writing an explanation.

| Proposed tool | Purpose |
| --- | --- |
| Read observations | Retrieve current sensor data, provenance and missing information. |
| Retrieve evidence | Request the relevant clip, alternate camera or facility alarm. |
| Request verification | Ask an operator, facility contact or responder to resolve uncertainty. |
| Assess incident | Produce structured classification, supporting evidence and unresolved questions. |
| Check resources and routes | Query availability, capabilities, closures and hospital suitability. |
| Prepare handoff | Build the agency-specific incident package. |
| Send approved handoff | Use an authorised integration and retain the external acknowledgement. |
| Monitor recovery | Read field updates and request closure checks. |

NG MERS 999 is Malaysia's emergency coordination system connecting agencies including PDRM, JBPM and KKM. UShield would provide an upstream incident package through an agreed integration; emergency dispatchers and agency systems retain their operational roles.

A handoff should include case ID, category, coordinates, access instructions, timestamps, evidence links, observed hazards, uncertainty, recommended priority, requested capabilities and a callback/contact route. Send subsequent updates with the same case ID. Include vehicle plates for collisions where available; include asset details for facility incidents. Share verified identity information only through authorised sources and channels.

Do not interpret “sent” as “accepted” or “dispatched.” Maintain separate states and handle timeouts, retries and duplicate messages. We have not identified or connected an authorised JPJ or NG MERS 999 API in this project.

## 5. What 5G contributes

The proposed transport carries compact event messages, selected clips, responder locations, mobile field reports and command updates. Edge processing can reduce continuous video uploads by sending the relevant evidence on demand.

Record actual delivery, acknowledgement, freshness and measured latency. If connectivity drops, retain local evidence, display stale information, queue safe retries and provide an operational fallback. Network prioritisation or slicing requires an actual operator service and provisioning; showing a 5G badge does not establish either.

The current demo uses no mobile network integration. Its 5G status and network-related effects are simulated.

## 6. Recovery and reporting

| Stage | Road collision | Electrical fire |
| --- | --- | --- |
| Arrival | Responder confirms location and actual conditions. | JBPM/TNB confirm access and hazards. |
| Intervention | Assess casualties, coordinate transport, control traffic and remove vehicles. | Confirm isolation, conduct fire response and maintain perimeter. |
| Clearance | Field team reports lane clear; fresh observations support it. | Responsible teams confirm the hazard is controlled and access can reopen. |
| Reopening | Authorised operator removes diversion when safe. | Authorised reopening follows facility and emergency-team confirmation. |
| Report | Link vehicle plates, observations, verified findings and response history. | Link asset, observed conditions, verified findings and response history. |

The current demo now animates the complete recovery sequence: arrival, intervention, clearance, verification, reopening and closure. Collision vehicles are towed away; fire effects fade; crews work on scene; responders return to base. These stages are timed simulation events, not real sensor or responder verification. The downloadable JSON includes the recovery history and a simulated police reference. A JSON download is not an official police report submission.

## 7. What the current code actually does

### Current implementation

```mermaid
flowchart TD
    UI[Main command centre] --> Demo[Browser DemoEngine]
    Demo --> Motion[Generated vehicles and animated diversions]
    Demo --> Timers[Timed speeding and incident stages]
    Timers --> Fake[Local agency references and scripted priority]
    Timers --> Responders[Animated responder markers]
    Timers --> Export[Downloadable JSON incident package]
    Backend[Separate FastAPI backend] --> Engine[Obstruction evidence and policy engine]
    Engine --> Agent[Optional Tencent tool-calling agent]
    Agent --> Approval[Human approval and field task workflow]
    Approval --> Storage[SQLite history and field updates]
```

There is no connection from the browser DemoEngine to the backend agent in this diagram because that connection is not implemented. The main command-centre route now always opens the demo; field routes remain separate. The old live-mode URL switch has been removed.

| Capability | Current status | Evidence in source |
| --- | --- | --- |
| Normal traffic and moving vehicles | Implemented simulation | `frontend/src/demoData.ts`, `JunctionScene.tsx`, `vehiclePlayback.ts` |
| Timed speeding sequence | Implemented simulation; generated speed and plate | `demoData.ts`, `SpeedingDemoStage.tsx` |
| Camera plate capture | Illustrated SVG evidence; no real image recognition | `demoData.ts` |
| Actual YOLO, OCR, radar or camera ingestion for these demo flows | Not implemented | Demo creates observations locally; backend requirements contain no vision stack |
| Staggered collision and fire | Implemented simulation; second incident after eight seconds | `DemoEngine.triggerMultiAccident()` and `tick()` |
| Incident classification and priority | Scripted labels and explanations | `analyzeAccident()` and fire setup in `tick()` |
| Real multi-incident agent reasoning | Not connected to these demo cases | Browser demo does not invoke backend workflow |
| Traffic diversion | Animated predefined paths | `demoDiversions.ts`, `IncidentDemoScene.tsx` |
| Team assignment and travel | Local allocation and compressed animation; no real dispatch/ETA feed | `demoData.ts`, `IncidentDemoScene.tsx` |
| JPJ / NG MERS 999 / PDRM integration | Local simulated references and status transitions | `generateSummon()`, `triggerMERS999()`, `MultiIncidentDemo.tsx` |
| Hospital availability | Static sample data; not a hospital feed | `HOSPITALS` in `demoData.ts` |
| Incident report | Browser JSON download; not an agency submission | `MultiIncidentDemo.tsx` |
| Recovery and closure | End-to-end timed simulation implemented; physical verification remains unimplemented | Recovery phases in `demoData.ts`, `MultiIncidentDemo.tsx`, `IncidentDemoScene.tsx` |
| Real model tool calling | Implemented separately for protected-access obstruction investigation; requires provider configuration | `backend/agent/workflow.py`, `backend/providers/tencent.py` |
| Backend policy, approval and field task processing | Implemented separately; current running deployment not verified by this document | `backend/incidents.py`, `backend/app.py`, `backend/storage.py` |
| Actual 5G device/operator integration | Not implemented | Demo link state is generated; backend network priority is explicitly simulated |

The backend agent has tools to read evidence, compare responses, read context, request field observations, propose a response, or hold for review. Its instructions prohibit it from approving, dispatching or marking clearance. It has a five-inference-call incident budget. It only runs when the provider is configured and backend incident conditions warrant it. This is real agent infrastructure, but it is not proof that the current browser demo is using a model.

This assessment comes from reading source code. It does not establish that a provider is configured, that a physical device is connected, or that the latest scene works visually in a running browser.

## 8. Recommended next implementation steps

1. Add one real traffic-video input and YOLO vehicle detection/tracking. Show actual model outputs and measured inference time.
2. Add a calibrated speed-estimation pipeline and a separate plate detector/OCR. Preserve uncertainty and evidence provenance.
3. Define a shared observation contract and connect real detections to the incident engine instead of advancing by timers.
4. Extend the backend agent from obstruction investigation to collision/fire evidence gathering and resource recommendations.
5. Add an appropriate fire/smoke model and supporting sensor inputs. Test false alarms and conflicting observations.
6. Build agency adapters with explicit simulated and authorised modes, acknowledgements, retries and duplicate protection.
7. Add responder-confirmed recovery stages and authorised reopening before claiming an end-to-end response workflow.
8. Connect physical gateways/mobile clients over a real 5G connection and report measured transport performance.

For presentations today, describe UShield as a **simulated urban-safety workflow with animated coordination**, backed by a separate prototype agent workflow. Do not claim that the animated demo is running YOLO or sending real agency notifications.

## Sources

- [Ultralytics YOLO26 models](https://docs.ultralytics.com/models/yolo26): model family and supported tasks.
- [Ultralytics speed estimation](https://docs.ultralytics.com/guides/speed-estimation/): tracking, timing and scale calibration; speed is an estimate.
- [Ultralytics COCO classes](https://docs.ultralytics.com/datasets/detect/coco): classes available in standard pretrained detection weights.
- [JPJ AwAS explanation](https://www.jpj.gov.my/pusat-media-3/soalan-lazim/soalan-lazim-awas/): detection, evidence transfer and enforcement processing.
- [JPJ camera upgrade statement](https://www.jpj.gov.my/wp-content/uploads/2024/08/PR-PENGGANTIAN-KAMERA-AwAS.pdf): ANPR camera upgrades.
- [Malaysia government NG MERS 999 overview](https://www.malaysia.gov.my/en/topics/mers-999-emergency-line): functions and connected emergency agencies.
- [Joint KKM, Communications Ministry and TM statement](https://www1.tm.com.my/news/kenyataan_bersama_ng_mers_999): nearest-available response and multimedia communication context.
- [TNB Pantai PMU statement, 8 December 2026](https://www.tnb.com.my/assets/press_releases/20261208_34bi.pdf): real event inspiring the fictional fire scenario.

## Demo recovery timing

Times below are relative to each incident detection. The fire starts eight seconds after the collision.

| Elapsed time | Animated milestone |
| --- | --- |
| 35 seconds | Responders on scene |
| 40 seconds | EMS transfer / simulated isolation and fire suppression |
| 50 seconds | Towing / fire effects diminish |
| 60 seconds | Collision vehicles removed; simulated clearance checks |
| 68 seconds | Road or perimeter reopens; no new collision diversions |
| 75 seconds | Case closes once; recovery log saved |
| 85 seconds | Responders available again after return |

Both cases close about 83 seconds after starting the sequence. Cars already diverted finish their paths before rejoining normal traffic. All timing is compressed for presentation.
