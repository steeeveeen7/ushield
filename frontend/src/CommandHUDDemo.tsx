import {useEffect, useState, lazy, Suspense, useRef} from 'react';
import {Activity, ArrowUpRight, Bell, Camera, ChevronRight, Expand, Gauge, Layers, Radio, Shield, Siren, X, Zap} from 'lucide-react';
import {DemoEngine, type DemoScenario, type SpeedingEvent, type AccidentIncident} from './demoData';
import {ScenarioSwitcher, PipelineStrip, KpiGrid, JunctionGrid, TriggerPanel} from './DemoPanels';
import {SpeedingWorkflow} from './SpeedingWorkflow';
import {MultiAccidentWorkflow} from './AccidentWorkflow';

import MultiIncidentDemo from './MultiIncidentDemo';
import SpeedingDemoStage from './SpeedingDemoStage';
import {DemoGuide} from './DemoExperience';

const JunctionScene = lazy(() => import('./JunctionScene'));

/**
 * Demo command centre — uses the SAME overlay layout as CommandHUD:
 * - Full-screen 3D scene (mission-control / city-world)
 * - Overlay panels positioned with the existing CSS classes
 * - Adds scenario switcher, KPI rail, and workflow panels on top
 */
export default function CommandHUDDemo({demo}: {demo: DemoEngine; backendState: any; act: any; api: any; busy: boolean}) {
  const [, force] = useState(0);
  const sceneLabels = useRef<HTMLDivElement>(null);
  const [selectedSpeeding, setSelectedSpeeding] = useState<SpeedingEvent | null>(null);
  const [selectedAccident, setSelectedAccident] = useState<AccidentIncident | null>(null);
  const [rightTab, setRightTab] = useState<'findings' | 'triggers' | 'details'>('findings');
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [showCoverage,setShowCoverage] = useState(true);
  const openFindings = () => {setRightTab('findings');setDetailsOpen(true);};
  useEffect(()=>{setSelectedSpeeding(null);setSelectedAccident(null);setDetailsOpen(false);},[demo.scenario]);

  useEffect(() => {
    demo.start();
    const unsub = demo.subscribe(() => force(n => n + 1));
    return () => { demo.stop(); unsub(); };
  }, [demo]);

  const s = demo.getBackendState();
  const snap = demo.getSnapshot();
  const scenario = snap.scenario as DemoScenario;
  const hasAlerts = snap.speedingEvents.length > 0 || snap.accidents.length > 0;

  // Auto-switch to findings tab when events appear
  useEffect(() => {
    if (hasAlerts) setRightTab('findings');
  }, [hasAlerts]);

  // Open details when something is selected
  useEffect(() => {
    if (selectedSpeeding || selectedAccident) { setRightTab('details'); setDetailsOpen(true); }
  }, [selectedSpeeding, selectedAccident]);

  return <div className="mission-control enhanced-demo">

    {/* ─── 3D scene (full screen background) ─── */}
    <div ref={sceneLabels} className="scene-label-layer"/>
    <JunctionScene s={s} focus="overview" route="" reduced={false} sceneLabels={sceneLabels} onIncidentCamera={openFindings} showCoverage={showCoverage}/>
    <div className="world-vignette"/>

    {/* ─── Mission heading (top-left overlay) ─── */}
    <div className="mission-heading">
      <span className="mission-kicker"><i/> U-SHIELD / SECTOR KL-01</span>
      <h2>{SCENARIO_TITLES[scenario]}</h2>
      <p className="site-status ok"><i/> {snap.junctions.length} junctions monitored · {snap.junctions.reduce((a: number, j: any) => a + j.vehicleCount, 0)} vehicles tracked</p>
    </div>

    {/* ─── Mission tools (top-right) — scenario switcher ─── */}
    <div className="mission-tools">
      <ScenarioSwitcher demo={demo} current={scenario}/>
      <button title="Fullscreen" onClick={async() => { try { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen(); } catch {} }}>
        <Expand size={15}/>
      </button>
    </div>

    {scenario==='speeding' && snap.speedingEvents.length>0 ? <SpeedingDemoStage demo={demo} open={openFindings}/> : scenario==='multi_accident' && snap.accidents.length>0 ? <MultiIncidentDemo demo={demo} open={openFindings}/> : <DemoGuide demo={demo} open={openFindings}/>}

    {/* ─── HUD left (telemetry + KPIs + junctions) ─── */}
    <div className="hud-left">
      <div className="hud-caption">SITE AT A GLANCE <span>{s.link?.status || 'OFFLINE'}</span></div>
      {[
        {label: 'Average approach speed', value: Math.round(s.traffic?.approach_speed_kmh ?? 0), unit: 'km/h', icon: <Activity/>},
        {label: 'Vehicles in view', value: s.vehicles?.length ?? 0, unit: 'vehicles', icon: <Layers/>},
        {label: 'Active incidents', value: snap.accidents.filter(a=>a.status!=='resolved').length, unit: '', icon: <Siren/>},
        {label: 'Summons issued', value: snap.summons.length, unit: '', icon: <Shield/>},
      ].map(m => <div className="telemetry-tile" key={m.label}>
        <div className="metric-glyph">{m.icon}</div>
        <div><span>{m.label}</span><strong>{m.value}<small>{m.unit}</small></strong></div>
      </div>)}

      {/* Pipeline strip */}
      <PipelineStrip demo={demo}/>

      {/* Junction list */}
      <JunctionGrid demo={demo} onSelect={() => {}}/>
    </div>

    {/* ─── Camera dock (bottom center) ─── */}
    <div className="camera-dock">
      <button aria-pressed={showCoverage} className={showCoverage?'selected':''} onClick={()=>setShowCoverage(v=>!v)}><Camera size={13}/> <span>Camera coverage</span></button>
      <span className="map-navigation-hint">3D LIVE VIEW · Drag to rotate · Scroll to zoom</span>
      {hasAlerts && <button onClick={() => setDetailsOpen(true)}>02 <span>ALERTS</span></button>}
      <button onClick={() => {setRightTab('triggers');setDetailsOpen(true);}}>03 <span>TRIGGER</span></button>
    </div>

    {/* ─── Incident notification (center-top, when alerts exist) ─── */}
    <div className="incident-notification-region" aria-live="polite" aria-atomic="true">
      {hasAlerts && <button className={`incident-notification ${snap.accidents.length > 0 ? 'danger' : ''}`} onClick={() => { setRightTab('findings'); setDetailsOpen(true); }}>
        <span className="notification-icon"><Bell size={21}/></span>
        <span>
          <small>{snap.accidents.length > 0 ? 'MULTI-ACCIDENT' : 'SPEED ENFORCEMENT'} · Sector KL-01</small>
          <strong>{snap.accidents.length > 0 ? `${snap.accidents.length} active incidents` : `${snap.speedingEvents.length} speeding violations`}</strong>
          <span>Tap to view findings</span>
          <b>Open findings <ArrowUpRight size={15}/></b>
        </span>
      </button>}
    </div>

    {/* ─── Right panel — findings/workflow (when details open) ─── */}
    {detailsOpen && <div className="incident-workspace demo-workspace" tabIndex={-1} role="region" aria-label="Demo findings">
      <header className="workspace-header">
        <button className="workspace-back" onClick={() => setDetailsOpen(false)}>← Back to live site</button>
        <div>
          <span>COMMAND CENTRE / DEMO</span>
          <h2>{selectedSpeeding ? 'Speeding evidence' : selectedAccident ? 'Accident coordination' : SCENARIO_TITLES[scenario]}</h2>
        </div>
        <span className={`workspace-status ${hasAlerts ? 'danger' : ''}`}>{hasAlerts ? 'ACTIVE' : 'MONITORING'}</span>
      </header>

      <div className="demo-right-tabs">
        <button className={rightTab === 'findings' ? 'on' : ''} onClick={() => setRightTab('findings')}>
          {scenario === 'speeding' ? <Gauge size={12}/> : scenario === 'multi_accident' ? <Siren size={12}/> : <Layers size={12}/>}
          Findings
          {hasAlerts && <span className="tab-badge">{snap.speedingEvents.length + snap.accidents.length}</span>}
        </button>
        <button className={rightTab === 'triggers' ? 'on' : ''} onClick={() => {setRightTab('triggers');setDetailsOpen(true);}}>
          <Zap size={12}/> Triggers
        </button>
        {(selectedSpeeding || selectedAccident) && (
          <button className={rightTab === 'details' ? 'on' : ''} onClick={() => setRightTab('details')}>
            <Camera size={12}/> Detail
          </button>
        )}
      </div>

      <div className="demo-right-content">
        {rightTab === 'findings' && (
          <FindingsTab scenario={scenario} demo={demo} onSelectSpeeding={setSelectedSpeeding} onSelectAccident={setSelectedAccident}/>
        )}
        {rightTab === 'triggers' && (
          <div className="right-tab-inner">
            <TriggerPanel demo={demo}/>
            {hasAlerts && <ActiveAlerts demo={demo} onSelectSpeeding={(ev) => { setSelectedSpeeding(ev); }} onSelectAccident={(acc) => { setSelectedAccident(acc); }}/>}
          </div>
        )}
        {rightTab === 'details' && (
          <div className="right-tab-inner">
            {selectedSpeeding && <DetailPanel title="Speeding evidence" onClose={() => { setSelectedSpeeding(null); setRightTab('findings'); }}>
              <SpeedingDetailExpanded ev={selectedSpeeding} demo={demo}/>
            </DetailPanel>}
            {selectedAccident && <DetailPanel title="Accident coordination" onClose={() => { setSelectedAccident(null); setRightTab('findings'); }}>
              <AccidentDetailExpanded acc={selectedAccident} demo={demo}/>
            </DetailPanel>}
          </div>
        )}
      </div>
    </div>}

    {/* ─── Bottom bar — event timeline ─── */}
    <div className="mission-bottom demo-bottom">
      <EventTimeline demo={demo}/>

    </div>

    {/* ─── World footer ─── */}
    <div className="world-footer">
      <span>U-SHIELD DEMO · SIMULATED TRAFFIC · KUALA LUMPUR</span>
      <span>{new Date(snap.clock * 1000).toLocaleTimeString('en-GB', {hour12: false, timeZone:'Asia/Kuala_Lumpur'})}</span>
    </div>
  </div>;
}

