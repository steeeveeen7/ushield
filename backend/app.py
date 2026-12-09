"""U-SHIELD API: durable incidents, bounded agent, field coordination and replay inputs."""
from contextlib import asynccontextmanager
import asyncio
import hashlib
import json
import os
from pathlib import Path
import secrets
import time
from typing import Literal

from fastapi import FastAPI, HTTPException, Request, WebSocket, WebSocketDisconnect
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException as StarletteHTTPException

from contracts import Approval, Conditions, EvidenceResponse, ObservationBatch, OperatorLogin, Rejection, StartRequest, TaskAction, Telemetry, UploadReceipt
from incidents import Conflict, Engine, uid
from replay import SCENARIOS
from storage import Store
from providers.tencent import Tencent
from providers.context import fetch_weather
from agent.workflow import Workflow
from evaluation.replay_suite import evaluate
from priority import validate_clip

ROOT = Path(__file__).resolve().parent
DATA = Path(os.getenv('USHIELD_DATA_DIR', str(ROOT / 'data')))
store = Store(DATA / 'ushield.sqlite3')
engine = Engine(store)
lock = asyncio.Lock()
provider = Tencent()
workflow = Workflow(engine, provider, lock)
workers = set()
clients = {}
attempts = {}


def launch(coro):
    task = asyncio.create_task(coro)
    workers.add(task)
    task.add_done_callback(workers.discard)
    return task


async def broadcast():
    payload = json.dumps(engine.snapshot(), allow_nan=False)
    for ws, role in list(clients.items()):
        try:
            await asyncio.wait_for(ws.send_text(payload), .5)
        except Exception:
            clients.pop(ws, None)
            launch(ws.close(code=1013))


async def ticker():
    while True:
        await asyncio.sleep(1)
        async with lock:
            engine.step()
            await broadcast()
        if not workflow.running:
            launch(workflow.run())


@asynccontextmanager
async def lifespan(app):
    print('U-SHIELD command centre ready — opens without an access code.', flush=True)
    timer = asyncio.create_task(ticker())
    yield
    timer.cancel()
    for task in list(workers):
        task.cancel()
    await asyncio.gather(timer, *list(workers), return_exceptions=True)
    store.close()


app = FastAPI(title='U-SHIELD observation and response API', version='3.0', lifespan=lifespan)


@app.middleware('http')
async def access(request: Request, call_next):
    public = request.url.path in {'/api/health', '/api/session/operator'}
    if request.url.path.startswith('/api/') and not public:
        token = request.headers.get('Authorization', '').removeprefix('Bearer ')
        role = store.role(token)
        if not role:
            return JSONResponse({'detail': 'Open an operator session or a field access link to continue'}, status_code=401)
        request.state.role = role
        if request.method != 'GET':
            path = request.url.path
            permitted = role == 'operator' or (role == 'field' and (path in {'/api/telemetry', '/api/attachments'} or path.startswith('/api/requests/') or path.startswith('/api/tasks/') or path.startswith('/api/evidence/clips')))
            if not permitted:
                return JSONResponse({'detail': 'This role cannot perform that action'}, status_code=403)
        if request.url.path in {'/api/session/field', '/api/audit/export'} and role != 'operator':
            return JSONResponse({'detail': 'Operator role required'}, status_code=403)
    response = await call_next(request)
    response.headers['X-Content-Type-Options'] = 'nosniff'
    response.headers['Referrer-Policy'] = 'same-origin'
    if request.url.path.startswith('/api/'):
        response.headers['Cache-Control'] = 'no-store'
    return response


@app.exception_handler(Conflict)
async def conflict(request, exc):
    return JSONResponse({'detail': str(exc)}, status_code=409)


@app.exception_handler(ValueError)
async def invalid(request, exc):
    return JSONResponse({'detail': str(exc)}, status_code=422)


@app.get('/api/health')
def health():
    return {'status': 'ok', 'schema_version': 2, 'agent_configured': provider.configured, 'agent_name': 'SERA', 'agent_role': 'AI copilot'}


@app.post('/api/session/operator')
async def operator_login():
    # The demo command centre opens directly; sessions still identify shared updates.
    return {'token': store.create_session('operator'), 'role': 'operator', 'expires_in_s': 86400}


@app.post('/api/session/field')
def field_access():
    # Operator-granted field access; the shared URL uses a fragment, not a query.
    return {'token': store.create_session('field'), 'role': 'field', 'expires_in_s': 86400}


@app.get('/api/state')
async def state():
    async with lock:
        return engine.snapshot()


@app.websocket('/ws/ui')
async def socket(ws: WebSocket):
    await ws.accept()
    try:
        auth = await asyncio.wait_for(ws.receive_json(), 5)
        role = store.role(str(auth.get('token', '')))
        if not role:
            await ws.close(code=4401)
            return
        clients[ws] = role
        await ws.send_json(engine.snapshot())
        while True:
            message = await ws.receive_json()
            if not store.role(str(auth.get('token', ''))):
                await ws.close(code=4401)
                return
            if message.get('type') == 'ping':
                await ws.send_json({'type': 'pong', 'sent_at': message.get('sent_at')})
    except (WebSocketDisconnect, asyncio.TimeoutError):
        pass
    finally:
        clients.pop(ws, None)


