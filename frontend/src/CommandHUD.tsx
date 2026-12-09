import {useEffect,useRef,useState} from 'react';

import {Activity,ArrowLeft,ArrowUpRight,Bell,Camera,Expand,Layers,Settings,Wifi} from 'lucide-react';

import JunctionScene from './JunctionScene';

import IncidentCard from './IncidentCard';

import DemoControls from './DemoControls';

import {AgentPanel,DeviceSetup,ResponseWorkflow} from './WorkflowPanels';

import ResponseDemoPanel from './ResponseDemoPanel';

import {MeasurementPanel,MonitoringBaseline,TelemetryEvidence} from './MonitoringEvidence';

import {SpeedingNotification,SpeedingDetails} from './SpeedingAlert';
import IncidentCamera from './IncidentCamera';
import NetworkEvidencePanel from './NetworkEvidencePanel';
import SeraPanel from './SeraPanel';
import {operatorStatus} from './operatorStatus';



export default function CommandHUD({s,act,api,busy}:any) {

  const status=operatorStatus(s);

  const sceneLabels=useRef<HTMLDivElement>(null);

  const workspace=useRef<HTMLDivElement>(null);

  const alertButton=useRef<HTMLButtonElement>(null);

  const [details,setDetails]=useState(false);
  const [speedDetails,setSpeedDetails]=useState(false);
  const [cameraOpen,setCameraOpen]=useState(false);
  const previousCameraFocus=useRef('overview');
  const openCamera=()=>{previousCameraFocus.current=focus;setFocus('camera');setCameraOpen(true)};
  const closeCamera=()=>{setCameraOpen(false);setFocus(previousCameraFocus.current)};
  const speedAlert=s.speed_alerts?.at(-1);

  const [focus,setFocus]=useState('overview');

  const [route,setRoute]=useState('');

  const [reduced,setReduced]=useState(()=>matchMedia('(prefers-reduced-motion: reduce)').matches);

  const [fullscreen,setFullscreen]=useState(false);

  const [fullError,setFullError]=useState('');

  const hasAlert=['WATCH','INCIDENT','UNVERIFIED','RESOLVING','CLEARED'].includes(s.verdict);

  useEffect(()=>{setDetails(false);setCameraOpen(false);setSpeedDetails(false);setRoute('');setFocus(s.scenario==='hospital_response'?'response':'overview')},[s.run_id]);

  useEffect(()=>{if(s.cleared||s.verdict==='UNVERIFIED')setRoute('')},[s.cleared,s.verdict]);

  useEffect(()=>{const fn=()=>setFullscreen(!!document.fullscreenElement);document.addEventListener('fullscreenchange',fn);return()=>document.removeEventListener('fullscreenchange',fn)},[]);

  useEffect(()=>{if(details)workspace.current?.focus()},[details]);

  const closeDetails=()=>{setDetails(false);requestAnimationFrame(()=>alertButton.current?.focus())};

  return <div className={`mission-control ${details?'investigation-open':'monitoring-overview'}`}>

    <div ref={sceneLabels} className="scene-label-layer"/>

    <JunctionScene onIncidentCamera={openCamera} s={s} focus={focus} route={route} reduced={reduced} sceneLabels={sceneLabels}/>

    <div className="world-vignette"/>

    {!details&&<>

      <div className="mission-heading"><span className="mission-kicker"><i/> HOSPITAL ACCESS / SECTOR 01</span><h2>Hospital access</h2><p className={`site-status ${status.tone}`}><i/>{status.title}</p><span className="site-demo-note">Simulated site · Kuala Lumpur</span></div>

      <div className="mission-tools"><DemoControls s={s} act={act} api={api} busy={busy} reduced={reduced} setReduced={setReduced}/><button title={fullscreen?'Exit fullscreen':'Enter fullscreen'} aria-label={fullscreen?'Exit fullscreen':'Enter fullscreen'} onClick={async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();setFullError('')}catch{setFullError('Fullscreen unavailable in this browser')}}}><Expand size={15}/></button><details className="overview-setup"><summary aria-label="Field access and settings"><Settings size={16}/></summary><div><DeviceSetup s={s} api={api} act={act}/><button className="field-secondary" onClick={()=>{setSpeedDetails(false);setDetails(true)}}>View monitoring measurements</button></div></details></div>

      <div className="hud-left"><div className="hud-caption">SITE AT A GLANCE <span>{s.link?.status||'OFFLINE'}</span></div>{[

        {label:'Average approach speed',value:s.traffic?.approach_speed_kmh??'—',unit:'km/h',icon:<Activity/>},

        {label:'Vehicles in view',value:s.source_status?.some((source:any)=>source.kind==='camera_vehicle_tracks'&&source.status==='fresh') ? (s.vehicles||[]).length : '—',unit:'vehicles',icon:<Layers/>},

        {label:'Queued vehicles',value:s.traffic?.queue??'—',unit:'vehicles',icon:<Layers/>},

        {label:'Camera observation age',value:s.link?.freshness_s??'—',unit:'seconds',icon:<Wifi/>},

      ].map(m=><div className="telemetry-tile" key={m.label}><div className="metric-glyph">{m.icon}</div><div><span>{m.label}</span><strong>{m.value}<small>{m.unit}</small></strong></div></div>)}<MonitoringBaseline s={s}/></div>

      <div className="camera-dock">{s.incident_id&&<button onClick={openCamera}><Camera size={13}/><span>INCIDENT CAMERA</span></button>}<button className={['overview','response'].includes(focus)?'selected':''} onClick={()=>setFocus(s.scene?.enabled?'response':'overview')}>01 <span>OVERVIEW</span></button>{hasAlert&&<button className={focus==='incident'?'selected':''} onClick={()=>setFocus('incident')}>02 <span>LOCATE VEHICLE</span></button>}<button className={focus==='crossing'?'selected':''} onClick={()=>setFocus('crossing')}>03 <span>CROSSING</span></button></div>

      <div className="incident-notification-region" aria-live="polite" aria-atomic="true">{!hasAlert&&speedAlert&&<SpeedingNotification alert={speedAlert} buttonRef={alertButton} onOpen={()=>{setSpeedDetails(true);setDetails(true)}}/>}{hasAlert&&<button ref={alertButton} className={`incident-notification ${status.tone}`} onClick={()=>{setSpeedDetails(false);setDetails(true)}} aria-label={`${status.title}. Open incident details`}><span className="notification-icon"><Bell size={21}/></span><span><small>{s.cleared?'INCIDENT UPDATE':'ACCESS ALERT'} · Emergency entrance 01</small><strong>{status.title}</strong><span>{status.action}</span>{s.sera&&<span className="sera-notification"><strong>{s.sera.source==='agent'?'SERA · AI copilot':'System rules'}</strong>{s.sera.title}</span>}<b>Open incident details <ArrowUpRight size={15}/></b></span></button>}</div>

    </>}

    {details&&<div className="incident-workspace" ref={workspace} tabIndex={-1} role="region" aria-label="Incident investigation" onKeyDown={e=>{if(e.key==='Escape')closeDetails()}}>

      <header className="workspace-header"><button className="workspace-back" onClick={closeDetails}><ArrowLeft size={18}/> Back to live site</button><div><span>COMMAND CENTRE / EMERGENCY ACCESS 01</span><h2>{speedDetails?'Speeding event':hasAlert?'Incident investigation':'Monitoring measurements'}</h2></div><span className={`workspace-status ${speedDetails?'danger':status.tone}`}>{speedDetails?'Speeding detected':status.title}</span></header>

      <div className="workspace-grid">{speedDetails&&speedAlert?<SpeedingDetails alert={speedAlert}/>:<><div className="workspace-primary">{hasAlert&&<IncidentCard s={s} onOpenCamera={openCamera} onLocate={()=>{setFocus('incident');closeDetails()}}/>}{hasAlert&&<SeraPanel s={s} api={api} act={act} busy={busy}/ >}{s.incident_id&&<ResponseWorkflow s={s} api={api} act={act} busy={busy} route={route} setRoute={setRoute} setFocus={setFocus}/>}<ResponseDemoPanel s={s}/>{route&&<button className="field-secondary" onClick={closeDetails}>View selected route on live site</button>}</div><div className="workspace-secondary">{hasAlert&&<><button className="field-secondary" onClick={openCamera}><Camera size={16}/> Open incident camera</button><TelemetryEvidence s={s}/><NetworkEvidencePanel s={s} api={api} act={act} busy={busy}/></>}<MonitoringBaseline s={s}/><MeasurementPanel s={s} api={api} act={act} busy={busy}/><AgentPanel s={s} api={api} act={act} busy={busy}/></div></>}</div>

    </div>}

    {cameraOpen&&<IncidentCamera key={s.run_id} s={s} api={api} act={act} busy={busy} onClose={closeCamera}/>}
    {fullError&&<div className="world-footer" role="alert"><span>{fullError}</span></div>}

  </div>;

}

