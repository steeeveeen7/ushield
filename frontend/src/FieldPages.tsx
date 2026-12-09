import {useEffect, useRef, useState} from 'react';
import {AlertTriangle, ArrowUpRight, Crosshair, Radio, Smartphone, Wifi} from 'lucide-react';

import NetworkEvidencePanel from './NetworkEvidencePanel';
import {FieldEvidence,Marshal} from './FieldWorkflows';

function DeviceLocation({s,api,act,busy}: any) {
  const securityMode=true;
  const [watch,setWatch] = useState(false);
  const [sending,setSending] = useState(false);
  const [error,setError] = useState('');
  const [last,setLast] = useState<any>(null);
  const sequence = useRef(0);
  const inFlight = useRef(false);
  useEffect(()=>{
    if(!watch)return;
    let active=true;
    if(!navigator.geolocation){setError('Location is unavailable in this browser.');setWatch(false);return;}
    const id=navigator.geolocation.watchPosition(async pos=>{
      if(inFlight.current)return;
      inFlight.current=true;
      const c=pos.coords;
      const payload={vehicle_id:'FIELD_OFFICER',seq:++sequence.current,lat:c.latitude,lon:c.longitude,speed_ms:c.speed??0,heading:c.heading??0,acc_m:c.accuracy,net:(navigator as any).connection?.type||'device-reported'};
      try{await api('/telemetry','POST',payload);if(active){setLast({...payload,at:Date.now(),source:'Device GPS'});setError('');}}catch(e:any){if(active)setError(e.message);}finally{inFlight.current=false;}
    },err=>{if(active){setError(err.message||'Could not read location.');setWatch(false);}}, {enableHighAccuracy:true,maximumAge:1000});
    return()=>{active=false;navigator.geolocation.clearWatch(id);};
  },[watch,securityMode]);
  const sample=async()=>{setSending(true);setError('');const payload={vehicle_id:'FIELD_OFFICER',seq:++sequence.current,lat:3.139,lon:101.6869,speed_ms:.2,heading:87,acc_m:8,net:'manual-demo'};try{await api('/telemetry','POST',payload);setLast({...payload,at:Date.now(),source:'Sample event'});}catch(e:any){setError(e.message);}finally{setSending(false);}};
  return <section><details className="optional-telemetry"><summary>Optional device location</summary><div className="field-layout"><article className="field-card"><div className="field-card-heading"><span><Radio size={14}/> TELEMETRY TRANSMITTER</span><span className={`field-badge ${watch?'safe':''}`}>{watch?'GPS ACTIVE':'STANDBY'}</span></div>
      <div className={`device-orbit ${watch?'active':''}`}><div><Radio size={32}/></div></div>
      <div className="device-status"><h3>{watch?(last?.source==='Device GPS'?'Sharing device location':'Waiting for GPS fix'):'Ready when you are'}</h3><p>{watch?'Location updates are sent while this session is active.':'Start a GPS session or send a sample event to try the connection.'}</p></div>
      {error&&<div className="field-error" role="alert"><AlertTriangle size={15}/>{error}</div>}
      <button className="field-primary" onClick={()=>{setError('');setWatch(!watch);}}><Radio size={15}/>{watch?'Stop GPS transmission':'Start GPS transmission'}</button>
      <button className="field-secondary" disabled={sending||watch} onClick={sample}><ArrowUpRight size={15}/>{sending?'Sending event…':'Send sample GPS event'}</button>
      <p className="field-help">GPS requires location permission and HTTPS or localhost. Sample events use demo coordinates.</p>
    </article><aside className="field-side"><section className="field-card"><div className="field-card-heading"><span><Crosshair size={14}/> LAST RECEIVED INPUT</span></div>
      <div className="device-metrics">{[{label:'Latitude',value:last?last.lat.toFixed(6):'—',unit:'°'},{label:'Longitude',value:last?last.lon.toFixed(6):'—',unit:'°'},{label:securityMode?'Device speed':'Vehicle speed',value:last?(last.speed_ms*3.6).toFixed(1):'—',unit:'km/h'},{label:'GPS accuracy',value:last?last.acc_m.toFixed(0):'—',unit:'m'}].map(m=><div key={m.label}><span>{m.label}</span><strong>{m.value}<small>{m.unit}</small></strong></div>)}</div>
      <div className="device-receipt"><span>Source <b>{last?.source||'No input yet'}</b></span><span>Received <b>{last?new Date(last.at).toLocaleTimeString():'—'}</b></span><span>Sequence <b>{last?`#${last.seq}`:'—'}</b></span></div>
    </section><div className="field-context"><Wifi size={15}/><div><strong>Device-reported connection</strong><p>{last?.net||'Network type not reported'}. This label does not verify a 5G connection.</p></div></div></aside></div></details>

  </section>;
}

export function FieldOfficer({s,api,act,busy}:any) {
  return <section className="field-page"><div className="field-page-heading"><span className="field-kicker"><Smartphone size={13}/> FIELD OFFICER</span><h2>Verify. Respond. Confirm<span>.</span></h2><p>Submit current observations, receive approved instructions and confirm access is clear.</p></div><div className="field-officer-workflow"><FieldEvidence key={s.run_id} s={s} api={api} act={act} busy={busy}/><NetworkEvidencePanel s={s} api={api} act={act} busy={busy}/><Marshal s={s} api={api} act={act} busy={busy}/><DeviceLocation s={s} api={api} act={act} busy={busy}/></div></section>;
}
