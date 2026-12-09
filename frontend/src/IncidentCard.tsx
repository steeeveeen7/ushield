import {useState} from 'react';
import {Camera, Crosshair, MapPin, Shield} from 'lucide-react';
import {operatorStatus} from './operatorStatus';

const overviewKeys = ['dwell_s', 'queue_vehicles'];
const shortLabels: Record<string, string> = {dwell_s: 'Stopped for', queue_vehicles: 'Queued vehicles', queue_not_discharging_cycles: 'Failed greens', critical_zone: 'Critical access zone', p_obstruction: 'Obstruction score', signal_context: 'Traffic signal', authorised_stop: 'Authorised stop'};

export default function IncidentCard({s, onLocate, onOpenCamera}: {s: any; onLocate: () => void; onOpenCamera?: () => void}) {
  const status = operatorStatus(s);
  const [tab, setTab] = useState('evidence');
  const unverified = s.verdict === 'UNVERIFIED';
  const incident = s.verdict === 'INCIDENT';
  const tone = s.cleared ? 'safe' : unverified ? 'violet' : incident || s.verdict === 'WATCH' ? 'danger' : 'orange';
  const evidence = s.evidence || [];
  const supporting = evidence.filter((e: any) => !overviewKeys.includes(e.key));
  return <section className={`glass-card incident-card incident-detail ${tone}`} aria-label="Safety intelligence incident details">
    <div className="incident-heading"><span><Shield size={13}/> CURRENT INCIDENT</span><span className="incident-state"><i/>{s.cleared ? 'Cleared' : incident ? 'Confirmed' : unverified ? 'Needs verification' : s.verdict === 'WATCH' ? 'Checking' : s.verdict === 'RESOLVING' ? 'Resolving' : 'Monitoring'}</span></div>
    <h3>{status.title}</h3>{s.urgency&&['urgent','high'].includes(s.urgency.level)&&<div className="incident-urgency"><strong>{s.urgency.level.toUpperCase()} PRIORITY</strong><span>{s.urgency.reason}</span></div>}
    <div className="incident-location"><MapPin size={12}/><span>Demo Hospital <b>·</b> Emergency access 01</span></div>
    <div className="incident-reference"><button onClick={onLocate} title="Locate vehicle in the scene"><Crosshair size={12}/> Locate {s.hazard?.vehicle_id||'access zone'}</button><span>{s.incident_id ? `#${s.incident_id}` : 'SECTOR 01'}</span></div>
    <div className={`operator-next ${status.tone}`} role="status"><span className="operator-next-label">NEXT STEP · {status.owner}</span><strong>{status.action}</strong><p>{status.detail}</p>{incident&&!s.approved&&<a href="#response-options">View response options ↓</a>}</div>
    {onOpenCamera&&<button className="field-secondary" onClick={onOpenCamera}><Camera size={15}/> View incident camera</button>}
    <details className="incident-explanation"><summary>Why this status?</summary><p>{s.copilot}</p></details>
    <div className="hud-tabs incident-tabs"><button className={tab === 'evidence' ? 'selected' : ''} aria-pressed={tab === 'evidence'} onClick={() => setTab('evidence')}>Evidence <small>{supporting.length}</small></button><button className={tab === 'timeline' ? 'selected' : ''} aria-pressed={tab === 'timeline'} onClick={() => setTab('timeline')}>Timeline <small>{s.timeline.length}</small></button></div>
    {tab === 'evidence' ? <div className="incident-evidence-grid">{supporting.map((e: any) => <div className="incident-proof" key={e.key}><span>{shortLabels[e.key] || e.label}</span><strong>{e.value} {e.unit || ''}</strong><small>{e.source} · {e.age_ms == null ? 'Age unknown' : `${(e.age_ms / 1000).toFixed(1)}s old`}</small></div>)}{!supporting.length && <p className="waiting-state">Start a scenario to receive evidence.</p>}</div> : <div className="incident-timeline">{[...s.timeline].reverse().map((e: any, i: number) => <div className="incident-event" key={`${e.at}:${i}`}><i/><div><strong>{e.event.replaceAll('_', ' ')}</strong><p>{e.detail}</p><time>{new Date(e.at * 1000).toLocaleTimeString()}</time></div></div>)}{!s.timeline.length && <p className="waiting-state">Incident activity will appear here.</p>}</div>}
    <div className="incident-footnote">{s.link?.status === 'LIVE' ? 'Device input · simulated site context' : 'Replay evidence · simulated site context'}{unverified ? ' · STALE' : ''}</div>
  </section>;
}
