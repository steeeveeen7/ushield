# U-SHIELD — Urban Mobility & Safety Copilot

U-SHIELD helps city operators notice when vehicles block important access routes, check what is happening, compare possible responses, and coordinate field teams.

The current prototype uses a **simulated hospital entrance** to demonstrate this urban mobility workflow. One person uses the **Command Centre** on a laptop. One field officer can use a phone to submit observations and carry out an approved task. The same field screen is also available from the laptop sidebar.

**The goal:** keep important access routes usable, reduce unnecessary waiting, and help operators respond without moving risk to pedestrians.

## How it works

**Watch traffic → Check the obstruction → Compare responses → Get human approval → Send a task → Confirm the lane is clear**

The AI can investigate and suggest a response. The command operator approves it, and the field marshal confirms clearance on site.

## Main features

- **3D traffic scene:** moving vehicles and colour-coded tags, with a hospital, emergency entrance and ambulance bay as the current demo setting.
- **Traffic monitoring:** vehicle speed, stopped time, queue length and how recently information arrived. “Spillback” means a traffic queue extending back along the road.
- **Incident checks:** distinguishes a protected-lane obstruction from an ordinary red-light stop or a stop in an allowed area.
- **SERA · AI copilot:** Safety Evidence & Response Assistant investigates evidence, compares checked response options and requests a field observation when information is missing. Its notifications identify actual model actions; rule assessments remain labelled system rules.
- **Response comparison:** explains why a route is accepted or rejected and estimates waiting traffic and extra travel.
- **Human approval:** only the current, checked plan can be approved. Changed conditions can cancel an old instruction.
- **One field workflow:** a field officer submits observations/photos, receives approved tasks, acknowledges arrival and confirms clearance in one screen.
- **Shared updates and history:** the laptop and phones see the same incident. Reports, approvals and task progress are saved.
- **Resource tracking:** shows AI calls and reported token usage. Normal monitoring uses no AI calls; each incident allows up to five calls.
- **Weather context:** can request regional MET Malaysia weather information and shows when it is unavailable.

## What does it check?

| Check | In plain language |
| --- | --- |
| Location | Is a stopped vehicle inside the protected access area, such as the hospital entrance in this demo? |
| Stopped time | Has it stayed there long enough to investigate and confirm a problem? |
| Information age | Are observations recent enough to use? |
| Conflicting reports | Do the available observations disagree? If so, hold the response and investigate. |
| Signal and queue | Are vehicles waiting at a red light, and are queues clearing during green phases? These help explain the situation. |
| Allowed stopping area | Is the stop in a permitted area? Permission elsewhere does not excuse blocking emergency access. |
| Diversion route | Is the route open, is pedestrian activity within the demo limit, and can the route take more traffic? |
| Approval | Is the operator approving the latest plan using current information? |
| Task progress | Has the marshal acknowledged the instruction and marked arrival? Repeated requests do not create duplicate tasks. |
| Clearance | Has the lane been observed clear for at least five seconds, with fresh, consistent information and marshal confirmation? |

In this demo, investigation starts after **3 seconds** of a persistent stop. Confirmation requires **12 seconds** and sufficient evidence. A diversion crossing allows at most **4 pedestrians** in the configured count. These are prototype settings, not approved road-safety standards. An obstruction can be confirmed even without a queue or failed green lights.

## Tech stack

| Part | Technology | What it does |
| --- | --- | --- |
| Website | React, TypeScript and Vite | Builds the screens and controls |
| 3D scene | Three.js, React Three Fiber and Drei | Displays the demo district, streets, vehicles and tags |
| Design | CSS and Lucide icons | Provides the dark theme and interface icons |
| Server | Python and FastAPI | Runs detection, safety checks, approvals and tasks |
| Live updates | WebSockets | Keeps connected screens up to date |
| Saved data | SQLite and local photo storage | Remembers observations, reports and progress |
| AI | Tencent-compatible API | Lets the agent investigate and suggest responses when configured |
| Public information | MET Malaysia through data.gov.my | Provides optional regional weather context |

## Run it on a laptop

