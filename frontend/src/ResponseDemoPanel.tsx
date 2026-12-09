import {Check,Navigation,Shield,Truck} from 'lucide-react';

export default function ResponseDemoPanel({s}:any){
  const scene=s.scene;
  if(!scene?.enabled)return null;
  const task=[...(s.tasks||[])].reverse().find((t:any)=>t.incident_id===s.incident_id&&t.status!=='superseded');
  const steps=[
    {name:'Evidence verified',done:s.verification?.ready},
    {name:'Operator approves',done:s.approved},
    {name:'Marshal arrives',done:task&&['on_site','closed'].includes(task.status)},
    {name:'Vehicle recovered',done:scene.recovery.status==='parked'},
    {name:'Clearance confirmed',done:s.cleared},
    {name:'Ambulance admitted',done:scene.ambulance.status==='arrived'},
  ];
  const active=steps.findIndex(step=>!step.done);
  return <section className="glass-card response-demo-card" aria-label="Hospital response progress">
    <div className="card-eyebrow"><span><Navigation size={12}/> COORDINATED RESPONSE</span><small>SIMULATED SCENE</small></div>
    <h4>{scene.stage==='held'?'Response held':scene.stage==='complete'?'Emergency access restored':steps[active]?.name||'Response complete'}</h4>
    <p className="response-demo-message" role="status">{scene.message}</p>
    <div className="response-demo-roles"><span><Shield size={12}/> Verification <b>{s.verification?.ready?(s.verification.basis==='sensor_evidence'?'Sensor checks passed':'Field report received'):'Needs field check'}</b></span><span><Truck size={12}/> Ambulance <b>{scene.ambulance.status}</b></span></div>
    <ol className="response-demo-steps">{steps.map((step,i)=><li key={step.name} className={step.done?'done':i===active?'current':''}><span>{step.done?<Check size={11}/>:i+1}</span>{step.name}</li>)}</ol>
    {task?.ack_timeout_reported&&task.status==='assigned'&&<p className="response-demo-hold">Marshal acknowledgement is overdue. Contact your site supervisor before proceeding.</p>}
    <small className="workflow-muted">Phone reports and approvals are real app actions. Responders, cones and vehicle movements are simulated.</small>
  </section>;
}
