"""Mock QoD session lifecycle. Never calls or claims control of a mobile network."""
import uuid


def update_priority(state, now, mode='available'):
    network = state.setdefault('network_priority', {'simulated': True, 'session': None})
    session = network['session']
    incident = state.get('incident_id')
    needs_evidence = state['hazard']['status'] in {'candidate', 'confirmed'}
    if needs_evidence and incident and (not session or session['incident_id'] != incident):
        session = {'id': 'mock-qod-' + uuid.uuid4().hex[:10], 'incident_id': incident,
                   'status': 'requested', 'profile': 'INCIDENT_EVIDENCE', 'requested_at': now,
                   'expires_at': now + 60, 'duration_s': 60, 'simulated': True,
                   'flow': 'Field evidence upload to command backend',
                   'reason': 'Evidence exchange for a suspected access obstruction'}
        network['session'] = session
    if not session:
        return
    if state.get('cleared') or (incident and session['incident_id'] != incident):
        session['status'] = 'released'
    elif now >= session['expires_at']:
        session['status'] = 'expired'
    elif session['status'] in {'requested', 'active'}:
        session['status'] = ('unavailable' if mode == 'unavailable' else 'rejected' if mode == 'rejected'
                             else 'active' if now > session['requested_at'] else 'requested')
    network['notice'] = 'Simulated QoD API lifecycle. No operator priority, network slice or throughput improvement is provisioned.'


def validate_clip(mime, data):
    if mime == 'video/mp4':
        return len(data) >= 12 and data[4:8] == b'ftyp'
    if mime == 'video/webm':
        return data[:4] == b'\x1a\x45\xdf\xa3'
    return False