const SCENARIO_TITLES: Record<DemoScenario, string> = {
  normal: 'Normal Traffic Monitoring',
  speeding: 'Speed Enforcement',
  multi_accident: 'Multi-Incident Response',
};

// ─── Findings tab ───
function FindingsTab({scenario, demo, onSelectSpeeding, onSelectAccident}: {
  scenario: DemoScenario;
  demo: DemoEngine;
  onSelectSpeeding: (ev: SpeedingEvent) => void;
  onSelectAccident: (acc: AccidentIncident) => void;
}) {
  const snap = demo.getSnapshot();
  if (scenario === 'normal') {
    return <div className="right-tab-inner">
      <div className="findings-header">
        <h3><Layers size={14}/> Traffic Status</h3>
        <p>All {snap.junctions.length} junctions monitored. {snap.junctions.reduce((a: number, j: any) => a + j.vehicleCount, 0)} vehicles tracked.</p>
      </div>
      <div className="findings-normal-list">
        {snap.junctions.map((j: any) => <div key={j.id} className="findings-junction-row">
          <div className="fjr-left">
            <span className={`signal-pill-sm ${j.signalPhase.toLowerCase()}`}>{j.signalPhase}</span>
            <div><b>{j.id}</b><small>{j.name}</small></div>
          </div>
          <div className="fjr-right">
            <span>{j.vehicleCount} veh</span>
            <span>{j.avgSpeed} km/h</span>
            <span className="ok">CLEAR</span>
          </div>
        </div>)}
      </div>
    </div>;
  }

  if (scenario === 'speeding') {
    return <div className="right-tab-inner">
      {snap.speedingEvents.length === 0 ? (
        <div className="findings-empty">
          <Gauge size={28}/>
          <h3>Monitoring for speed violations</h3>
          <p>Go to the Triggers tab to simulate a speeding vehicle detection.</p>
          <button className="demo-btn primary" onClick={() => demo.triggerSpeeding()}>
            <Gauge size={13}/> Trigger speeding vehicle
          </button>
        </div>
      ) : (
        <>
          <div className="findings-header"><h3><Gauge size={14}/> Speed Enforcement Active</h3><p>{snap.speedingEvents.length} violation(s) detected · {snap.summons.length} summon(s) issued</p></div>
          <SpeedingWorkflow demo={demo} onSelect={onSelectSpeeding}/>
          {snap.summons.length > 0 && <SummonSummary demo={demo}/>}
        </>
      )}
    </div>;
  }

  // multi_accident
  return <div className="right-tab-inner">
    {snap.accidents.length === 0 ? (
      <div className="findings-empty">
        <Siren size={28}/>
        <h3>No active accidents</h3>
        <p>Go to the Triggers tab to simulate single or multi-junction accidents.</p>
        <div style={{display: 'flex', flexDirection: 'column', gap: 6, marginTop: 12}}>
          <button className="demo-btn primary" onClick={() => demo.triggerMultiAccident()}>
            <Siren size={13}/> Run collision + fire sequence
          </button>
          <button className="demo-btn" onClick={() => demo.triggerAccident(undefined, 'critical')}>
            <Siren size={13}/> Single critical accident
          </button>
        </div>
      </div>
    ) : (
      <>
        <div className="findings-header"><h3><Siren size={14}/> Multi-Incident Response</h3><p>{snap.accidents.length} active incident(s) · {snap.responders.filter((r: any) => r.status !== 'available').length} unit(s) dispatched</p></div>
        <MultiAccidentWorkflow demo={demo} onSelect={onSelectAccident}/>
      </>
    )}
  </div>;
}

