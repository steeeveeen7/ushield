"""Live localhost response demonstration check. Resets the active replay."""
import asyncio
import json
import sqlite3
import time
from pathlib import Path
from api_smoke import request, wait_for, websocket_check, open_sessions


def main():
    op, field = open_sessions()
    marshal = field  # One field officer handles evidence and task execution.
    asyncio.run(websocket_check(marshal))
    request('/scenario/hospital_response/start', field, {'seed': 42}, 403)
    request('/scenario/hospital_response/start', op, {'seed': 42})
    s = wait_for(lambda s: s['hazard']['status'] == 'confirmed', op)
    assert s['urgency']['level'] == 'urgent' and s['scene']['ambulance']['status'] == 'staged'

    def approve(state, key):
        p = state['proposal']
        return request('/incident/' + state['incident_id'] + '/approve', op,
            dict(plan_version=p['version'], evidence_revision=p['evidence_revision'], idempotency_key=key, manual=True))

    assert s['verification']['ready'] and not s['verification']['required']
    assert not any(r['status'] == 'pending' for r in s['requests'])
    s = approve(s, 'hospital-approved-v1'); task = s['tasks'][-1]

    def action(task, action, key, expected=200):
        return request('/tasks/' + task['id'] + '/' + action, marshal,
            dict(plan_version=task['plan_version'], idempotency_key=key), expected)

    action(task, 'ack', 'hospital-ack-first')
    action(task, 'on-site', 'hospital-arrival-early', 409)
    s = wait_for(lambda s: s['scene']['marshal']['status'] == 'arrived', op, 10)
    action(task, 'on-site', 'hospital-arrival-first')
    s = wait_for(lambda s: s['scene']['active_route'] == 'route_c' and s['scene']['cones_deployed'], op, 5)
    request('/demo/conditions', op, {'crossing_c': 10})
    s = request('/state', op)
    assert s['tasks'][-1]['status'] == 'superseded' and s['scene']['active_route'] is None
    before = [(v['id'], v['x'], v['z']) for v in s['vehicles'] if v['id'].startswith('Q')]
    time.sleep(2)
    s = request('/state', op)
    assert before == [(v['id'], v['x'], v['z']) for v in s['vehicles'] if v['id'].startswith('Q')]
    action(task, 'recover', 'hospital-old-task-recover', 409)
    s = request('/demo/conditions', op, {'crossing_c': 0})
    s = approve(s, 'hospital-approved-current'); task = s['tasks'][-1]
    action(task, 'ack', 'hospital-ack-current')
    action(task, 'on-site', 'hospital-arrival-current')
    action(task, 'recover', 'hospital-start-recovery')
    action(task, 'recover', 'hospital-start-recovery')
    action(task, 'clearance', 'hospital-clear-too-early', 409)
    s = wait_for(lambda s: s['scene']['recovery']['status'] == 'parked' and s['traffic']['vacant_s'] >= 5, op, 16)
    assert s['scene']['ambulance']['distance'] == 0 and not s['cleared']
    action(task, 'clearance', 'hospital-confirm-clearance')
    s = wait_for(lambda s: s['scene']['stage'] == 'complete', op, 40)
    assert s['cleared'] and s['scene']['ambulance']['status'] == 'arrived'
    audit = request('/audit/export', op)
    assert any(v.get('kind') == 'ambulance' for v in audit['state']['vehicles'])
    assert any(e['event'] == 'SIMULATED_RECOVERY_STARTED' for e in s['timeline'])
    print('PASS: fresh corroborated sensor evidence -> checked operator approval -> acknowledged marshal arrival -> safe diversion; unsafe change holds traffic; revised task -> recovery observations -> human clearance -> ambulance arrival. No bypass or automatic dispatch.')
    request('/scenario/normal/start', op, {'seed': 42})


if __name__ == '__main__':
    main()
