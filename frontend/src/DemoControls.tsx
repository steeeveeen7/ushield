import {useEffect, useRef} from 'react';
import {ChevronDown, Play, SlidersHorizontal} from 'lucide-react';

const scenarios = ['hospital_response','normal','red_light','dropoff','obstruction','authorised_stop','stale_data','reroute_trap','no_queue'];
export default function DemoControls({s, act, api, busy, reduced, setReduced}: any) {
  const menu = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const closeOutside = (event: PointerEvent) => {if(menu.current && !menu.current.contains(event.target as Node)) menu.current.open = false;};
    const escape = (event: KeyboardEvent) => {if(event.key === 'Escape' && menu.current?.open){menu.current.open = false;menu.current.querySelector('summary')?.focus();}};
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', escape);
    return () => {document.removeEventListener('pointerdown', closeOutside);document.removeEventListener('keydown', escape);};
  }, []);
  return <details className="demo-controls" ref={menu}>
    <summary><SlidersHorizontal size={13}/> Demo controls <ChevronDown size={12}/></summary>
    <div className="demo-popover">
      <div className="demo-popover-heading">SCENARIO REPLAY<span>SIMULATED</span></div>
      <label>Scenario<select disabled={busy} value={s.scenario} onChange={event=>act(()=>api(`/scenario/${event.target.value}/start`,'POST',{seed:42}))}>{scenarios.map(name=><option key={name} value={name}>{name.replaceAll('_',' ').replace(/\b\w/g,c=>c.toUpperCase())}</option>)}</select></label>
      <button className="demo-start" disabled={busy} onClick={()=>act(()=>api('/demo/conditions','POST',{paused:!s.conditions?.paused}))}><Play size={13}/>{s.conditions?.paused?'Resume replay':'Pause replay'}</button>
      <button className="demo-restart" disabled={busy} onClick={()=>act(()=>api(`/scenario/${s.scenario}/start`,'POST',{seed:42}))}>Restart scenario</button>
      <div className="demo-preferences"><label><span>Reduce motion</span><input type="checkbox" checked={reduced} onChange={event=>setReduced(event.target.checked)}/></label>
      {['camera_stale','sensor_conflict','route_b_closed','route_c_closed',...(s.scene?.enabled?[]:['obstacle_removed'])].map(name=><label key={name}><span>{name.replaceAll('_',' ')}</span><input type="checkbox" checked={!!s.conditions?.[name]} onChange={e=>act(()=>api('/demo/conditions','POST',{[name]:e.target.checked}))} disabled={busy}/></label>)}
      {['b','c'].map(route=><label key={route}>Crossing {route.toUpperCase()}<input type="number" min="0" max="100" value={s.conditions?.[`crossing_${route}`]??0} onChange={e=>act(()=>api('/demo/conditions','POST',{[`crossing_${route}`]:Number(e.target.value)}))} disabled={busy}/></label>)}</div>
      <p>{s.scene?.enabled?'Recover V17 from the field screen after approval and arrival.':'Synthetic traffic · operator approval required'}</p>
    </div>
  </details>;
}