function SummonSummary({demo}: {demo: DemoEngine}) {
  const snap = demo.getSnapshot();
  return <div className="summon-summary">
    <h3><Shield size={14}/> JPJ Summons ({snap.summons.length})</h3>
    <div className="summon-list">
      {snap.summons.map((sum: any) => <div key={sum.summonId} className="summon-row">
        <span className="plate-display">{sum.vehiclePlate}</span>
        <span>{sum.speedKmh} km/h</span>
        <span className="warn">+{sum.excessKmh}</span>
        <span className="jpj-fine-small">RM {sum.fineAmount}</span>
        <span className={`summon-status ${sum.status}`}>{sum.status === 'issued' ? 'ISSUED' : 'PENDING'}</span>
      </div>)}
    </div>
  </div>;
}

// ─── Active alerts ───
function ActiveAlerts({demo, onSelectSpeeding, onSelectAccident}: {demo: DemoEngine; onSelectSpeeding: (ev: SpeedingEvent) => void; onSelectAccident: (acc: AccidentIncident) => void}) {
  const snap = demo.getSnapshot();
  const speedingActive = snap.speedingEvents.filter((e: any) => e.status !== 'summon_issued');
  const accidentsActive = snap.accidents.filter((a: any) => a.status !== 'resolved');
  if (!speedingActive.length && !accidentsActive.length) return null;
  return <div className="active-alerts">
    <div className="active-alerts-head"><Bell size={13}/> ACTIVE ALERTS ({speedingActive.length + accidentsActive.length})</div>
    {speedingActive.map((ev: any) => <button key={ev.id} className="alert-card sev-speeding" onClick={() => onSelectSpeeding(ev)}>
      <Gauge size={14}/>
      <div><b>SPEEDING · {ev.vehiclePlate}</b><small>{ev.speedKmh} km/h · {ev.junctionName.split('×')[0].trim()}</small></div>
      <ArrowUpRight size={13}/>
    </button>)}
    {accidentsActive.map((acc: any) => <button key={acc.id} className={`alert-card sev-${acc.severity}`} onClick={() => onSelectAccident(acc)}>
      <Siren size={14}/>
      <div><b>{acc.severity.toUpperCase()} · {acc.junctionName.split('×')[0].trim()}</b><small>{acc.type} · {acc.vehiclesInvolved} veh</small></div>
      <ArrowUpRight size={13}/>
    </button>)}
  </div>;
}

