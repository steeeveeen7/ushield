import {Sparkles} from 'lucide-react';

export default function SeraPanel({s,api,act,busy}:any) {
  const sera=s.sera;
  const agent=s.agent||{};
  if(!sera)return null;
  return <section className="glass-card sera-panel" aria-label="SERA AI copilot">
    <div className="sera-identity"><span className="sera-avatar"><Sparkles size={21}/></span><div><strong>SERA <small>AI copilot</small></strong><p>{sera.full_name}</p></div><span className={`sera-source ${sera.source}`}>{sera.source==='agent'?'AI activity':'System rules'}</span></div>
    <div className="sera-decision" role="status"><h3>{sera.title}</h3><p>{sera.detail}</p></div>
    {s.verification&&<div className="sera-verification"><strong>{s.verification.required?'Field verification needed':s.verification.ready?'Evidence checks passed':'Checking observations'}</strong><p>{s.verification.reason}</p>{s.verification.ready&&<small>Evidence checks are performed by system policy. A field report is requested when automatic evidence is insufficient.</small>}</div>}
    {sera.actions?.length>0&&<ol className="sera-actions">{[...sera.actions].reverse().map((item:any)=><li key={item.id}><span className="sera-action-dot"/><div><strong>SERA · {item.label}</strong><small>{new Date(item.at*1000).toLocaleTimeString()} · {item.status}{item.revision!==s.evidence_revision?' · Earlier evidence version':''}</small>{item.status==='rejected'&&<p>{String(item.result)}</p>}</div></li>)}</ol>}
    {!s.approved&&!s.cleared&&<button className="field-secondary" disabled={busy||!s.incident_id||agent.status==='running'||agent.status==='unconfigured'||agent.calls>=5} onClick={()=>act(()=>api('/agent/run','POST'))}>{agent.status==='running'?'SERA is investigating…':agent.status==='unconfigured'?'SERA is not connected':'Ask SERA to review current evidence'}</button>}
    <p className="sera-authority">{sera.authorization}</p>
  </section>;
}