These instructions are for **Windows PowerShell**.

### 1. Install the tools once

You need **Python 3.10 or newer**, **Node.js 22.12 or newer**, and **pnpm 10**.

If Python and Node.js are already installed, install pnpm with:

```powershell
npm install --global pnpm@10.12.1
```

### 2. Set up and start the project

Open PowerShell inside the **ushield** folder, which contains `backend` and `frontend`. Run these commands in order:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt

cd ../frontend
pnpm install
pnpm build

cd ../backend
.\.venv\Scripts\python.exe -m uvicorn app:app --host 0.0.0.0 --port 8000
```

Keep this window open. Open **http://localhost:8000** in the laptop browser.

### 3. Start it again next time

Open PowerShell inside **ushield**, then run:

```powershell
cd backend
.\.venv\Scripts\python.exe -m uvicorn app:app --host 0.0.0.0 --port 8000
```

Press **Ctrl+C** in that window when you want to stop the server.

## Open command centre and the field workspace

### Command laptop

1. Open **http://localhost:8000**.
2. Enter the **operator access code** printed in the server terminal and select **Open command centre**.
3. Use **Field officer** in the left sidebar to submit observations and follow tasks on the same laptop. You do not need a phone for a walkthrough on one screen.

### Optional field phone

There is one combined **Field Officer** screen; no separate phone roles or pairing codes.

1. Open command centre using an address reachable by the phone. On shared Wi-Fi this can be `http://192.168.1.25:8000`, replacing the example with the laptop's IPv4 address. For mobile data use your team's publicly reachable HTTPS address.
2. In settings, open **Field access & audit export** and select **Create field access link**.
3. Copy the link to the assigned officer and open it on the phone. It opens **/field** directly and stores the session in that tab. The access token is removed from the visible URL after loading.
4. Submit requested observations and optional photos from this screen. After command approves a response, acknowledge the task, mark arrival and confirm clearance from the same screen.

Field links grant evidence/task access for **24 hours**; they do not grant operator approval or demo controls. Share only with the assigned officer. A `localhost` link works on the laptop only: create the link from the shared address when using another device. Older `/edge` and `/marshal` addresses both open the combined field workspace when a session is available.

GPS is optional and approximate. It does not prove lane occupancy. Photos are stored for human review; automatic photo analysis is not enabled. Select **OP** or **FO** to end the current browser session.

## Command screen and incident details

Normal monitoring shows the live simulated site, approach metrics and the learned reference flow. Incident and AI panels stay out of the overview. A detector finding produces an access-alert notification; select **Open incident details** to inspect evidence, compare responses, approve a current plan and follow field progress. **Back to live site** or Escape returns to the map. Switching replay runs returns to the overview automatically. A routine stop does not raise an alert just because its demo was selected.

The settings icon keeps **Field access & audit export** available during normal monitoring. **View monitoring measurements** opens evaluation without requiring an incident.

Average approach speed covers same-direction cars inside the configured approach zone; it excludes opposing traffic and vehicles beyond access. The reference speed uses clear-access, queue-free observations during green in the current run. The cycle count reports completed observed greens and how many ended with no queue; missing data is not treated as clear traffic. These are synthetic observations, not a calibrated road baseline.

Incident details include a timestamped telemetry record rather than an invented camera snapshot. The measurements panel separates stationary-onset-to-confirmation delay from processing time and can run the synthetic evaluation to show false alarms with run counts. These results are not field accuracy or operator-usability validation.

## Automatic speed event in Normal

Start **Normal** to show routine traffic first. At about 10 seconds, one opposing-lane car accelerates from 5.4 km/h to about 13.7 km/h for two seconds. The simulated slow-site speed limit is 10 km/h. A rules-based alert requires at least one second of consecutive above-limit observations. The car visibly moves faster using the same reported positions; after slowing, its timestamped alert remains available for review. The speeding car turns red while above the limit. A compact side alert shows its recorded speed, limit, vehicle and time; select it for full evidence. Once the car slows, its colour returns to normal and the card says Speed event recorded. No floating speed label covers the scene. No obstruction/diversion task is created and this alert is not attributed to SERA. Restart Normal to replay the event. Other demo feeds retain their obstruction-focused speed conventions and do not enable this speed detector.