// ─── Detail panel ───
function DetailPanel({title, onClose, children}: {title: string; onClose: () => void; children: React.ReactNode}) {
  return <div className="detail-panel">
    <div className="detail-head"><span>{title}</span><button onClick={onClose}><X size={14}/></button></div>
    {children}
  </div>;
}

function SpeedingDetailExpanded({ev, demo}: {ev: SpeedingEvent; demo: DemoEngine}) {
  const snap = demo.getSnapshot();
  const summon = snap.summons.find((su: any) => su.vehiclePlate === ev.vehiclePlate);
  return <div className="speeding-detail-expanded">
    <div className="speeding-camera-large">
      <div className="camera-overlay-large">
        <div className="bbox-large">
          <span className="bbox-plate">{ev.vehiclePlate}</span>
          <span className="bbox-speed">{ev.speedKmh} km/h</span>
        </div>
      </div>
      <div className="camera-hud-large">
        <span>{ev.cameraId} · {ev.junctionName}</span>
        <span>{new Date(ev.detectedAt * 1000).toLocaleString('en-MY', {timeZone: 'Asia/Kuala_Lumpur'})}</span>
      </div>
    </div>
    <div className="speeding-detail-meta">
      <div><span>Plate</span><strong className="plate-display">{ev.vehiclePlate}</strong></div>
      <div><span>Vehicle</span><strong>{ev.vehicleColor} {ev.vehicleModel}</strong></div>
      <div><span>Speed</span><strong className="danger">{ev.speedKmh} km/h</strong></div>
      <div><span>Limit</span><strong>{ev.limitKmh} km/h</strong></div>
      <div><span>Over by</span><strong className="warn">+{ev.speedKmh - ev.limitKmh} km/h</strong></div>
      <div><span>Risk</span><strong>{ev.riskScore}/100</strong></div>
    </div>
    {summon && <div className="summon-mini">
      <div className="summon-mini-head"><Shield size={11}/> JPJ SUMMON {summon.referenceNo}</div>
      <div className="summon-mini-grid">
        <span>Fine: <b>RM {summon.fineAmount}</b></span>
        <span>Points: <b>{summon.demeritPoints}</b></span>
        <span>Status: <b className="jpj-status">{summon.status === 'issued' ? 'ISSUED' : 'PENDING'}</b></span>
      </div>
    </div>}
  </div>;
}

