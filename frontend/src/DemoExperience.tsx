import {ArrowUpRight, Play, RotateCcw, ScanLine} from 'lucide-react';
import type {DemoEngine, DemoScenario} from './demoData';

export function DemoGuide({demo, open}: {demo: DemoEngine; open: () => void}) {
  const snap = demo.getSnapshot();
  const speed = snap.speedingEvents[snap.speedingEvents.length - 1];
  const accidents = [...snap.accidents].sort((a,b) => a.aiAnalysis.triagePriority - b.aiAnalysis.triagePriority);
  const steps = snap.scenario === 'speeding'
    ? [{title:'Detect & track', text:speed ? `${speed.vehiclePlate} · ${speed.speedKmh} km/h in a ${speed.limitKmh} zone` : 'Camera tracks speed and reads the number plate.', done:!!speed},
       {title:'Prepare evidence', text:'Link plate, speed, camera and junction to one report.', done:!!speed && speed.status !== 'detected'},
       {title:'Send to JPJ', text:speed?.status === 'summon_issued' ? 'Demo summons created. Open evidence for the reference.' : 'Submit the findings and receive a demo summons reference.', done:!!speed && ['submitted_jpj','summon_issued'].includes(speed.status)}]
    : snap.scenario === 'multi_accident'
    ? [{title:'Detect at each junction',text:`${accidents.length} incidents detected · each gets its own case.`,done:accidents.length>0},
       {title:'Assess & confirm',text:'Explain severity, rank urgency and identify required resources.',done:accidents.length>0 && accidents.every(a=>!!a.confirmedAt)},
       {title:'Coordinate response',text:'Send confirmed cases to MERS999; notify hospitals and track units.',done:accidents.length>0 && accidents.every(a=>a.mers999Status==='dispatched')}]
    : [{title:'Watch the district',text:'Four junctions, moving vehicles and signal conditions.',done:true},
       {title:'Explore the 3D scene',text:'Drag to rotate the camera and scroll to zoom into traffic.',done:false},
       {title:'Start a scenario',text:'Choose speeding or accidents above, then run the scenario.',done:false}];
  const run=()=>{if(snap.scenario==='speeding') demo.triggerSpeeding(); else if(snap.scenario==='multi_accident') demo.triggerMultiAccident();};
  return <aside className="demo-guide"><div className="guide-eyebrow"><ScanLine size={15}/> SERA / DEMO GUIDE <span>SIMULATION</span></div>
    <h2>{snap.scenario==='normal'?'A clear view of the city':snap.scenario==='speeding'?'From detection to evidence':'Every incident. One response view.'}</h2>
    <p className="guide-intro">{snap.scenario==='normal'?'Start here. Explore the map, inspect traffic, then introduce an event.':'Run the scenario and watch each step update automatically.'}</p>
    <ol className="guide-steps">{steps.map((s,i)=><li key={s.title} className={s.done?'complete':''}><span>{s.done?'✓':i+1}</span><div><b>{s.title}</b><p>{s.text}</p></div></li>)}</ol>
    {snap.scenario!=='normal' && <button className="guide-run" onClick={run}><Play size={15}/>{speed||accidents.length?'Run another event':snap.scenario==='speeding'?'Simulate speeding vehicle':'Simulate collision + fire'}</button>}
    <div className="guide-actions"><button onClick={open}>Open findings <ArrowUpRight size={14}/></button><button title="Reset current scenario" onClick={()=>demo.setScenario(snap.scenario as DemoScenario)}><RotateCcw size={14}/> Reset</button></div>
    {accidents.length>0 && <div className="guide-cases"><span className="guide-eyebrow">RESPONSE PRIORITY</span>{accidents.map(a=><button key={a.id} onClick={open}><i className={a.severity}/><div><b>{a.junctionId} · {a.severity}</b><small>{a.nearestHospital.name}</small><small>{a.status.replaceAll('_',' ')}{a.ambulanceEta ? ` · ETA ${Math.ceil(a.ambulanceEta/60)} min`:''}</small></div><ArrowUpRight size={14}/></button>)}</div>}
    <p className="guide-footnote">Scripted AI assessment · simulated JPJ, MERS999 and hospital handoffs.</p>
  </aside>;
}
