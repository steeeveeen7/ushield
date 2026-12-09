import {useEffect, useState} from 'react';
import {Ambulance, ChevronRight, Clock, MapPin, Radio, Siren, Zap} from 'lucide-react';
import type {AccidentIncident, DemoEngine} from './demoData';

export function MultiAccidentWorkflow({demo, onSelect}: {demo: DemoEngine; onSelect: (acc: AccidentIncident) => void}) {
  const accidents = demo.accidents;
  if (!accidents.length) return null;
  const sorted = [...accidents].sort((a, b) => a.aiAnalysis.triagePriority - b.aiAnalysis.triagePriority);
  return <div className="accident-workflow-stack">
    <div className="triage-header">
      <Siren size={14}/>
      MULTI-INCIDENT TRIAGE ACTIVE — {accidents.length} INCIDENTS
    </div>
    {sorted.map(acc => <AccidentCard key={acc.id} acc={acc} demo={demo} onSelect={onSelect}/>)}
  </div>;
}

function AccidentCard({acc, demo, onSelect}: {acc: AccidentIncident; demo: DemoEngine; onSelect: (acc: AccidentIncident) => void}) {
  const [, force] = useState(0);
  useEffect(() => demo.subscribe(() => force(n => n + 1)), [demo]);
  const snap = demo.getSnapshot();
  const responders = snap.responders.filter((r: any) => r.assignedIncident === acc.id);
  const alerts = snap.alerts.filter((a: any) => a.incidentId === acc.id);

  return <div className={`accident-card sev-${acc.severity}`}>
    <div className="accident-card-head">
      <span className={`accident-sev-badge sev-${acc.severity}`}><Siren size={10}/> {acc.severity.toUpperCase()}</span>
      <span className="accident-card-id">{acc.id}</span>
      <span className={`accident-card-status st-${acc.status}`}>{acc.status.replace(/_/g, ' ').toUpperCase()}</span>
    </div>
    <div className="accident-info">
      <h3>{acc.type}</h3>
      <div className="accident-meta">
        <span><MapPin size={8}/> {acc.junctionName.split('×')[0].trim()}</span>
        <span>🚗 {acc.vehiclesInvolved} vehicles</span>
        <span>🩹 {acc.estimatedCasualties} casualties</span>
        <span className="accident-priority">PRIORITY #{acc.aiAnalysis.triagePriority}</span>
      </div>
    </div>

    {/* AI Analysis */}
    <div className="accident-ai-analysis">
      <div className="ai-analysis-head"><span className="ai-chip-demo">SERF AI ANALYSIS</span></div>
      <p className="ai-analysis-severity">{acc.aiAnalysis.severityReason}</p>
      <div className="ai-analysis-grid">
        <div><span className="micro">SEVERITY</span><strong className="danger">{acc.aiAnalysis.severityReason.includes('critical') ? '90+' : acc.severity === 'moderate' ? '60' : '30'}/100</strong></div>
        <div><span className="micro">PRIORITY</span><strong>#{acc.aiAnalysis.triagePriority}</strong></div>
        <div><span className="micro">ACTION</span><strong style={{fontSize: 8}}>{acc.aiAnalysis.recommendation.slice(0, 30)}…</strong></div>
      </div>
      <p className="ai-analysis-rec">{acc.aiAnalysis.recommendation}</p>
    </div>

    {/* Hospital */}
    <div className="accident-hospital">
      <div className="hospital-head"><span>NEAREST HOSPITAL</span></div>
      <div className="hospital-info">
        <div><strong>{acc.nearestHospital.name}</strong></div>
        <div className="hospital-meta">
          <span>{acc.nearestHospital.distanceKm} km</span>
          <span>ETA {acc.nearestHospital.etaMin} min</span>
          <span className={`capacity ${acc.nearestHospital.icuBeds > 2 ? 'available' : 'limited'}`}>{acc.nearestHospital.icuBeds} ICU beds</span>
          {acc.nearestHospital.hasTraumaUnit && <span className="trauma">★ Trauma unit</span>}
        </div>
      </div>
    </div>

    {/* MERS999 */}
    {acc.mers999Ref && <div className="mers999-section">
      <div className="mers999-head">
        <span className="mers999-badge">MERS999</span>
        <span className={`mers999-status st-${acc.mers999Status}`}>{acc.mers999Status.toUpperCase()}</span>
      </div>
      <div className="mers999-ref">Ref: {acc.mers999Ref}</div>
      <div className="mers999-payload">
        <div><span>HOSPITAL</span><strong>{acc.nearestHospital.name}</strong></div>
        <div><span>ETA</span><strong>{acc.nearestHospital.etaMin} min</strong></div>
        <div><span>SEVERITY</span><strong>{acc.severity}</strong></div>
        <div><span>UNITS</span><strong>{responders.length}</strong></div>
      </div>
    </div>}

    {/* Responders */}
    {responders.length > 0 && <div className="accident-responders">
      <div className="responders-head"><Radio size={10}/> DISPATCHED UNITS ({responders.length})</div>
      {responders.map((r: any) => <div key={r.id} className="responder-row">
        <span className="responder-icon"><Ambulance size={12}/></span>
        <div className="responder-info"><b>{r.callsign}</b><small>{r.org} · {r.type}</small></div>
        <span className={`responder-status st-${r.status}`}>{r.status.toUpperCase()}</span>
        <span className="responder-eta"><Clock size={8}/> ETA {r.etaMin}m</span>
      </div>)}
    </div>}

    {/* Public Alerts */}
    {alerts.length > 0 && <div className="accident-alerts">
      <div className="alerts-head"><Zap size={10}/> PUBLIC ALERTS ({alerts.length})</div>
      {alerts.map((a: any) => <div key={a.id} className="alert-row">
        <span className={`alert-type ${a.type}`}>{a.type.replace(/_/g, ' ').toUpperCase()}</span>
        <span className="alert-msg">{a.message.slice(0, 80)}</span>
        <span className={`alert-delivery ${a.deliveryStatus}`}>{a.deliveryStatus.toUpperCase()}</span>
      </div>)}
    </div>}

    {/* Actions */}
    <div className="accident-card-actions">
      <button className="demo-btn primary" onClick={() => onSelect(acc)}>View detail <ChevronRight size={11}/></button>
    </div>
  </div>;
}