function AccidentDetailExpanded({acc, demo}: {acc: AccidentIncident; demo: DemoEngine}) {
  const snap = demo.getSnapshot();
  const responders = snap.responders.filter((r: any) => r.assignedIncident === acc.id);
  return <div className="accident-detail-expanded">
    <div className="accident-detail-sev">
      <span className={`sev-badge ${acc.severity}`}>{acc.severity.toUpperCase()}</span>
      <span>Priority #{acc.aiAnalysis.triagePriority}</span>
    </div>
    <h3>{acc.type}</h3>
    <div className="accident-detail-meta">
      <div><span>Location</span><strong>{acc.junctionName}</strong></div>
      <div><span>Lat/Lon</span><strong>{acc.position.lat.toFixed(4)}, {acc.position.lon.toFixed(4)}</strong></div>
      <div><span>Vehicles</span><strong>{acc.vehiclesInvolved}</strong></div>
      <div><span>Casualties</span><strong>{acc.estimatedCasualties}</strong></div>
    </div>
    <div className="accident-detail-ai">
      <span className="ai-chip-demo">SERA AI ANALYSIS</span>
      <p>{acc.aiAnalysis.severityReason}</p>
      <p className="ai-rec">{acc.aiAnalysis.recommendation}</p>
    </div>
    <div className="accident-detail-hospital">
      <span className="micro">NEAREST HOSPITAL</span>
      <strong>{acc.nearestHospital.name}</strong>
      <div className="hospital-mini">{acc.nearestHospital.distanceKm} km · ETA {acc.nearestHospital.etaMin} min · {acc.nearestHospital.hasTraumaUnit ? 'Trauma unit' : 'No trauma unit'} · {acc.nearestHospital.icuBeds} ICU beds</div>
    </div>
    {acc.mers999Ref && <div className="accident-detail-mers">
      <span className="micro">MERS999</span>
      <strong>Ref: {acc.mers999Ref}</strong>
      <span className={`mers-status st-${acc.mers999Status}`}>{acc.mers999Status}</span>
    </div>}
    {responders.length > 0 && <div className="accident-detail-responders">
      <span className="micro">DISPATCHED UNITS</span>
      {responders.map((r: any) => <div key={r.id} className="responder-mini"><b>{r.callsign}</b><span>{r.org}</span><span className={`st-${r.status}`}>{r.status}</span></div>)}
    </div>}
  </div>;
}

