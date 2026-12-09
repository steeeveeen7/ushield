import type {DemoEngine} from './demoData';
const phases=[
  ['Vehicle accelerates','Follow the highlighted car as it increases speed from 36 km/h.'],
  ['Camera measures speed','Compare the tracked speed with the 50 km/h limit.'],
  ['Read number plate','The simulated plate reader isolates and reads the vehicle plate.'],
  ['Capture evidence','Save the plate, measured speed, camera, location and time in one case.'],
  ['Submit findings to JPJ','Send the evidence package to the simulated enforcement service.'],
  ['Summons created','A demo reference is returned and linked to the captured evidence.']
];
export default function SpeedingDemoStage({demo,open}: {demo:DemoEngine;open:()=>void}) {
  const ev=demo.speedingEvents.at(-1)!;
  const age=Math.max(0,demo.clock-ev.detectedAt);
  const stage=Math.min(5,Math.floor(age/5));
  const speed=Math.round(36+(ev.speedKmh-36)*Math.min(1,age/5));
  const receipt=demo.summons.find(s=>s.evidenceRef===ev.id);
  return <aside className="demo-guide speeding-director"><div className="guide-eyebrow">SPEED ENFORCEMENT <span>SIMULATED</span></div><h2>{phases[stage][0]}</h2><p className="guide-intro">{phases[stage][1]}</p>
    <div className={`enforcement-feed phase-${stage}`}><div className="enforcement-feed-head"><span>{ev.cameraId}</span><span>{stage>=3?'CAPTURE SAVED':'LIVE TRACK · V01'}</span></div>
      {stage>=3 && ev.evidencePhoto ? <img src={ev.evidencePhoto} alt="Illustrated simulated camera evidence showing the vehicle and captured plate"/> : <div className="camera-car-scene"><div className="camera-road"/><div className="camera-demo-car"><i/><b>{stage>=2 ? (age>=14 ? ev.vehiclePlate : ev.vehiclePlate.slice(0,Math.max(1,Math.floor(age-10)*2))+'…') : 'TRACK V01'}</b></div>{stage===2 && <div className="plate-reader-line"/>}</div>}
      <span className="feed-simulation-label">ILLUSTRATED CAMERA SIMULATION</span>
    </div>
    <div className="enforcement-telemetry"><div><small>{stage<3?'TRACKED SPEED':'RECORDED SPEED'}</small><strong>{speed}<em> km/h</em></strong></div><div><small>ROAD LIMIT</small><strong>50<em> km/h</em></strong></div></div>
    <div className="plate-readout"><small>NUMBER PLATE</small><b>{stage>=3?ev.vehiclePlate:stage===2?'Reading plate…':'Awaiting capture'}</b></div>
    <ol className="enforcement-stages">{phases.map(([title],i)=><li className={i<stage?'done':i===stage?'current':''} key={title}><span>{i<stage?'✓':i+1}</span>{title}{i===stage && <small>{stage===5?'COMPLETE':'IN PROGRESS'}</small>}</li>)}</ol>
    {receipt && <div className="demo-reference"><small>JPJ DEMO REFERENCE</small><b>{receipt.referenceNo}</b></div>}
    <div className="guide-actions"><button onClick={open}>Open evidence & report ↗</button>{stage===5 && <button onClick={()=>{demo.setScenario('speeding');demo.triggerSpeeding();}}>Replay demo</button>}</div>
    <p className="guide-footnote">Scripted vision and plate recognition. Agency actions are simulated.</p>
  </aside>;
}
