import {Html,Line} from '@react-three/drei';
import {useFrame} from '@react-three/fiber';
import {useRef} from 'react';
import type {Camera,Group} from 'three';
import {Vector3} from 'three';

function Box({at,size,color='#34353b',glow=false}:any){return <mesh position={at} castShadow receiveShadow><boxGeometry args={size}/><meshStandardMaterial color={color} roughness={.75} emissive={glow?color:'#000000'} emissiveIntensity={glow?.8:0}/></mesh>}
function Tree({x,z}:any){return <group position={[x,0,z]}><Box at={[0,.4,0]} size={[.13,.8,.13]} color="#6d5140"/><mesh position={[0,1.02,0]}><icosahedronGeometry args={[.48,0]}/><meshStandardMaterial color="#516354" roughness={1}/></mesh><Box at={[0,.11,0]} size={[.7,.22,.7]} color="#34353a"/></group>}
function Bench({x,z}:any){return <group position={[x,0,z]}><Box at={[0,.3,0]} size={[.95,.1,.34]} color="#a07951"/><Box at={[0,.54,-.19]} size={[.95,.33,.06]} color="#a07951"/>{[-.34,.34].map(a=><Box key={a} at={[a,.15,0]} size={[.07,.3,.3]} color="#35363b"/>)}</group>}
function Signal({x,z,green}:any){return <group position={[x,0,z]}><Box at={[0,.08,0]} size={[.35,.16,.35]} color="#62666b"/><Box at={[0,.9,0]} size={[.07,1.8,.07]} color="#898a8b"/><Box at={[.37,1.76,0]} size={[.78,.06,.06]} color="#898a8b"/><Box at={[.7,1.51,.03]} size={[.2,.48,.18]} color="#16171b"/>{[0,1,2].map(i=><mesh key={i} position={[.7,1.66-i*.14,.131]}><circleGeometry args={[.045,12]}/><meshBasicMaterial color={i===0?(!green?'#ff4c48':'#502628'):i===2?(green?'#93ffb9':'#243f2d'):'#73552d'}/></mesh>)}</group>}
function Crossing({x,z,rotate=false}:any){return <group position={[x,.035,z]} rotation={[0,rotate?Math.PI/2:0,0]}>{Array.from({length:7},(_,i)=><Box key={i} at={[0,0,-1.35+i*.45]} size={[.8,.012,.22]} color="#dad4c7"/>)}</group>}
function Callout({point,anchor,title,detail,tone='amber',priority=false,sceneLabels}:any){
const colors:Record<string,string>={purple:'#c283ff',cyan:'#73d8e5',amber:'#efb75c',danger:'#ff766f'};
const color=colors[tone]||colors.amber;
const connector=useRef<Group>(null);const line=useRef<any>(null);const label=useRef<HTMLDivElement>(null);const endpoint=useRef(new Vector3());
useFrame(({camera,size})=>{
  if(connector.current)connector.current.visible=!!label.current&&label.current.style.visibility==='visible';
  if(priority&&label.current&&line.current){
    const x=Number(label.current.dataset.avoidX||0),y=Number(label.current.dataset.avoidY||0);
    // Fiber resolves newer Three declarations than the scene's installed types.
    const sceneCamera=camera as unknown as Camera;
    const end=endpoint.current.set(anchor[0],anchor[1],anchor[2]).project(sceneCamera);
    end.x+=x*2/size.width;end.y-=y*2/size.height;
    end.unproject(sceneCamera);
    line.current.geometry.setPositions([...point,point[0],1,point[2],end.x,end.y,end.z]);
  }
});
return <><group ref={connector} visible={false}><Line ref={line} points={[point,[point[0],1,point[2]],anchor]} color={color} lineWidth={1}/><mesh position={point}><sphereGeometry args={[.07,10,8]}/><meshBasicMaterial color={color}/></mesh></group><Html portal={priority?sceneLabels:undefined} position={anchor} center zIndexRange={[6,0]}><div ref={label} data-scene-label data-scene-priority={priority?'true':undefined} className={`diorama-callout ${tone}`}><b>{title}</b><span>{detail}</span></div></Html></>}

