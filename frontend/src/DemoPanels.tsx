import {Activity, AlertTriangle, CheckCircle2, Clock, Gauge, Radio, Shield, Siren, Zap, Car} from 'lucide-react';
import type {DemoEngine, DemoScenario} from './demoData';

const SCENARIO_LABELS: Record<DemoScenario, {label: string; icon: any}> = {
  normal: {label: 'Normal Traffic', icon: Car},
  speeding: {label: 'Speed Enforcement', icon: Gauge},
  multi_accident: {label: 'Multi-Incident Response', icon: Siren},
};

export function ScenarioSwitcher({demo, current}: {demo: DemoEngine; current: DemoScenario}) {
  return <div className="scenario-switcher">
    {(Object.keys(SCENARIO_LABELS) as DemoScenario[]).map(key => {
      const cfg = SCENARIO_LABELS[key];
      const Icon = cfg.icon;
      return <button key={key} className={`scenario-btn ${current === key ? 'active' : ''}`} onClick={() => demo.setScenario(key)}>
        <Icon size={14}/> <span>{cfg.label}</span>
      </button>;
    })}
  </div>;
}

export function PipelineStrip({demo}: {demo: DemoEngine}) {
  const stage = demo.pipelineStage;
  const stages = [
    {id: 'sense', label: 'Sense', sub: 'cameras · 5G uplink'},
    {id: 'understand', label: 'Understand', sub: 'AI analysis · triage'},
    {id: 'act', label: 'Act', sub: 'dispatch · alerts · JPJ'},
    {id: 'learn', label: 'Learn', sub: 'resolved · heatmap'},
  ];
  const order = ['sense', 'understand', 'act', 'learn'];
  const currentIdx = order.indexOf(stage);
  return <div className="pipeline-strip">
    {stages.map((s, idx) => {
      const cls = idx < currentIdx ? 'done' : idx === currentIdx ? 'on' : '';
      return <div key={s.id} className={`pipe-stage ${cls}`}>
        <span className="pipe-stage-num">{idx + 1}</span>
        <div><b>{s.label}</b><em>{s.sub}</em></div>
      </div>;
    })}
  </div>;
}

export function KpiGrid({demo}: {demo: DemoEngine}) {
  const totalVehicles = demo.junctions.reduce((a, j) => a + j.vehicleCount, 0);
  const avgSpeed = Math.round(demo.junctions.reduce((a, j) => a + j.avgSpeed, 0) / demo.junctions.length);
  const activeIncidents = demo.accidents.filter(a => a.status !== 'resolved').length + demo.speedingEvents.filter(e => e.status !== 'summon_issued').length;
  const issuedSummons = demo.summons.length;
  const dispatchedUnits = demo.responders.filter(r => r.status !== 'available' && r.status !== 'returning').length;

  return <div className="kpi-grid">
    <div className="kpi-tile"><div className="kpi-icon"><Car size={15}/></div><div><span>Vehicles tracked</span><strong>{totalVehicles}</strong></div></div>
    <div className="kpi-tile"><div className="kpi-icon"><Activity size={15}/></div><div><span>Avg speed</span><strong>{avgSpeed}<small> km/h</small></strong></div></div>
    <div className="kpi-tile"><div className="kpi-icon"><AlertTriangle size={15}/></div><div><span>Active incidents</span><strong className={activeIncidents > 0 ? 'danger' : ''}>{activeIncidents}</strong></div></div>
    <div className="kpi-tile"><div className="kpi-icon"><Shield size={15}/></div><div><span>Summons issued</span><strong>{issuedSummons}</strong></div></div>
    <div className="kpi-tile"><div className="kpi-icon"><Radio size={15}/></div><div><span>Units dispatched</span><strong className={dispatchedUnits > 0 ? 'warn' : ''}>{dispatchedUnits}</strong></div></div>
    <div className="kpi-tile"><div className="kpi-icon"><CheckCircle2 size={15}/></div><div><span>Resolved</span><strong className="ok">{demo.totalResolved}</strong></div></div>
    <div className="kpi-tile"><div className="kpi-icon"><Clock size={15}/></div><div><span>False alarms blocked</span><strong className="ok">{demo.falseAlarmsBlocked}</strong></div></div>
    <div className="kpi-tile"><div className="kpi-icon"><Siren size={15}/></div><div><span>MERS999 dispatched</span><strong>{demo.accidents.filter(a => a.mers999Status === 'dispatched').length}</strong></div></div>
  </div>;
}

export function JunctionGrid({demo, onSelect}: {demo: DemoEngine; onSelect: (id: string) => void}) {
  return <div className="junction-grid">
    <div className="junction-grid-head"><span>JUNCTION MONITORING</span><small>{demo.junctions.length} live cameras</small></div>
    <div className="junction-grid-body">
      {demo.junctions.map(j => <button key={j.id} className={`junction-tile ${j.status}`} onClick={() => onSelect(j.id)}>
        <div className="junction-tile-head"><span className="junction-id">{j.id}</span><span className={`signal-dot ${j.signalPhase.toLowerCase()}`}/></div>
        <div className="junction-tile-name">{j.name}</div>
        <div className="junction-tile-stats">
          <span><Car size={9}/> {j.vehicleCount}</span>
          <span>{j.avgSpeed} km/h</span>
          <span className={`junction-status ${j.status}`}>{j.status.toUpperCase()}</span>
        </div>
      </button>)}
    </div>
  </div>;
}

export function TriggerPanel({demo}: {demo: DemoEngine}) {
  return <div className="trigger-panel">
    <div className="trigger-head"><span>DEMO TRIGGERS</span><small>Click to simulate events</small></div>
    <div className="trigger-buttons">
      {demo.scenario === 'speeding' && <button className="demo-btn primary" onClick={() => demo.triggerSpeeding()}>
        <Gauge size={13}/> Trigger speeding vehicle
      </button>}
      {demo.scenario === 'multi_accident' && <>
        <button className="demo-btn primary" onClick={() => demo.triggerMultiAccident()}>
          <Siren size={13}/> Run collision + fire sequence
        </button>
        <button className="demo-btn" onClick={() => demo.triggerAccident(undefined, 'critical')}>
          <AlertTriangle size={13}/> Single critical accident
        </button>
        <button className="demo-btn" onClick={() => demo.triggerAccident(undefined, 'moderate')}>
          <Zap size={13}/> Single moderate accident
        </button>
      </>}
      {demo.scenario === 'normal' && <div className="trigger-empty">Switch to a scenario to trigger events</div>}
    </div>
  </div>;
}
