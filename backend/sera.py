"""Public SERA status derived from executed tools and versioned proposals."""
NAME = 'SERA'
FULL_NAME = 'Safety Evidence & Response Assistant'


def presentation(state):
    agent = state['agent']
    proposal = state.get('proposal') or {}
    activities = [item for item in state.get('activity', []) if item['origin'] == 'agent']
    actions = []
    labels = {'read_evidence': 'Reviewed the available evidence',
              'compare_responses': 'Compared route constraints and response options',
              'read_context': 'Checked available weather context',
              'request_field_observation': 'Requested a field observation',
              'propose_response': 'Recommended a response for operator approval',
              'hold_for_review': 'Held the investigation for human review',
              'inference': 'Checked an investigation result'}
    for item in activities[-6:]:
        actions.append({**{key: item[key] for key in ('id', 'at', 'tool', 'status', 'revision', 'evidence_refs')},
                        'label': labels.get(item['tool'], item['tool'].replace('_', ' ')), 'actor': NAME,
                        'result': item['result'] if item['status'] == 'rejected' else None})
    # A proposal needs its actual completed model tool action for AI attribution.
    recommended = proposal.get('origin') == 'agent' and any(
        item['tool'] == 'propose_response' and item['status'] == 'complete'
        and isinstance(item['result'], dict) and item['result'].get('version') == proposal.get('version')
        for item in activities)
    status = agent.get('status', 'unconfigured')
    source, title, detail = 'system', 'System monitoring active', 'No inference is needed for normal traffic monitoring.'
    if status in {'unconfigured', 'error', 'interrupted'}:
        title = 'SERA unavailable · system rules assessment'
        detail = 'Evidence checks continue. Any displayed system response requires explicit operator approval.'
    elif status == 'running':
        source, title, detail = 'agent', 'SERA is reviewing the incident', 'Checking evidence and response constraints. No traffic action has been authorized.'
    elif status == 'outdated':
        source, title, detail = 'agent', 'SERA discarded an outdated assessment', 'Conditions changed during investigation. Review a current assessment before acting.'
    elif recommended and proposal.get('status') in {'current', 'approved'}:
        source, title = 'agent', f"SERA recommends {proposal['action_name']}"
        detail = proposal.get('rationale') or 'Based on reviewed observations and calculated response constraints.'
        if proposal['status'] == 'approved':
            detail += ' Authorized by the command operator.'
    elif status == 'waiting_for_field':
        source, title, detail = 'agent', 'SERA requested a field observation', 'Waiting for the requested evidence before continuing the investigation.'
    elif status in {'held', 'budget_exhausted'}:
        source, title, detail = 'agent', 'SERA needs operator review', agent.get('error') or 'The investigation does not yet support a response recommendation.'
    elif proposal.get('status') in {'current', 'approved'}:
        title = 'System rules assessment ready'
        detail = 'Calculated response options are available for manual operator review.'
    return {'name': NAME, 'full_name': FULL_NAME, 'role': 'AI copilot', 'status': status,
            'source': source, 'title': title, 'detail': detail, 'actions': actions,
            'recommendation_is_ai': recommended,
            'authorization': 'Operator approval required for diversion and recovery; officer confirmation and fresh vacancy evidence required for closure.'}
