"""Live local API smoke check. Run after starting uvicorn on localhost:8000."""
import asyncio
import json
import sqlite3
import time
import urllib.error
import urllib.request
from pathlib import Path
from websockets.asyncio.client import connect

BASE='http://127.0.0.1:8000'

def request(path, token=None, body=None, expected=200):
    headers={'Content-Type':'application/json'}
    if token:headers['Authorization']='Bearer '+token
    req=urllib.request.Request(BASE+'/api'+path, json.dumps(body).encode() if body is not None else None, headers)
    try:
        with urllib.request.urlopen(req,timeout=5) as response:status=response.status;data=json.load(response)
    except urllib.error.HTTPError as error:status=error.code;data=json.load(error)
    assert status==expected,(path,status,data)
    return data


def wait_for(predicate,token,seconds=24):
    deadline=time.monotonic()+seconds
    while time.monotonic()<deadline:
        s=request('/state',token)
        if predicate(s):return s
        time.sleep(.5)
    raise AssertionError('Timed out waiting for expected shared state')


async def websocket_check(token):
    async with connect('ws://127.0.0.1:8000/ws/ui') as ws:
        await ws.send(json.dumps({'token':token}))
        s=json.loads(await asyncio.wait_for(ws.recv(),3));assert s['schema_version']==2
        await ws.send(json.dumps({'type':'ping','sent_at':123}))
        for _ in range(4):
            d=json.loads(await asyncio.wait_for(ws.recv(),3))
            if d.get('type')=='pong':assert d['sent_at']==123;return
        raise AssertionError('No websocket pong')


def open_sessions():
    import os
    folder = Path(os.getenv('USHIELD_DATA_DIR', str(Path(__file__).resolve().parents[1]/'data')))
    with sqlite3.connect(folder/'ushield.sqlite3') as db:
        row = db.execute("SELECT value FROM settings WHERE key IN ('operator_code','pair_operator') ORDER BY key LIMIT 1").fetchone()
    code = os.getenv('USHIELD_OPERATOR_CODE') or row[0]
    operator = request('/session/operator', body={'code':code})['token']
    officer = request('/session/field', operator, {})['token']
    return operator, officer


def main():
    assert request('/health')['status']=='ok'
    request('/state',expected=401)
    op, field = open_sessions()
    marshal = field  # One field officer handles evidence and task execution.
    asyncio.run(websocket_check(marshal))
    request('/scenario/obstruction/start',field,{'seed':42},403)
    request('/session/field',field,{},403)
    request('/audit/export',marshal,expected=403)
    request('/scenario/obstruction/start',op,{'seed':42})
    s=wait_for(lambda s:s['hazard']['status']=='confirmed',op)
    p=s['proposal'];approval={'plan_version':p['version'],'evidence_revision':p['evidence_revision'],'idempotency_key':'smoke-approve-123','manual':True}
    s=request('/incident/'+s['incident_id']+'/approve',op,approval)
    s=request('/incident/'+s['incident_id']+'/approve',op,approval);assert len(s['tasks'])==1
    task=s['tasks'][0];payload={'plan_version':task['plan_version'],'idempotency_key':'smoke-receipt-123'}
    s=request('/tasks/'+task['id']+'/received',marshal,payload);assert s['tasks'][0]['received_at']
    for action in ('ack','on-site'):
        request('/tasks/'+task['id']+'/'+action,marshal,payload|{'idempotency_key':'smoke-'+action+'-123'})
    request('/tasks/'+task['id']+'/clearance',marshal,payload|{'idempotency_key':'smoke-clearance'},409)
    request('/demo/conditions',op,{'camera_stale':True})
    s=wait_for(lambda s:s['evidence_quality']['status']=='stale' and any(r['status']=='pending' for r in s['requests']),op,6)
    r=next(r for r in s['requests'] if r['status']=='pending')
    s=request('/requests/'+r['id']+'/respond',field,{'occupied':True,'note':'Current field observation confirms obstruction','observed_at':time.time()})
    assert s['evidence_quality']['status']=='sufficient'
    p=s['proposal'];s=request('/incident/'+s['incident_id']+'/approve',op,dict(plan_version=p['version'],evidence_revision=p['evidence_revision'],idempotency_key='smoke-current-plan',manual=True))
    task=s['tasks'][-1];payload={'plan_version':task['plan_version']}
    for action in ('ack','on-site'):request('/tasks/'+task['id']+'/'+action,marshal,payload|{'idempotency_key':'second-'+action+'-123'})
    # Field report remains occupied until a newer report or its 15-second TTL expires.
    request('/demo/conditions',op,{'camera_stale':False,'obstacle_removed':True})
    s=wait_for(lambda s:s['evidence_quality']['status']=='sufficient' and s['traffic']['vacant_s']>=5,op,24)
    # Conflict invalidates the old task; no stale clearance may be submitted.
    request('/tasks/'+task['id']+'/clearance',marshal,payload|{'idempotency_key':'second-clearance'},409)
    p=s['proposal'];assert p['action_id']=='marshal'
    s=request('/incident/'+s['incident_id']+'/approve',op,dict(plan_version=p['version'],evidence_revision=p['evidence_revision'],idempotency_key='inspection-current-plan',manual=True))
    task=s['tasks'][-1];payload={'plan_version':task['plan_version']}
    for action in ('ack','on-site','clearance'):s=request('/tasks/'+task['id']+'/'+action,marshal,payload|{'idempotency_key':'inspection-'+action+'-123'})
    assert s['cleared'] and s['response']['status']=='closed'
    s=request('/evaluation/run',op,{})
    assert s['metrics']['evaluation']['passed']==21
    audit=request('/audit/export',op);assert audit['observations'] and audit['state']['usage']==[]
    assert request('/state',op)['agent']['calls']==0
    request('/scenario/normal/start',op,{'seed':42})
    print('PASS: auth roles, WebSocket auth/pong, shared detection, duplicate approval, device receipt, task sequence, blocked clearance, stale evidence/field response, superseded task, audit export.')


if __name__=='__main__':main()
