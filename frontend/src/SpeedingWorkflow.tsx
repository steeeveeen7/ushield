import {useEffect, useState} from 'react';
import {Camera, CheckCircle2, ChevronDown, ChevronRight, Clock, FileText, Gauge, MapPin, Shield, X} from 'lucide-react';
import type {SpeedingEvent, JPJSummon, DemoEngine} from './demoData';

export function SpeedingWorkflow({demo, onSelect}: {demo: DemoEngine; onSelect: (ev: SpeedingEvent) => void}) {
  const events = demo.speedingEvents;
  if (!events.length) return null;
  return <div className="speeding-workflow-stack">
    {events.map(ev => <SpeedingCard key={ev.id} ev={ev} demo={demo} onSelect={onSelect}/>)}
  </div>;
}

function SpeedingCard({ev, demo, onSelect}: {ev: SpeedingEvent; demo: DemoEngine; onSelect: (ev: SpeedingEvent) => void}) {
  const [, force] = useState(0);
  const [expanded, setExpanded] = useState(false);
  useEffect(() => demo.subscribe(() => force(n => n + 1)), [demo]);
  const summon = demo.summons.find(s => s.vehiclePlate === ev.vehiclePlate);
  const phase = phaseLabel(ev.status);

  return <div className={`speeding-card ${ev.status}`}>
    <div className="speeding-card-head">
      <span className="speeding-card-type"><Gauge size={11}/> SPEEDING</span>
      <span className="speeding-card-id">{ev.id}</span>
      <span className={`speeding-card-status st-${ev.status}`}>{phase}</span>
    </div>
    <div className="speeding-card-body">
      {/* Camera feed mockup */}
      <div className="speeding-camera-feed">
        <div className="speeding-camera-overlay"/>
        <div className="speeding-bbox">
          <span className="speeding-bbox-plate">{ev.vehiclePlate}</span>
          <span className="speeding-bbox-speed">{ev.speedKmh} km/h</span>
        </div>
        <div className="speeding-camera-hud">
          <span>{ev.cameraId}</span>
          <span>{new Date(ev.detectedAt * 1000).toLocaleTimeString('en-GB', {hour12: false})}</span>
        </div>
      </div>
      {/* Details */}
      <div className="speeding-card-details">
        <div className="speeding-vehicle-info">
          <span className="plate-display">{ev.vehiclePlate}</span>
          <span className="vehicle-desc">{ev.vehicleColor} {ev.vehicleModel}</span>
        </div>
        <div className="speeding-metrics">
          <div className="speeding-metric danger"><span className="micro">SPEED</span><strong>{ev.speedKmh}<small>km/h</small></strong></div>
          <div className="speeding-metric"><span className="micro">LIMIT</span><strong>{ev.limitKmh}<small>km/h</small></strong></div>
          <div className="speeding-metric warn"><span className="micro">OVER</span><strong>+{ev.speedKmh - ev.limitKmh}<small>km/h</small></strong></div>
          <div className="speeding-metric"><span className="micro">RISK</span><strong>{ev.riskScore}<small>/100</small></strong></div>
        </div>
        <div className="speeding-location"><MapPin size={9}/> {ev.junctionName}</div>
      </div>
    </div>

    {/* Pipeline */}
    <div className="speeding-pipeline">
      <div className={`pipe-step ${ev.status !== 'detected' ? 'done' : 'on'}`}>
        <span className="pipe-num">1</span><div><b>Detect</b><em>Edge-AI cam</em></div>
      </div>
      <div className={`pipe-step ${['submitted_jpj', 'summon_issued'].includes(ev.status) ? 'done' : ev.status === 'evidence_captured' ? 'on' : ''}`}>
        <span className="pipe-num">2</span><div><b>Evidence</b><em>Snapshot</em></div>
      </div>
      <div className={`pipe-step ${ev.status === 'summon_issued' ? 'done' : ev.status === 'submitted_jpj' ? 'on' : ''}`}>
        <span className="pipe-num">3</span><div><b>JPJ Submit</b><em>{summon ? summon.referenceNo.slice(-6) : '—'}</em></div>
      </div>
      <div className={`pipe-step ${ev.status === 'summon_issued' ? 'done' : ''}`}>
        <span className="pipe-num">4</span><div><b>Summon</b><em>{summon ? `RM${summon.fineAmount}` : '—'}</em></div>
      </div>
    </div>

    {/* JPJ Summon receipt */}
    {summon && ev.status === 'summon_issued' && <JPJSummonReceipt summon={summon} expanded={expanded} setExpanded={setExpanded}/>}

    {/* Actions */}
    <div className="speeding-card-actions">
      {ev.status === 'detected' && <>
        <button className="demo-btn primary" onClick={() => onSelect(ev)}><Camera size={11}/> View evidence</button>
        <button className="demo-btn" onClick={() => demo.dismissSpeeding(ev.id)}><X size={11}/> Dismiss</button>
      </>}
      {ev.status !== 'detected' && ev.status !== 'summon_issued' && <button className="demo-btn" onClick={() => onSelect(ev)}>View detail →</button>}
      {ev.status === 'summon_issued' && <button className="demo-btn" onClick={() => onSelect(ev)}>View summon →</button>}
    </div>
  </div>;
}