## Try the coordinated 3D response

Choose **Hospital Response** in the laptop's **Demo controls**. The hospital is the setting for this urban-mobility demonstration.

1. **Detect:** V17 stops across protected access. A queue forms upstream and an ambulance arrives at a staging point. Wait about **17 seconds** for confirmation.
2. **SERA investigates:** when connected, SERA reviews evidence and compares responses automatically. Fresh, consistent camera and radar evidence does not require a redundant field report. If observations are missing, stale or conflicting, the field screen receives a verification request; submit a current note or optional photo before approval.
3. **Command approves — laptop:** inspect the route checks and approve the current plan. Without Tencent configured, the screen says **SERA unavailable · system rules assessment**; review and approve the manual response explicitly.
4. **Field officer responds:** select **Acknowledge instruction**. The simulated marshal walks to the west control point. When arrival is available, select **Mark arrival on site**.
5. **Control traffic:** four initial cars approach and queue closely behind V17. Once the marshal is on site, cones appear and up to three new upstream arrivals use the approved diversion. Cars already past the junction remain stopped until verified clearance; they never reverse to reach a diversion. The demo has at most seven queued/approaching cars, plus V17 and the ambulance. An unapproved or rejected route cannot start moving traffic. If neither diversion passes, the marshal holds approaching vehicles.
6. **Recover V17 — field screen:** select **Simulate vehicle recovery**. V17 leaves the traffic lane into the recovery strip, then moves to the permitted recovery bay without reversing through the waiting cars. This is an explicit simulated field action; the app checks new vehicle observations to determine when the access zone is vacant.
7. **Confirm clearance — field screen:** wait for recovery to finish and at least five seconds of fresh, consistent vacancy evidence. Select **Confirm access clear**.
8. **See the result:** the ambulance waits until the approach is clear, then enters the hospital bay. The response panel shows completion and the timeline retains the steps.

**Try changing conditions:** increase crossing C's count or close its route while traffic control is active. The task becomes superseded, affected traffic holds its position, and the ambulance stays staged. Restore suitable conditions, review a new plan, and acknowledge the replacement task. Cars already on a route retain that route and can continue only when its checks pass; they do not jump to another road.

The smaller scenarios are still available. **Obstruction** supports the original manual **Obstacle removed** switch. **Stale data** tests requests for fresh observations. In **Hospital Response**, vehicle recovery is controlled through the approved field task instead of that switch.

People, vehicles, cones and routes in the scene are simulated. The phone reports, task acknowledgements and operator approvals are working application actions. No real emergency service, vehicle or traffic signal is controlled.

## Incident camera and evidence delivery

In **Hospital Response**, select the obstructing car, its **View camera** label, or **Incident camera** in the map controls. A closer camera-style view opens in a dialog. It is a live local capture of the simulated 3D scene, not real CCTV, computer-vision inference or video delivered over 5G. It shares the detector's input observations and is not independent corroboration. Escape or Close restores the previous map view. Unsupported browsers show an explicit preview-unavailable message; telemetry remains accessible.

An access candidate automatically creates a **simulated 60-second QoD session** for incident evidence. The panel always identifies it as mock provisioning. Operator controls can demonstrate availability, rejection and outage; failed/expired requests can be retried. Closure releases the session. This adapter never changes actual connection throughput, establishes a network slice or claims a real operator grant.

Both command and field screens can upload actual recorded **MP4/WebM clips up to 25 MB**, then play them for human review. Uploads record bytes, content hash, server receive duration and client application upload time. Select a self-reported connection label (unknown, Wi-Fi, 4G or 5G); labels are never treated as verified network measurements. Use the same content hash for repeated manual 4G/5G upload comparisons. Application throughput includes processing overhead and is not a radio-speed benchmark. File signatures are checked, but capture time, visual content and codec support are not verified. The field officer can attach their latest uploaded clip to a report; an upload alone does not verify occupancy or clear the incident. Changing replay runs clears the current transfer ledger, so export the audit before switching.

