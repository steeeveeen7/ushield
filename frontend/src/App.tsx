import {lazy,Suspense,useEffect,useState} from 'react';
import {AlertTriangle,Command,Navigation,Monitor,Shield,Signal} from 'lucide-react';
const CommandHUD=lazy(()=>import('./CommandHUD'));
const CommandHUDDemo=lazy(()=>import('./CommandHUDDemo'));
import {FieldOfficer} from './FieldPages';
import {api,session} from './api';
import {demoEngine} from './demoData';
const initial:any={scenario:'normal',tick:0,verdict:'NORMAL',vehicles:[],traffic:{},evidence:[],projection:[],responses:[],link:{},timeline:[],copilot:'Connecting to operations service…',approved:false,cleared:false,metrics:{}};
const fieldPath=/^\/(field|edge|marshal)(\/|$)/.test(location.pathname);
const demoPath=!fieldPath;
if(!fieldPath && (location.hash==='#live'||new URLSearchParams(location.search).has('live'))){
 const url=new URL(location.href);
 if(url.hash==='#live')url.hash='';
 url.searchParams.delete('live');
 history.replaceState(null,'',url.pathname+url.search+url.hash);
}
export default function App(){
const [auth,setAuth]=useState(demoPath?{token:'demo',role:'operator'}:session);const[s,setS]=useState(initial);const[view,setView]=useState(fieldPath?'field':'command');const[busy,setBusy]=useState(false);const[err,setErr]=useState('');const[connected,setConnected]=useState(demoPath);const[rtt,setRtt]=useState<number|null>(null);
const [demoMode,setDemoMode]=useState(demoPath);
useEffect(()=>{
 if(fieldPath||demoMode||auth)return;
 let active=true;
 api('/session/operator','POST',{}).then(d=>{if(active){sessionStorage.setItem('ushield-session',JSON.stringify(d));setAuth(d);setErr('');}}).catch(e=>{if(active)setErr(e.message)});
 return()=>{active=false};
},[auth,demoMode]);

useEffect(()=>{const end=()=>{sessionStorage.removeItem('ushield-session');setAuth(null);setConnected(false)};window.addEventListener('ushield-session-ended',end);return()=>window.removeEventListener('ushield-session-ended',end)},[]);
useEffect(()=>{if(!auth||demoMode)return;let ws:WebSocket|undefined;let retry:number;let ping:number;let ended=false;
 const connect=()=>{ws=new WebSocket(`${location.protocol==='https:'?'wss':'ws'}://${location.host}/ws/ui`);ws.onopen=()=>{ws?.send(JSON.stringify({token:auth.token}));ping=window.setInterval(()=>{if(ws?.readyState===1)ws.send(JSON.stringify({type:'ping',sent_at:Date.now()}))},5000)};ws.onmessage=e=>{const d=JSON.parse(e.data);if(d.type==='pong'){setRtt(Date.now()-d.sent_at);return}setS(d);setConnected(true)};ws.onclose=e=>{setConnected(false);clearInterval(ping);if(e.code===4401){window.dispatchEvent(new Event('ushield-session-ended'));return}if(!ended)retry=window.setTimeout(connect,1500)}};connect();return()=>{ended=true;ws?.close();clearTimeout(retry);clearInterval(ping)}},[auth,demoMode]);
const act=async(fn:()=>Promise<any>)=>{setBusy(true);setErr('');try{const d=await fn();if(d?.verdict)setS(d)}catch(e:any){setErr(e.message)}finally{setBusy(false)}};
const current=auth?.role==='operator'?view:'field';
useEffect(()=>{if(current!=='field'||!auth||!connected||demoMode)return;const task=s.tasks?.find((t:any)=>t.incident_id===s.incident_id&&t.status==='assigned'&&!t.received_at);if(task)api(`/tasks/${task.id}/received`,'POST',{plan_version:task.plan_version,idempotency_key:`received-${task.id}`}).catch(()=>{});},[s.tasks,s.incident_id,auth,connected,current,demoMode]);
if(demoMode&&auth?.role==='operator')return <Suspense fallback={<div style={{color:'#aaa',padding:40,fontFamily:'monospace'}}>Loading demo…</div>}><CommandHUDDemo demo={demoEngine} backendState={s} act={act} api={api} busy={busy}/></Suspense>;
if(!auth)return <div className="access-page"><div className="field-card access-card"><Shield size={28}/>{fieldPath?<><h2>Your field workspace.</h2><p>Open the field access link shared by the command operator.</p><a className="field-secondary" href="/">Go to command centre</a></>:<><h2>{err?'Command centre unavailable':'Opening command centre…'}</h2><p>{err||'Connecting to the operations service.'}</p>{err&&<button className="field-primary" onClick={()=>location.reload()}>Retry connection</button>}<button className="field-secondary" onClick={()=>{setDemoMode(true);setAuth({token:'demo',role:'operator'})}}>Open demo</button></>}</div></div>;
return <div className={`app ${current==='command'?'immersive-app':'field-app'}`}><aside className="rail"><div className="brand-mark"><Shield size={20}/></div>{auth.role==='operator'&&<><button aria-label="Command centre" className={current==='command'?'active':''} onClick={()=>setView('command')}><Command/></button><button aria-label="Field officer" className={current==='field'?'active':''} onClick={()=>setView('field')}><Navigation/></button><button aria-label="Demo mode" title="Demo mode" style={{marginTop:8}} onClick={()=>setDemoMode(true)}><Monitor size={18}/></button></>}<div className="rail-bottom"><span className="online-dot" style={{opacity:connected?1:.3}}/></div></aside><main><header className="topbar"><div className="wordmark"><div className="eyebrow">AI URBAN SAFETY COPILOT</div><h1>U-SHIELD <span> / </span>{current==='command'?'COMMAND CENTRE':'FIELD OFFICER'}</h1></div><div className="header-right"><div className="link-chip"><Signal size={15}/><b>{connected?s.link?.type:'RECONNECTING'}</b><span className="header-rtt">UI RTT {rtt??'—'} ms</span></div><button className="avatar" title="End this session" onClick={()=>window.dispatchEvent(new Event('ushield-session-ended'))}>{auth.role==='operator'?'OP':'FO'}</button></div></header>{err&&<div role="alert" className="error-banner"><AlertTriangle size={15}/>{err}</div>}{!connected&&!demoMode&&<div className="connection-warning">Connecting to shared state. Actions resume when connected.</div>}<Suspense fallback={<div className="field-page">Loading workspace…</div>}>{current==='command'?<CommandHUD s={s} act={act} api={api} busy={busy||!connected}/>:<FieldOfficer s={s} act={act} api={api} busy={busy||!connected}/>}</Suspense></main></div>
}