async def changed():
    engine.persist()
    await broadcast()
    return engine.snapshot()


@app.post('/api/scenario/{name}/start')
async def start(name: str, body: StartRequest):
    if name not in SCENARIOS:
        raise HTTPException(404, 'Unknown replay')
    async with lock:
        engine.start(name, body.seed)
        return await changed()


@app.post('/api/demo/conditions')
async def conditions(body: Conditions):
    async with lock:
        engine.conditions(body.model_dump(exclude_none=True))
        return await changed()


@app.post('/api/observations')
async def observations(body: ObservationBatch, request: Request):
    if any(x.source_type not in {'camera_vehicle_tracks', 'signal', 'crossing', 'radar'} for x in body.observations):
        raise HTTPException(422, 'Use attributed field and telemetry endpoints for phone reports')
    async with lock:
        engine.ingest([x.model_dump() for x in body.observations])
        return await changed()


@app.post('/api/agent/run')
async def agent_run():
    launch(workflow.run(force=True))
    return {'scheduled': True, 'configured': provider.configured}


@app.post('/api/incident/{incident_id}/approve')
async def approve(incident_id: str, body: Approval):
    async with lock:
        engine.approve(incident_id, body.model_dump())
        return await changed()


@app.post('/api/incident/{incident_id}/reject')
async def reject(incident_id: str, body: Rejection):
    async with lock:
        p = engine.state.get('proposal')
        if incident_id != engine.state['incident_id'] or not p or p['version'] != body.plan_version or p['status'] != 'current':
            raise Conflict('Proposal is no longer current')
        engine.invalidate('Operator rejected proposal: ' + body.feedback)
        p['status'] = 'rejected'
        engine.state['response']['status'] = 'held'
        engine.state['agent']['status'] = 'held'
        engine.state['agent']['last_decision_key'] = workflow.key()
        engine.event('OPERATOR_FEEDBACK', body.feedback)
        return await changed()


@app.post('/api/incident/{incident_id}/revise')
async def revise(incident_id: str):
    async with lock:
        if incident_id != engine.state['incident_id']:
            raise Conflict('Incident is no longer current')
        engine.refresh()
        action = 'marshal' if engine.state['hazard']['status'] == 'clearance_pending' else engine.state['assessment']['recommended']
        engine.propose(action, origin='policy-preview', rationale='Operator requested a recalculated manual policy preview using current observations and constraints.')
        engine.event('REVISION_REQUESTED', 'Operator requested a fresh calculated preview; this is not a model decision.')
        return await changed()


def check_attachment(attachment_id, role):
    if attachment_id and not store.db.execute('SELECT id FROM attachments WHERE id=? AND role=?', (attachment_id, role)).fetchone():
        raise HTTPException(422, 'Attachment not found for this device role')


@app.post('/api/requests/{request_id}/respond')
async def respond(request_id: str, body: EvidenceResponse, request: Request):
    check_attachment(body.attachment_id, request.state.role)
    async with lock:
        engine.field_response(request_id, body.model_dump())
        return await changed()


@app.post('/api/tasks/{task_id}/{action}')
async def task_update(task_id: str, action: str, body: TaskAction, request: Request):
    if action not in {'received', 'ack', 'on-site', 'recover', 'clearance'}:
        raise HTTPException(404, 'Unknown task transition')
    check_attachment(body.attachment_id, request.state.role)
    async with lock:
        engine.task_action(task_id, action, body.model_dump())
        return await changed()


@app.post('/api/telemetry')
async def telemetry(body: Telemetry):
    async with lock:
        now = time.time()
        value = body.model_dump() | {'received_at': now, 'network_verified': False, 'scope': 'Device GPS; not mapped to protected access geometry'}
        engine.state['device_telemetry'] = value
        engine.activity('device_telemetry', 'received', {'sequence': body.seq, 'accuracy_m': body.acc_m}, 'field')
        return await changed()


@app.post('/api/attachments')
async def attachment(request: Request):
    mime = request.headers.get('content-type', '').split(';')[0]
    if mime not in {'image/jpeg', 'image/png'}:
        raise HTTPException(415, 'JPEG or PNG required')
    data = bytearray()
    async for chunk in request.stream():
        data.extend(chunk)
        if len(data) > 5 * 1024 * 1024:
            raise HTTPException(413, 'Image must be smaller than 5 MB')
    if not (data[:3] == b'\xff\xd8\xff' if mime == 'image/jpeg' else data[:8] == b'\x89PNG\r\n\x1a\n'):
        raise HTTPException(422, 'Invalid image signature')
    folder = DATA / 'attachments'
    folder.mkdir(parents=True, exist_ok=True)
    ident = uid('IMG')
    (folder / ident).write_bytes(data)
    store.db.execute('INSERT INTO attachments VALUES (?,?,?,?,?,?)', (ident, request.state.role, time.time(), ident, mime, len(data)))
    store.db.commit()
    return {'attachment_id': ident, 'bytes': len(data), 'note': 'Stored field evidence; no vision inference or capture-time verification claimed'}