// ─── Event timeline ───
function EventTimeline({demo}: {demo: DemoEngine}) {
  const snap = demo.getSnapshot();
  const events: {time: number; label: string; type: string}[] = [];
  for (const ev of snap.speedingEvents) {
    events.push({time: ev.detectedAt, label: `Speeding: ${ev.vehiclePlate} ${ev.speedKmh} km/h`, type: 'speeding'});
    const summon = snap.summons.find((su: any) => su.vehiclePlate === ev.vehiclePlate);
    if (summon) events.push({time: summon.issuedAt, label: `JPJ Summon: ${summon.referenceNo} · RM ${summon.fineAmount}`, type: 'summon'});
  }
  for (const acc of snap.accidents) {
    events.push({time: acc.detectedAt, label: `Accident: ${acc.severity} at ${acc.junctionName.split('×')[0].trim()}`, type: acc.severity});
    if (acc.confirmedAt) events.push({time: acc.confirmedAt, label: `Confirmed → MERS999 triggered`, type: 'confirmed'});
    if (acc.mers999Ref) events.push({time: acc.confirmedAt || acc.detectedAt, label: `MERS999: ${acc.mers999Ref} → ${acc.nearestHospital.name}`, type: 'mers'});
  }
  for (const alert of snap.alerts) {
    events.push({time: alert.sentAt, label: `${alertTypeShort(alert.type)}: ${alert.message.slice(0, 80)}`, type: 'alert'});
  }
  events.sort((a, b) => b.time - a.time);
  const recent = events.slice(0, 20);

  return <div className="event-timeline">
    <span className="timeline-label"><Radio size={10}/> EVENT LOG</span>
    <div className="timeline-scroll">
      {recent.length === 0 && <span className="timeline-empty">No events yet — switch to a scenario and trigger an event.</span>}
      {recent.map((e, i) => <div key={i} className={`timeline-event type-${e.type}`}>
        <span className="timeline-time">{new Date(e.time * 1000).toLocaleTimeString('en-GB', {hour12: false, timeZone:'Asia/Kuala_Lumpur'})}</span>
        <span className="timeline-text">{e.label}</span>
      </div>)}
    </div>
  </div>;
}

function alertTypeShort(type: string): string {
  return {vms: 'VMS', cell_broadcast: 'CELL', waze: 'WAZE', hospital_notify: 'HOSP'}[type] || type.toUpperCase();
}
