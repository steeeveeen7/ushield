import {useFrame} from '@react-three/fiber';
import {useMemo, useRef} from 'react';
import * as THREE from 'three';

/**
 * U-Mobile-style scene effects for the U-Shield demo.
 * Adds: camera coverage sweep cones, holographic detection boxes,
 * incident markers (beam + rings), 5G broadcast rings, route ribbons.
 *
 * All effects use a shared uTime uniform and additive blending for glow.
 */

const SHARED_TIME = {value: 0};

// ─── Camera Coverage Cone with Radial Sweep ───
const coneVertex = `
  varying vec2 vW;
  varying float vR;
  void main() {
    vW = uv;
    vR = length(uv - 0.5) * 2.0;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const coneFragment = `
  uniform float uTime;
  uniform vec3 uColor;
  uniform float uOpacity;
  varying vec2 vW;
  varying float vR;
  void main() {
    if (vR > 1.0) discard;
    // Grid pattern
    vec2 gq = abs(fract(vW * 6.0) - 0.5);
    float grid = max(1.0 - smoothstep(0.4, 0.5, 0.5 - gq.x), 1.0 - smoothstep(0.4, 0.5, 0.5 - gq.y));
    // Radial sweep — expanding ring
    float sweep = smoothstep(0.08, 0.0, abs(vR - fract(uTime * 0.35)));
    // Rim glow at far edge
    float rim = smoothstep(0.85, 1.0, vR);
    float m = 0.4 + grid * 1.5 * smoothstep(0.1, 0.3, vR) + sweep * 3.0 + rim * 4.0;
    vec3 c = uColor * m;
    float alpha = (0.15 + sweep * 0.25 + rim * 0.2) * uOpacity;
    gl_FragColor = vec4(c, alpha);
  }
`;

function CameraCone({position, rotation, color = '#0e76ff', opacity = 0.6}: {position: [number, number, number]; rotation?: [number, number, number]; color?: string; opacity?: number}) {
  const mat = useRef<THREE.ShaderMaterial>(null);
  const uniforms = useMemo(() => ({
    uTime: SHARED_TIME,
    uColor: {value: new THREE.Color(color)},
    uOpacity: {value: opacity},
  }), [color, opacity]);

  useFrame(() => {
    if (mat.current) {
      const pulse = 0.5 + 0.1 * Math.sin(SHARED_TIME.value * 4);
      mat.current.uniforms.uOpacity.value = pulse * opacity;
    }
  });

  return <mesh position={[position[0], .055, position[2]]} rotation={[-Math.PI / 2, 0, rotation?.[1] ?? 0]}>
    <circleGeometry args={[6, 32, 0, Math.PI * 0.4]}/>
    <meshBasicMaterial color={color} transparent opacity={.075} depthWrite={false} side={THREE.DoubleSide}/>
  </mesh>;
}

export function CameraSweepCones({cameras}: {cameras: {position: [number, number, number]; rotation?: [number, number, number]; color?: string}[]}) {
  return <>{cameras.map((c, i) => <CameraCone key={i} position={c.position} rotation={c.rotation} color={c.color || '#0e76ff'}/>)}</>;
}

// ─── Holographic Detection Box with Scan Line ───
const detVertex = `
  varying vec3 vPos;
  void main() {
    vPos = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const detFragment = `
  uniform float uTime;
  uniform vec3 uColor;
  varying vec3 vPos;
  void main() {
    // Distance from center in each axis
    vec3 d = abs(vPos);
    // Edge glow — bright near edges
    float b = d.x + d.y + d.z;
    float edge = 1.0 - smoothstep(0.35, 0.5, b);
    // Corner brackets — extra bright near corners
    float corner = 1.0 - smoothstep(0.05, 0.15, min(min(d.x, d.y), d.z));
    // Vertical scan line
    float scan = smoothstep(0.06, 0.0, abs(fract(vPos.y + 0.5 + uTime * 0.6) - 0.5) - 0.42);
    float fill = 0.04 + scan * 0.08;
    float intensity = edge * 0.8 + corner * 0.4 + scan * 1.2;
    gl_FragColor = vec4(uColor * intensity, fill + intensity * 0.15);
  }
`;

function DetectionBox({position, color = '#0e76ff', size = 0.6}: {position: [number, number, number]; color?: string; size?: number}) {
  const uniforms = useMemo(() => ({
    uTime: SHARED_TIME,
    uColor: {value: new THREE.Color(color)},
  }), [color]);

  return <mesh position={position}>
    <boxGeometry args={[size, size * 0.6, size * 0.8]}/>
    <shaderMaterial args={[{uniforms, vertexShader: detVertex, fragmentShader: detFragment, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false}]}/>
  </mesh>;
}

export function DetectionBoxes({vehicles}: {vehicles: {position: [number, number, number]; flagged?: boolean; speeding?: boolean; selected?: boolean}[]}) {
  return <>{vehicles.map((v, i) => {
    const color = v.speeding || v.flagged ? '#ff5535' : v.selected ? '#ff7900' : '#0e76ff';
    return <DetectionBox key={i} position={v.position} color={color} size={0.7}/>;
  })}</>;
}

// ─── Incident Marker: Vertical Beam + Expanding Ground Rings ───
function IncidentMarker({position, color = '#ff5535'}: {position: [number, number, number]; color?: string}) {
  const group = useRef<THREE.Group>(null);
  const beamMat = useRef<THREE.MeshBasicMaterial>(null);
  const ringRefs = useRef<(THREE.Mesh | null)[]>([]);
  const ringMatRefs = useRef<(THREE.MeshBasicMaterial | null)[]>([]);

  useFrame(() => {
    const t = SHARED_TIME.value;
    if (beamMat.current) beamMat.current.opacity = 0.25 + 0.12 * Math.sin(t * 6);
    ringRefs.current.forEach((ring, i) => {
      if (!ring) return;
      const k = ((t * 0.6 + i / 3) % 1);
      ring.scale.setScalar(2 + k * 16);
      if (ringMatRefs.current[i]) ringMatRefs.current[i]!.opacity = (1 - k) * 0.7;
    });
  });

  return <group ref={group} position={position}>
    {/* Vertical beam */}
    <mesh position={[0, 4, 0]}>
      <cylinderGeometry args={[0.08, 0.08, 8, 8]}/>
      <meshBasicMaterial ref={beamMat} color={color} transparent opacity={0.25} blending={THREE.AdditiveBlending} depthWrite={false}/>
    </mesh>
    {/* 3 expanding ground rings */}
    {[0, 1, 2].map(i => <mesh key={i} ref={(m: any) => { ringRefs.current[i] = m; }} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.05, 0]}>
      <ringGeometry args={[0.5, 0.55, 32]}/>
      <meshBasicMaterial ref={(mat: any) => { ringMatRefs.current[i] = mat; }} color={color} transparent opacity={0.7} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide}/>
    </mesh>)}
  </group>;
}

