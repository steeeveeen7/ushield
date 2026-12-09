import {useFrame} from '@react-three/fiber';
import {Line} from '@react-three/drei';
import {useLayoutEffect,useRef} from 'react';
import type {Group,Mesh} from 'three';
import {VehiclePlayback} from './vehiclePlayback';

export function AmbulanceBody({reduced,arrived}:any){
  const light=useRef<Mesh>(null);
  useFrame(({clock})=>{if(light.current)light.current.visible=reduced||arrived||Math.floor(clock.elapsedTime*3)%2===0;});
  return <group>
    <mesh position={[-.12,.25,0]}><boxGeometry args={[.82,.4,.46]}/><meshStandardMaterial color="#e4e9e3" roughness={.5}/></mesh>
    <mesh position={[.4,.21,0]}><boxGeometry args={[.3,.32,.46]}/><meshStandardMaterial color="#cbdcda"/></mesh>
    <mesh position={[.42,.34,0]}><boxGeometry args={[.2,.12,.47]}/><meshStandardMaterial color="#214752"/></mesh>
    <mesh position={[-.12,.48,0]}><boxGeometry args={[.36,.05,.3]}/><meshStandardMaterial color="#304b58"/></mesh>
    <mesh ref={light} position={[-.12,.52,0]}><boxGeometry args={[.3,.045,.24]}/><meshBasicMaterial color={arrived?'#547b80':'#69caff'}/></mesh>
    {[-1,1].map(side=><group key={side}>
      <mesh position={[-.12,.15,side*.237]}><boxGeometry args={[.81,.07,.015]}/><meshStandardMaterial color="#217080"/></mesh>
      <mesh position={[-.12,.32,side*.24]}><boxGeometry args={[.07,.22,.018]}/><meshBasicMaterial color="#217080"/></mesh>
      {[-1,1].map(arm=><mesh key={arm} position={[-.12+arm*.07,.32,side*.24]}><boxGeometry args={[.07,.07,.018]}/><meshBasicMaterial color="#217080"/></mesh>)}
      {[-.35,.34].map(x=><mesh key={x} position={[x,.1,side*.22]} rotation={[Math.PI/2,0,0]}><cylinderGeometry args={[.09,.09,.05,10]}/><meshStandardMaterial color="#20252b"/></mesh>)}
    </group>)}
    {[-.15,.15].map(z=><mesh key={z} position={[.555,.18,z]}><boxGeometry args={[.02,.06,.075]}/><meshBasicMaterial color="#fff1bf"/></mesh>)}
  </group>;
}

function Person({color='#ff993e',verified=false}:any){
  return <group>
    <mesh position={[0,.57,0]}><sphereGeometry args={[.11,10,8]}/><meshStandardMaterial color="#cfad88"/></mesh>
    <mesh position={[0,.67,0]}><cylinderGeometry args={[.13,.13,.055,10]}/><meshStandardMaterial color={verified?'#8fc9ad':'#e5dfcb'}/></mesh>
    <mesh position={[0,.36,0]}><boxGeometry args={[.24,.3,.16]}/><meshStandardMaterial color={color}/></mesh>
    <mesh position={[0,.37,.087]}><boxGeometry args={[.24,.055,.015]}/><meshBasicMaterial color="#e8ecc4"/></mesh>
    {[-1,1].map(side=><group key={side}>
      <mesh position={[side*.065,.12,0]}><boxGeometry args={[.08,.24,.09]}/><meshStandardMaterial color="#28343b"/></mesh>
      <mesh position={[side*.16,.34,0]} rotation={[0,0,side*.13]}><boxGeometry args={[.065,.26,.07]}/><meshStandardMaterial color={color}/></mesh>
    </group>)}
  </group>;
}

function Cone({x,z}:any){return <group position={[x,.04,z]}><mesh position={[0,.02,0]}><boxGeometry args={[.24,.04,.24]}/><meshStandardMaterial color="#303039"/></mesh><mesh position={[0,.16,0]}><coneGeometry args={[.1,.28,8]}/><meshStandardMaterial color="#f68e2d"/></mesh><mesh position={[0,.18,0]}><cylinderGeometry args={[.048,.066,.055,8]}/><meshBasicMaterial color="#e5e1ca"/></mesh></group>;}

export default function ResponseScene({s,reduced}:any){
  const scene=s.scene;
  const motion=useRef(new VehiclePlayback()).current;
  const marshal=useRef<Group>(null);
  useLayoutEffect(()=>{
    if(scene?.enabled && scene.marshal)motion.push(s.run_id,String(scene.time_s),scene.time_s,[scene.marshal],performance.now());
  },[scene?.time_s,s.run_id,motion]);
  useFrame(()=>{
    const pose=motion.sample('MARSHAL',performance.now(),reduced);
    if(marshal.current&&pose){marshal.current.position.set(pose.x,.2,pose.z);marshal.current.rotation.y=pose.heading*Math.PI/180;}
  });
  if(!scene?.enabled)return null;
  const active=scene.active_route&&scene.routes[scene.active_route];
  return <group>
    <group position={[-3.8,.18,3.8]}>
      <mesh position={[0,.24,0]}><boxGeometry args={[.36,.48,.3]}/><meshStandardMaterial color="#34505a"/></mesh>
      <mesh position={[0,.52,0]}><sphereGeometry args={[.09,10,8]}/><meshBasicMaterial color={scene.security?.verified?'#82d1ae':'#81b8d6'}/></mesh>
    </group>
    <group position={[-3.4,.2,3]}><Person color={scene.security?.verified?'#368d83':'#49738b'} verified={scene.security?.verified}/></group>
    <group ref={marshal} position={[-3.4,.2,3.8]}><Person/></group>
    {scene.cones_deployed&&[.2,.8,1.4].map(z=><Cone key={z} x={-10.9} z={z}/>)}
    {active&&<Line points={active.map(([x,z]:number[])=>[x,.09,z])} color="#8ddabd" lineWidth={3} transparent opacity={.8}/>}
    <Line points={[[-6.45,.21,2.05],[-5.15,.21,2.05],[-5.15,.21,3.2],[-6.45,.21,3.2],[-6.45,.21,2.05]]} color="#8aaeb4" lineWidth={1.5}/>
    {Array.from({length:Math.min(4,scene.pedestrians_b||0)},(_,i)=><group key={i} position={[1.95,.2,2.3+i*.29]} scale={.7}><Person color="#9599b8"/></group>)}
  </group>;
}
