import {useEffect,useRef,useState} from 'react';
import {Camera,X} from 'lucide-react';
import NetworkEvidencePanel from './NetworkEvidencePanel';

export default function IncidentCamera({s,onClose,api,act,busy}:any) {
  const dialog=useRef<HTMLDialogElement>(null);
  const video=useRef<HTMLVideoElement>(null);
  const [error,setError]=useState('');
  const camera=(s.source_status||[]).find((source:any)=>source.kind==='camera_vehicle_tracks');
  useEffect(()=>{
    const element=dialog.current;const player=video.current;let stream:MediaStream|undefined;let cancelled=false;
    setError('');
    element?.showModal();
    try {
      const canvas=document.querySelector<HTMLCanvasElement>('.city-world canvas');
      if(!canvas?.captureStream)throw new Error('Camera preview is unavailable in this browser. Use the timestamped telemetry in incident details.');
      stream=canvas.captureStream(15);
      if(player){player.srcObject=stream;void player.play().catch(()=>{if(!cancelled)setError('Select Play to start the simulated camera view.')});}
    }catch(e:any){setError(e.message)}
    return()=>{cancelled=true;stream?.getTracks().forEach(track=>track.stop());if(player)player.srcObject=null;element?.close();};
  },[]);
  return <dialog ref={dialog} className="incident-camera-dialog" aria-labelledby="incident-camera-title" onCancel={e=>{e.preventDefault();onClose()}}>
    <header><div><span><Camera size={15}/> INCIDENT CAMERA · ACCESS 01</span><h2 id="incident-camera-title">Hospital entrance</h2></div><button className="camera-close" onClick={onClose} aria-label="Close incident camera"><X size={20}/></button></header>
    <div className="incident-camera-layout"><section><div className="camera-video-wrap"><video ref={video} autoPlay muted playsInline controls aria-label="Live local rendering of the simulated incident"/><span className="camera-demo-badge">SIMULATED LOCAL FEED</span><div className="camera-telemetry-overlay"><strong>{camera?.status==='fresh'?'Observations updating':'Observation feed stale / unavailable'}</strong><span>{camera?.id||'CAM_ACCESS_01'} · telemetry at {camera?.observed_at?new Date(camera.observed_at*1000).toLocaleTimeString():'unknown'}</span></div></div>{error&&<p role="status">{error}</p>}<p className="camera-disclosure">Live capture of the local 3D simulation, not a roadside camera or transmitted 5G video. The view uses the same observations as the detector and is not independent verification.</p><div className="camera-incident-facts"><span>Vehicle <b>{s.hazard?.vehicle_id||'Not identified'}</b></span><span>Stationary <b>{s.traffic?.dwell_s??0}s</b></span><span>Evidence <b>{s.evidence_quality?.status||'unknown'}</b></span></div></section><NetworkEvidencePanel s={s} api={api} act={act} busy={busy}/></div>
  </dialog>;
}