export function IncidentMarkers({incidents}: {incidents: {position: [number, number, number]; severity?: string}[]}) {
  return <>{incidents.map((inc, i) => {
    const color = inc.severity === 'critical' ? '#ff5535' : inc.severity === 'moderate' ? '#ffb85f' : '#5ad6aa';
    return <IncidentMarker key={i} position={inc.position} color={color}/>;
  })}</>;
}

// ─── 5G Broadcast Ring (expanding geo-fenced cell broadcast) ───
function BroadcastRing({position, duration = 3, maxR = 20}: {position: [number, number, number]; duration?: number; maxR?: number}) {
  const mesh = useRef<THREE.Mesh>(null);
  const mat = useRef<THREE.MeshBasicMaterial>(null);

  useFrame(() => {
    const t = SHARED_TIME.value;
    const phase = (t % duration) / duration;
    if (mesh.current) mesh.current.scale.setScalar(5 + phase * maxR);
    if (mat.current) mat.current.opacity = (1 - phase) * 0.6;
  });

  return <mesh ref={mesh} position={position} rotation={[-Math.PI / 2, 0, 0]}>
    <ringGeometry args={[0.4, 0.5, 48]}/>
    <meshBasicMaterial ref={mat} color="#9360ff" transparent opacity={0.6} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide}/>
  </mesh>;
}

export function BroadcastRings({alerts}: {alerts: {position: [number, number, number]}[]}) {
  return <>{alerts.map((a, i) => <BroadcastRing key={i} position={a.position}/>)}</>;
}

// ─── Route Ribbon with Flowing Chevrons ───
const routeVertex = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const routeFragment = `
  uniform float uTime;
  uniform vec3 uCol;
  uniform float uLen;
  varying vec2 vUv;
  void main() {
    float d = fract(vUv.x * uLen / 8.0 - uTime * 1.6);
    float chev = smoothstep(0.0, 0.15, d) * (1.0 - smoothstep(0.45, 0.6, d));
    gl_FragColor = vec4(uCol, 0.35 + chev * 0.65);
  }
`;

export function RouteRibbon({points, color = '#0e76ff'}: {points: [number, number, number][]; color?: string}) {
  const uniforms = useMemo(() => ({
    uTime: SHARED_TIME,
    uCol: {value: new THREE.Color(color)},
    uLen: {value: points.length * 4},
  }), [color, points.length]);

  const curve = useMemo(() => {
    const pts = points.map(p => new THREE.Vector3(p[0], 0.08, p[2]));
    return new THREE.CatmullRomCurve3(pts);
  }, [points]);

  return <mesh>
    <tubeGeometry args={[curve as any, 64, 0.12, 6, false]}/>
    <shaderMaterial args={[{uniforms, vertexShader: routeVertex, fragmentShader: routeFragment, transparent: true, depthWrite: false}]}/>
  </mesh>;
}

// ─── Master clock updater (must be inside Canvas) ───
export function SceneClock() {
  useFrame((_, dt) => {
    SHARED_TIME.value += Math.min(0.05, dt);
  });
  return null;
}

// ─── Scanning Sweep Line (radar-style, overlaying the whole scene) ───
function ScanSweep({position = [0, 0, 0] as [number, number, number], radius = 30}: {position?: [number, number, number]; radius?: number}) {
  const mat = useRef<THREE.MeshBasicMaterial>(null);
  const mesh = useRef<THREE.Mesh>(null);

  useFrame(() => {
    const t = SHARED_TIME.value;
    if (mesh.current) {
      mesh.current.rotation.z = t * 0.8;
    }
    if (mat.current) {
      mat.current.opacity = 0.08 + 0.04 * Math.sin(t * 3);
    }
  });

  return <mesh ref={mesh} position={position} rotation={[-Math.PI / 2, 0, 0]}>
    <ringGeometry args={[0, radius, 64, 1, 0, Math.PI * 0.15]}/>
    <meshBasicMaterial ref={mat} color="#ff7900" transparent opacity={0.1} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide}/>
  </mesh>;
}

export {ScanSweep};
