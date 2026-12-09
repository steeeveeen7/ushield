import {ArrowUpRight,Gauge} from 'lucide-react';

export function SpeedingNotification({alert,onOpen,buttonRef}:any) {
  const active=alert.fresh&&alert.status==='above_limit';
  return <button ref={buttonRef} className={`speed-alert-card ${active?'active':'recorded'}`} onClick={onOpen} aria-label={`Speeding recorded for ${alert.vehicle_id}, ${alert.speed_kmh} kilometres per hour, limit ${alert.limit_kmh}. Review evidence.`}>
    <span className="speed-alert-heading"><Gauge size={15}/>{active?'Speeding detected':'Speed event recorded'}<ArrowUpRight size={14}/></span>
    <span className="speed-alert-reading"><strong>{alert.speed_kmh}<small> km/h</small></strong><span>Limit {alert.limit_kmh} km/h</span></span>
    <span className="speed-alert-location">{alert.vehicle_id} · Hospital internal road</span>
    <span className="speed-alert-state">{!alert.fresh?'Observation stale':active?'Car highlighted in red':'Now below limit'} · {new Date(alert.observed_at*1000).toLocaleTimeString()}</span>
    <span className="speed-alert-footer">Simulated · System rules <b>View evidence</b></span>
  </button>;
}

export function SpeedingDetails({alert}:any) {
  return <section className="glass-card telemetry-evidence"><div className="card-eyebrow">SPEEDING EVENT <small>SYSTEM RULES</small></div><h3>{alert.vehicle_id} exceeded the site limit</h3><p>A timestamped speed observation exceeded the configured limit for at least one second. Comparing with the actual limit avoids flagging a car merely because it is faster than its neighbours.</p><dl>{[
    ['Recorded speed',`${alert.speed_kmh} km/h`],['Configured site limit',`${alert.limit_kmh} km/h`],
    ['Observed persistence',`${alert.duration_s} seconds`],['Detection time',new Date(alert.observed_at*1000).toLocaleTimeString()],
    ['Location',`Internal road · x ${alert.position.x}m, z ${alert.position.z}m`],['Source',alert.source_id],
    ['Latest observation',!alert.fresh?'Vehicle observation is stale':alert.status==='above_limit'?'Still above limit':'Subsequently observed below limit'],
  ].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl><p><strong>Suggested response:</strong> Review the evidence and inform the site traffic team if intervention is needed. This speed alert does not authorize diversion or vehicle control.</p><details><summary>Evidence reference</summary><p>{alert.observation_id}</p></details><p className="workflow-muted">Simulated vehicle telemetry. The speed limit and persistence threshold are prototype settings. This event was detected by rules, not by SERA.</p></section>;
}
