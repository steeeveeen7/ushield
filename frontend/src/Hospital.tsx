import {useEffect,useMemo} from 'react';
import {CanvasTexture,MeshBasicMaterial,Shape,ShapeGeometry,SRGBColorSpace} from 'three';

function Box({at,size,color,glow=false}:{at:[number,number,number];size:[number,number,number];color:string;glow?:boolean}){
  return <mesh position={at} castShadow receiveShadow><boxGeometry args={size}/><meshStandardMaterial color={color} roughness={.7} emissive={glow?color:'#000000'} emissiveIntensity={glow?.25:0}/></mesh>;
}

// Local canvas lettering keeps the landmark readable without remote fonts/assets.
function useSign(text:string,background:string,color:string){
  const material=useMemo(()=>{
    const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=160;
    const context=canvas.getContext('2d')!;
    context.fillStyle=background;context.fillRect(0,0,1024,160);
    context.fillStyle=color;context.textAlign='center';context.textBaseline='middle';
    context.font='700 76px "Segoe UI", Arial, sans-serif';context.fillText(text,512,82,960);
    const image=new CanvasTexture(canvas);image.colorSpace=SRGBColorSpace;image.anisotropy=4;
    return new MeshBasicMaterial({map:image,toneMapped:false});
  },[text,background,color]);
  useEffect(()=>()=>{material.map?.dispose();material.dispose();},[material]);
  return material;
}

export default function Hospital(){
  const hospital=useSign('SECTOR 01 HOSPITAL','#173c43','#e1f6f3');
  const emergency=useSign('EMERGENCY  /  24H','#85452b','#fff3db');
  const bay=useSign('AMBULANCE ONLY','#38484a','#e4eee6');
  const cross=useMemo(()=>{
    const shape=new Shape();
    shape.moveTo(-.16,.52);shape.lineTo(.16,.52);shape.lineTo(.16,.16);
    shape.lineTo(.52,.16);shape.lineTo(.52,-.16);shape.lineTo(.16,-.16);
    shape.lineTo(.16,-.52);shape.lineTo(-.16,-.52);shape.lineTo(-.16,-.16);
    shape.lineTo(-.52,-.16);shape.lineTo(-.52,.16);shape.lineTo(-.16,.16);shape.closePath();
    return new ShapeGeometry(shape);
  },[]);
  useEffect(()=>()=>cross.dispose(),[cross]);
  return <group position={[-.8,.18,5]}>
    <Box at={[0,1.5,0]} size={[4.8,3,3]} color="#a2b1b1"/>
    <Box at={[0,.25,0]} size={[4.9,.5,3.06]} color="#536b70"/>
    <Box at={[0,3.07,0]} size={[5,.14,3.18]} color="#d1d5cd"/>
    <Box at={[-1.45,3.26,-.7]} size={[.8,.25,.55]} color="#53656b"/>
    <Box at={[-1.45,3.26,.1]} size={[.8,.25,.55]} color="#53656b"/>
    {/* A white medical cross on teal, visible from the overview camera. */}
    <Box at={[.6,3.19,0]} size={[1.6,.08,1.6]} color="#285d65"/>
    <mesh position={[.6,3.235,0]} rotation={[-Math.PI/2,0,0]}><primitive object={cross} attach="geometry"/><meshBasicMaterial color="#e3f4ec"/></mesh>
    {[-1,1].map(side=><group key={side}>
      {[-1.8,-1.05,-.3,.45,1.2,1.95].flatMap(x=>[1.15,1.8].map(y=><Box key={`${x}:${y}`} at={[x,y,side*1.515]} size={[.43,.35,.035]} color="#416773" glow/>))}
      <group position={[0,2.5,side*1.54]} rotation={[0,side<0?Math.PI:0,0]}>
        <Box at={[0,0,0]} size={[3.8,.57,.07]} color="#173c43"/>
        <mesh position={[0,0,.04]}><planeGeometry args={[3.65,.5]}/><primitive object={hospital} attach="material"/></mesh>
      </group>
    </group>)}
    {[1.05,1.7,2.35].flatMap(y=>[-.95,0,.95].map(z=><Box key={`${y}:${z}`} at={[2.415,y,z]} size={[.035,.32,.5]} color="#416773" glow/>))}
    {/* Entrance faces the protected lane; the bay centre aligns with V17's zone. */}
    <Box at={[1.1,.65,-1.54]} size={[1.18,1.3,.08]} color="#244c59"/>
    <Box at={[1.1,.65,-1.59]} size={[.035,1.3,.025]} color="#c9d7d3"/>
    <Box at={[1.1,1.58,-1.97]} size={[2.65,.16,1.2]} color="#547d81"/>
    <mesh position={[1.1,1.665,-1.97]} rotation={[-Math.PI/2,0,0]}><planeGeometry args={[2.4,.48]}/><primitive object={emergency} attach="material"/></mesh>
    {[-.08,2.28].map(x=><Box key={x} at={[x,.75,-2.42]} size={[.08,1.5,.08]} color="#c3ceca"/>)}
    <group position={[1.1,1.55,-2.58]} rotation={[0,Math.PI,0]}>
      <mesh><planeGeometry args={[2.48,.35]}/><primitive object={emergency} attach="material"/></mesh>
    </group>
    <Box at={[1.1,.025,-2.55]} size={[1.9,.025,1.35]} color="#38484a"/>
    {[-.91,.91].map(x=><Box key={x} at={[1.1+x,.045,-2.55]} size={[.035,.01,1.32]} color="#c5ded6"/>)}
    <mesh position={[1.1,.055,-2.7]} rotation={[-Math.PI/2,0,0]}><planeGeometry args={[1.72,.29]}/><primitive object={bay} attach="material"/></mesh>
    <Box at={[1.1,.045,-1.95]} size={[1.85,.01,.035]} color="#c5ded6"/>
  </group>;
}