export default function UrbanDetails({s,route,sceneLabels}:any){const blocked=!!s.traffic?.blocked&&!s.cleared;const crossingConflict=route.startsWith('route_')&&!s.responses?.find((r:any)=>r.id===route)?.safe;return <>
{/* A raised model base gives the district a clear, deliberate silhouette. */}
<Box at={[0,-.39,0]} size={[47,.6,37]} color="#202027"/><Box at={[0,-.105,0]} size={[47.2,.035,37.2]} color="#4a3930"/>
{[-7,-.8,10,20].flatMap((x,i)=>[-5,5].map(z=><group key={`${x}:${z}`}><Box at={[x,.07,z]} size={[i===0?7:5.6,.15,5.6]} color="#48494c"/><Box at={[x,.16,z]} size={[i===0?6.8:5.4,.03,5.4]} color="#555559"/>{[-2.1,-1.4,-.7,0,.7,1.4,2.1].map(a=><Box key={a} at={[x+a,.185,z+2.4]} size={[.015,.01,.5]} color="#88847b"/>)}</group>))}
{[-10,-2,7,14].flatMap(x=>[-2.5,2.5].map(z=><Tree key={`${x}:${z}`} x={x} z={z}/>))}
<Bench x={-5.5} z={3}/><Bench x={10} z={3}/><Bench x={-7} z={-3}/>
<Signal x={2.1} z={-2.2} green={s.traffic?.signal==='GREEN'}/><Signal x={6} z={2.3} green={s.traffic?.signal==='GREEN'}/><Signal x={2.1} z={2.3} green={s.traffic?.signal!=='GREEN'}/>
<Crossing x={1.6} z={0}/><Crossing x={6.5} z={0}/><Crossing x={4} z={-2.5} rotate/><Crossing x={4} z={2.5} rotate/>
{/* Local bus shelter, bollards and utility cabinets. */}
<group position={[-7,.18,-3]}><Box at={[0,.6,-.3]} size={[1.5,1.2,.07]} color="#64716f"/><Box at={[0,1.28,0]} size={[1.8,.12,.9]} color="#383b40"/>{[-.72,.72].map(x=><Box key={x} at={[x,.64,0]} size={[.06,1.28,.06]} color="#bab7ac"/>)}<Box at={[0,.3,0]} size={[1.3,.08,.3]} color="#ac967b"/></group>
{[-1,0,1].map(i=><Box key={i} at={[8+i*.55,.42,2.4]} size={[.1,.7,.1]} color="#b5a894"/>)}
<Box at={[8,.45,3.1]} size={[.55,.6,.4]} color="#757772"/>
{/* Hatched emergency access bay sits under V17. */}
{Array.from({length:5},(_,i)=><Line key={i} points={[[-.6+i*.38,.055,.1],[-.25+i*.38,.055,1.4]]} color="#ff8a22" lineWidth={1} transparent opacity={.4}/>)}
<Callout point={s.scene?.spillback_point||[-4,.4,-.8]} anchor={[-8,2.6,-1.2]} title="01 / SPILLBACK" detail={blocked?`${s.traffic?.queue||0} vehicles · queued upstream`:'No spillback detected'} tone="amber" priority sceneLabels={sceneLabels}/>
<Callout point={[.3,.5,.8]} anchor={[1.2,2.8,3.4]} title={blocked?'02 / BLOCKED LANE':'02 / CRITICAL ACCESS'} detail={blocked?`${s.hazard?.vehicle_id||'Unidentified vehicle'} · protected access occupied`:'Emergency lane monitored'} tone={blocked?'danger':'cyan'}/>
<Callout point={[4,.1,2.4]} anchor={[7.6,1.7,5]} title={crossingConflict?'03 / CROSSING CONFLICT':'03 / CROSSING'} detail={crossingConflict?'Route preview · constraints failed':'Pedestrian access protected'} tone={crossingConflict?'danger':'purple'}/>
</>}