@app.post('/api/network/priority/retry')
async def retry_priority():
    async with lock:
        if not engine.state['incident_id'] or engine.state['hazard']['status'] not in {'candidate', 'confirmed'}:
            raise Conflict('An active access investigation is required')
        engine.state.pop('network_priority', None)
        engine.refresh()
        return await changed()


@app.post('/api/evidence/clips')
async def upload_clip(request: Request, transport: Literal['unverified', 'wifi', '4g', '5g'] = 'unverified'):
    mime = request.headers.get('content-type', '').split(';')[0]
    if mime not in {'video/mp4', 'video/webm'}:
        raise HTTPException(415, 'MP4 or WebM clip required')
    run_id, incident_id = engine.state['run_id'], engine.state['incident_id']
    data, started = bytearray(), time.perf_counter()
    async for chunk in request.stream():
        data.extend(chunk)
        if len(data) > 25 * 1024 * 1024:
            raise HTTPException(413, 'Clip must be at most 25 MB')
    elapsed = (time.perf_counter() - started) * 1000
    if not validate_clip(mime, data):
        raise HTTPException(422, 'Clip signature does not match its declared format')
    async with lock:
        if engine.state['run_id'] != run_id:
            raise Conflict('Replay changed during upload; submit evidence for the current run')
        ident = uid('CLIP')
        folder = DATA / 'attachments'
        folder.mkdir(parents=True, exist_ok=True)
        (folder / ident).write_bytes(data)
        store.db.execute('INSERT INTO attachments VALUES (?,?,?,?,?,?)', (ident, request.state.role, time.time(), ident, mime, len(data)))
        record = {'id': ident, 'sha256': hashlib.sha256(data).hexdigest(), 'run_id': run_id, 'incident_id': incident_id, 'bytes': len(data), 'mime': mime,
                  'uploaded_at': time.time(), 'capture_time': None, 'role': request.state.role,
                  'transport_label': transport, 'transport_verified': False,
                  'server_receive_ms': round(elapsed, 3), 'client_upload_ms': None,
                  'scope': 'Actual application upload; network label is user-reported. No inference or capture-time validation.'}
        engine.state['evidence_transfers'] = (engine.state.get('evidence_transfers', []) + [record])[-20:]
        engine.event('CLIP_UPLOADED', f"{ident}: {len(data)} bytes received. Transport unverified; capture time unknown.")
        await changed()
        return record


@app.post('/api/evidence/clips/{ident}/receipt')
async def upload_receipt(ident: str, body: UploadReceipt, request: Request):
    async with lock:
        check_attachment(ident, request.state.role)
        record = next((r for r in engine.state.get('evidence_transfers', []) if r['id'] == ident), None)
        if not record:
            raise Conflict('Upload is not in the current run')
        record['client_upload_ms'] = round(body.elapsed_ms, 1)
        record['application_upload_mbps'] = round(record['bytes'] * 8 / body.elapsed_ms / 1000, 3)
        return await changed()


@app.get('/api/attachments/{ident}')
def read_attachment(ident: str):
    row = store.db.execute('SELECT filename,mime FROM attachments WHERE id=?', (ident,)).fetchone()
    if not row:
        raise HTTPException(404)
    return FileResponse(DATA / 'attachments' / row['filename'], media_type=row['mime'])


@app.post('/api/context/refresh')
async def context_refresh():
    old = engine.state['context']['met'].get('fetched_at', 0)
    if time.time() - old < 300:
        return engine.snapshot()
    result = await asyncio.to_thread(fetch_weather)
    async with lock:
        engine.state['context'] = {'met': result, 'jps': {'status': 'unverified', 'reason': 'Disabled until station units, thresholds, site coverage and feed license are validated; river readings do not prove road closure.'}}
        engine.activity('public_weather_context', 'complete', result, 'public API')
        return await changed()


@app.get('/api/audit/export')
async def export():
    async with lock:
        snapshot = engine.snapshot()
        rows = store.db.execute('SELECT payload FROM observations WHERE run_id=? ORDER BY sequence', (snapshot['run_id'],)).fetchall()
        return {'state': snapshot, 'observations': [json.loads(r[0]) for r in rows], 'scope': 'Prototype evidence and model usage, not validated safety or measured environmental savings'}


@app.post('/api/evaluation/run')
async def regression():
    # Isolated engine/database per case; never changes the active incident.
    result = await asyncio.to_thread(evaluate)
    async with lock:
        engine.state['metrics']['evaluation'] = result
        store.db.execute('INSERT INTO evaluations(at,payload) VALUES (?,?)', (time.time(), json.dumps(result)))
        return await changed()


DIST = ROOT.parent / 'frontend' / 'dist'
if (DIST / 'assets').is_dir():
    app.mount('/assets', StaticFiles(directory=DIST / 'assets'), name='assets')


@app.get('/{path:path}', include_in_schema=False)
def frontend(path: str):
    if path.startswith(('api/', 'ws/')) or not (DIST / 'index.html').is_file():
        raise HTTPException(404, 'Build the frontend or run Vite on port 5173')
    return FileResponse(DIST / 'index.html')
