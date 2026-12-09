/** Plain-language guidance shared by the command screen. */
export function operatorStatus(s: any) {
  const task = [...(s.tasks || [])].reverse().find((t: any) => t.incident_id === s.incident_id && t.status !== 'superseded');
  if (s.cleared) return {title: 'Access restored', action: 'Continue monitoring', detail: 'Clearance is confirmed. Watch for new obstructions.', owner: 'Command operator', tone: 'safe'};
  if (s.verdict === 'UNVERIFIED') return {title: 'Evidence needs checking', action: 'Verify current conditions', detail: 'Some evidence is missing, stale or conflicting. Check the sources and request a current field observation before approving a response.', owner: 'Field officer', tone: 'held'};
  if (s.scene?.stage === 'held') return {title: 'Response on hold', action: 'Review changed conditions', detail: s.scene.message, owner: 'Command operator', tone: 'held'};
  if (s.approved && task) {
    const assigned = task.status === 'assigned';
    const travelling = task.status === 'acknowledged';
    return {title: 'Response in progress', action: assigned ? 'Await marshal acknowledgement' : travelling ? 'Await marshal arrival' : 'Verify access is clear', detail: assigned ? 'An approved instruction has been sent. The marshal must acknowledge it.' : travelling ? 'The marshal has acknowledged the instruction and is heading to the site.' : 'The marshal must confirm clearance, supported by fresh vacancy observations.', owner: 'Field officer', tone: 'active'};
  }
  if (s.verdict === 'RESOLVING') return {title: 'Checking clearance', action: 'Wait for verified clearance', detail: 'Keep access controlled until fresh vacancy evidence and field confirmation are available.', owner: 'Field officer', tone: 'active'};
  if (s.verdict === 'INCIDENT') {
    const securityPending = s.verification?.required;
    const ready = s.proposal?.status === 'current';
    return {title: 'Access obstructed', action: securityPending ? 'Await field verification' : ready ? 'Review response options' : 'Review evidence and prepare a response', detail: securityPending ? 'Automatic evidence is insufficient. A current field observation is needed before approval.' : ready ? 'Compare the route checks below, then approve the current plan or request a revision.' : 'Check the evidence and investigation status below before approving any action.', owner: securityPending ? 'Field officer' : 'Command operator', tone: 'danger'};
  }
  if (s.verdict === 'WATCH') return {title: 'Checking a stopped vehicle', action: 'Monitor the stop', detail: 'Checking location, stopped time and context before escalating. No response is approved.', owner: 'Monitoring system', tone: 'held'};
  return {title: 'Monitoring access', action: 'No action needed', detail: 'Watching protected access for persistent obstructions.', owner: 'Monitoring system', tone: 'safe'};
}
