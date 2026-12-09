import {useEffect,useRef,useState} from 'react';
import {session} from './api';

export default function NetworkEvidencePanel({s,api,act,busy}:any) {
  const [transport,setTransport]=useState('unverified');
  const [uploading,setUploading]=useState(false);
  const [progress,setProgress]=useState('');
  const [error,setError]=useState('');
  const [preview,setPreview]=useState('');
  const alive=useRef(true);
  const previewUrl=useRef('');
  const input=useRef<HTMLInputElement>(null);
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;if(previewUrl.current)URL.revokeObjectURL(previewUrl.current)}},[]);
  const q=s.network_priority?.session;
  const transfers=(s.evidence_transfers||[]).filter((item:any)=>item.incident_id===s.incident_id);
  const latest=transfers.at(-1);
  useEffect(()=>{if(previewUrl.current){URL.revokeObjectURL(previewUrl.current);previewUrl.current='';}setPreview('');},[latest?.id]);
  async function upload(file:File) {
    setUploading(true);setError('');setProgress('Uploading evidence…');
    try {
      if(file.size>25*1024*1024)throw new Error('Use an MP4 or WebM clip up to 25 MB.');
      const started=performance.now();
      const record=await api(`/evidence/clips?transport=${transport}`,'POST',file);
      const elapsed=Math.max(.1,performance.now()-started);
      await api(`/evidence/clips/${record.id}/receipt`,'POST',{elapsed_ms:elapsed});
      if(alive.current)setProgress(`Uploaded ${(record.bytes/1024/1024).toFixed(2)} MB in ${(elapsed/1000).toFixed(2)}s`);
    } catch(e:any) { if(alive.current){setError(e.message);setProgress('');} }
    finally { if(alive.current){setUploading(false);if(input.current)input.current.value='';} }
  }
  async function playClip() {
    if(!latest)return;
    const response=await fetch(`/api/attachments/${encodeURIComponent(latest.id)}`,{headers:{Authorization:`Bearer ${session()?.token}`}});
    if(!response.ok)throw new Error('Evidence clip could not be loaded');
    const blob=await response.blob();
    if(!alive.current)return;
    if(previewUrl.current)URL.revokeObjectURL(previewUrl.current);
    previewUrl.current=URL.createObjectURL(blob);setPreview(previewUrl.current);
  }
  return <section className="glass-card network-evidence-panel"><div className="card-eyebrow">INCIDENT EVIDENCE DELIVERY <small>MOCK QoD</small></div>
    <h3>Evidence when it matters</h3><div className={`priority-status ${q?.status||'idle'}`} role="status"><strong>Priority session: {q?.status||'not requested'}</strong><span>SIMULATED · no network resources provisioned</span></div>
    <p>Normal monitoring exchanges telemetry. An access investigation automatically requests a 60-second incident-evidence priority session in the mock adapter.</p>
    {q&&<details><summary>Mock request details</summary><p>{q.profile} · {q.flow}</p><p>Requested {new Date(q.requested_at*1000).toLocaleTimeString()} · expires {new Date(q.expires_at*1000).toLocaleTimeString()}</p><small>{q.id}</small></details>}
    {session()?.role==='operator'&&<div className="network-mock-controls"><label>Mock operator response<select disabled={busy} value={s.conditions?.qod_mode||'available'} onChange={e=>act(()=>api('/demo/conditions','POST',{qod_mode:e.target.value}))}><option value="available">Available</option><option value="rejected">Rejected</option><option value="unavailable">Unavailable</option></select></label>{q&&['expired','rejected','unavailable'].includes(q.status)&&<button className="field-secondary" disabled={busy} onClick={()=>act(()=>api('/network/priority/retry','POST',{}))}>Retry simulated request</button>}</div>}
    <details className="clip-upload-controls"><summary>Upload a real recorded clip</summary><p>The upload below is real. Capture time, network type and 5G QoS are not verified. It does not automatically confirm the incident.</p><label>Connection used (self-reported)<select disabled={uploading} value={transport} onChange={e=>setTransport(e.target.value)}><option value="unverified">Unknown / unverified</option><option value="wifi">Wi-Fi</option><option value="4g">4G</option><option value="5g">5G</option></select></label><label>Recorded clip · MP4 / WebM, up to 25 MB<input ref={input} disabled={busy||uploading} type="file" accept="video/mp4,video/webm" onChange={e=>{const file=e.target.files?.[0];if(file)void upload(file)}}/></label><span role="status">{progress}</span>{error&&<p role="alert" className="field-error">{error}</p>}</details>
    {latest&&<div className="transfer-result"><strong>Latest recorded evidence</strong><p>{(latest.bytes/1024/1024).toFixed(2)} MB · {latest.transport_label.toUpperCase()} (unverified)</p><p>{latest.client_upload_ms!=null?`${(latest.client_upload_ms/1000).toFixed(2)}s application upload · ${latest.application_upload_mbps} Mbps`:'Waiting for client upload timing'}</p><small>Includes application/server overhead; this is not a radio-speed or 5G benchmark.</small><button className="field-secondary" disabled={busy} onClick={()=>act(playClip)}>Play uploaded evidence</button></div>}
    {transfers.length>1&&<details className="upload-comparison"><summary>Compare recorded uploads ({transfers.length})</summary><p>Use the same clip hash for repeated 4G/5G comparisons. Connection labels are self-reported; results include server and device overhead.</p><div className="upload-table-wrap"><table><thead><tr><th>Clip hash</th><th>Connection</th><th>MB</th><th>Seconds</th></tr></thead><tbody>{[...transfers].reverse().slice(0,6).map((item:any)=><tr key={item.id}><td>{item.sha256?.slice(0,8)||'Unknown'}</td><td>{item.transport_label.toUpperCase()}</td><td>{(item.bytes/1024/1024).toFixed(2)}</td><td>{item.client_upload_ms!=null?(item.client_upload_ms/1000).toFixed(2):'Pending'}</td></tr>)}</tbody></table></div></details>}
    {preview&&<video className="uploaded-evidence-video" src={preview} controls playsInline onError={()=>setError('The stored file is not playable in this browser. Try a supported MP4 or WebM encoding.')}/>}
  </section>;
}