function phaseLabel(status: string): string {
  return {detected: 'DETECTED', evidence_captured: 'EVIDENCE', submitted_jpj: 'SUBMITTING', summon_issued: 'SUMMON ISSUED'}[status] || status.toUpperCase();
}

export function JPJSummonReceipt({summon, expanded, setExpanded}: {summon: JPJSummon; expanded?: boolean; setExpanded?: (v: boolean) => void}) {
  return <div className="jpj-receipt">
    <div className="jpj-receipt-head">
      <span className="jpj-badge">JPJ SUMMON</span>
      <span className="jpj-ref">{summon.referenceNo}</span>
    </div>
    <div className="jpj-receipt-title">
      <Shield size={12}/>
      Compound Summon — Traffic Offense
      <CheckCircle2 size={12} className="jpj-issued-icon" style={{marginLeft: 'auto'}}/>
    </div>
    <div className="jpj-receipt-grid">
      <div><span>Plate</span><strong className="plate-display" style={{fontSize: 10, padding: '2px 5px'}}>{summon.vehiclePlate}</strong></div>
      <div><span>Offense</span><strong className="jpj-desc">{summon.offenseCode} — {summon.offenseDescription}</strong></div>
      <div><span>Speed</span><strong className="danger">{summon.speedKmh} km/h</strong></div>
      <div><span>Excess</span><strong className="warn">+{summon.excessKmh} km/h</strong></div>
      <div><span>Fine</span><strong className="jpj-fine">RM {summon.fineAmount}</strong></div>
      <div><span>Points</span><strong>{summon.demeritPoints}</strong></div>
    </div>
    <div className="jpj-receipt-meta">
      <div><Clock size={9}/> {summon.dateTime}</div>
      <div><MapPin size={9}/> {summon.location}</div>
      <div><Camera size={9}/> {summon.evidenceRef}</div>
    </div>
    {setExpanded && <button className="jpj-expand" onClick={() => setExpanded(!expanded)}>
      {expanded ? 'Hide' : 'Show'} owner details <ChevronDown size={9}/>
    </button>}
    {expanded && <div className="jpj-owner-details">
      <div><span>Owner</span><strong>{summon.ownerName}</strong></div>
      <div><span>ID No.</span><strong>{summon.ownerIdNo}</strong></div>
      <div className="jpj-notice">This summon is issued under Section 79(2) of the Road Transport Act 1987. Payment must be made within 30 days. Late payment surcharge applies.</div>
    </div>}
  </div>;
}