Real MEC, roadside camera ingestion, YOLO/VLM inference and actual operator QoD integration remain unimplemented.

## SERA decisions and human authorization

SERA is the **Safety Evidence & Response Assistant**, an AI copilot. The backend attributes its public activity to completed model tools: evidence review, response comparison, field requests and response recommendations. A versioned recommendation retains its rationale and evidence references. Conditions changing during inference discard that result; changed route constraints require a revised current response.

System policy checks freshness and consistency independently. A current agreeing camera/radar pair, or a recent consistent attributed field report, supports verification. Missing required evidence triggers a field request. Sensor agreement is not presented as a model decision. Normal monitoring uses no inference.

SERA can investigate, request evidence and recommend. The operator authorizes diversion/recovery tasks, and the officer acknowledges arrival and confirms clearance with fresh vacancy evidence. The UI distinguishes **SERA recommends** from **Operator authorized**. AI unavailability is explicit; no model activity is fabricated.

## Connect SERA — optional

You can run the demo without an AI key. The app will show **unconfigured** and offer clearly labelled, calculated manual previews.

To enable Tencent AI, ask your API administrator for the **API base address**, **API key**, and a **model that supports tool calling**.

1. Copy `backend/.env.example` to `backend/.env`.
2. Fill in `TENCENT_API_BASE`, `TENCENT_API_KEY`, and `TENCENT_MODEL` in that file.
3. Stop the running server. From the `backend` folder, restart it with:

```powershell
.\.venv\Scripts\python.exe -m uvicorn app:app --env-file .env --host 0.0.0.0 --port 8000
```

Keep the API key in this server file. Optional pricing settings let the app estimate AI inference cost; without prices, cost is shown as unknown. Actual compatibility with the supplied Tencent model still needs a live check.

## What is real and what is simulated?

| Part | Current demo |
| --- | --- |
| Hospital, streets, vehicle movements, responders, cones, signals and pedestrian counts | Simulated |
| Route capacities and waiting-time comparisons | Simulated estimates using stated assumptions |
| Phone reports, photo uploads, approvals and task updates | Working application features |
| AI investigation | Live only after a compatible Tencent API is configured |
| Weather | Optional public API request; may be unavailable. It does not prove that a road is closed. |
| Flood/river information from JPS | Not enabled |
| 5G connection | Depends on your device and network; the app does not verify it |

The app compares estimated waiting traffic and extra travel to support more efficient choices. It does not measure fuel or carbon savings. The displayed **UI RTT** is the browser's round-trip communication time with the server, not a measurement of the 5G radio network.

## Quick help

| Problem | What to do |
| --- | --- |
| Laptop page does not open | Keep the server window running and check the address is `http://localhost:8000`. |
| Phone cannot connect | Check the shared address, Wi-Fi connection and firewall access. For mobile data, use the team's public HTTPS address. |
| Pairing fails | Check the selected role and its matching code. After several failed attempts, wait one minute before trying again. |
| No task on field screen | Make sure the laptop operator has approved the current plan. |
| Clearance button is disabled | Acknowledge, mark arrival, and wait for fresh, consistent evidence that the lane has been clear for five seconds. |
| Evidence is stale or conflicting | Provide a fresh observation or restore the simulated source. Do not approve using old information. |
| AI says unconfigured | The demo still works manually. Add the Tencent settings to enable the agent. |
| Recent UI changes are missing | Rebuild the frontend with `pnpm build`, then refresh the browser. |

Reports and progress are saved locally in `backend/data` by default, including uploaded photos. Automatic cleanup is not enabled, so use non-sensitive demo photos.

For developer commands, testing notes and remaining validation work, see the [Developer guide](docs/DEVELOPER_GUIDE.md). For the full project plan, see the [v3 build reference](../U_SHIELD_v3_Build_Reference.md).


## AI and 5G workflow design

[AI and 5G workflows: design, diagrams and current implementation](docs/AI_5G_WORKFLOWS.md).
