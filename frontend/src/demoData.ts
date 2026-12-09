import {advanceDiversion,EAST_DIVERSION,WEST_DIVERSION,type DiversionTrack} from './demoDiversions';
/**
 * Mock data engine for the 3 demo use cases.
 * This layer sits on top of the real backend state and adds
 * JPJ summon generation, MERS999 dispatch, and hospital coordination
 * as self-contained frontend mock data for demo purposes.
 */

export type DemoScenario = 'normal' | 'speeding' | 'multi_accident';

export interface Junction {
  id: string;
  name: string;
  position: [number, number]; // x, z in 3D world
  status: 'clear' | 'monitoring' | 'incident' | 'speeding';
  vehicleCount: number;
  avgSpeed: number;
  signalPhase: 'RED' | 'GREEN' | 'AMBER';
}

export interface SpeedingEvent {
  id: string;
  vehiclePlate: string;
  vehicleModel: string;
  vehicleColor: string;
  speedKmh: number;
  limitKmh: number;
  junctionId: string;
  junctionName: string;
  detectedAt: number;
  cameraId: string;
  position: { x: number; z: number };
  status: 'detected' | 'evidence_captured' | 'submitted_jpj' | 'summon_issued';
  evidencePhoto: string; // data URI placeholder
  riskScore: number;
}

export interface JPJSummon {
  referenceNo: string;
  summonId: string;
  vehiclePlate: string;
  vehicleModel: string;
  ownerName: string;
  ownerIdNo: string;
  offenseCode: string;
  offenseDescription: string;
  speedKmh: number;
  limitKmh: number;
  excessKmh: number;
  fineAmount: number;
  demeritPoints: number;
  location: string;
  dateTime: string;
  cameraId: string;
  evidenceRef: string;
  status: 'issued' | 'pending_payment' | 'paid';
  issuedAt: number;
}

export interface AccidentIncident {
  recoveryPhase?: 'responding' | 'on_scene' | 'intervention' | 'clearing' | 'verifying' | 'reopened' | 'closed';
  resolvedAt?: number;
  recoveryLog?: {at:number;message:string}[];
  incidentKind?: 'collision' | 'electrical_fire';
  plates?: string[];
  observations?: string[];
  recipients?: string[];
  policeReportRef?: string;
  reportSentAt?: number;

  id: string;
  junctionId: string;
  junctionName: string;
  severity: 'minor' | 'moderate' | 'critical';
  type: string;
  vehiclesInvolved: number;
  estimatedCasualties: number;
  detectedAt: number;
  confirmedAt: number | null;
  position: { lat: number; lon: number; x: number; z: number };
  status: 'detected' | 'ai_analysing' | 'confirmed' | 'mers999_dispatched' | 'ambulance_enroute' | 'ambulance_onscene' | 'resolved';
  nearestHospital: Hospital;
  aiAnalysis: AccidentAIAnalysis;
  mers999Ref: string | null;
  mers999Status: 'not_sent' | 'preparing' | 'sent' | 'acknowledged' | 'dispatched';
  ambulanceEta: number | null;
  queueImpact: number;
}

export interface Hospital {
  id: string;
  name: string;
  distanceKm: number;
  etaMin: number;
  emergencyCapacity: 'available' | 'limited' | 'full';
  hasTraumaUnit: boolean;
  icuBeds: number;
}

export interface AccidentAIAnalysis {
  severityReason: string;
  resourceNeeded: string[];
  casualtyEstimate: string;
  triagePriority: number; // 1 = highest
  recommendation: string;
}

export interface ResponderUnit {
  id: string;
  callsign: string;
  type: 'ambulance' | 'police' | 'fire' | 'tow';
  org: string;
  status: 'available' | 'dispatched' | 'enroute' | 'onscene' | 'returning';
  assignedIncident: string | null;
  eta: number | null;
  position: { x: number; z: number };
}

export interface AlertBroadcast {
  id: string;
  type: 'vms' | 'cell_broadcast' | 'waze' | 'hospital_notify';
  message: string;
  targetArea: string;
  sentAt: number;
  status: 'sent' | 'delivered';
}

// ─── Malaysian plate generator ───
const platePrefixes = ['W', 'B', 'P', 'Q', 'M', 'A', 'J', 'K', 'T', 'R'];
const plateAreas = ['UM', 'PK', 'SF', 'GN', 'LM', 'TG', 'BT', 'KG', 'BP', 'PL'];
function generatePlate(): string {
  const prefix = platePrefixes[Math.floor(Math.random() * platePrefixes.length)];
  const num = Math.floor(1000 + Math.random() * 8999);
  const area = plateAreas[Math.floor(Math.random() * plateAreas.length)];
  return `${prefix}${num}${area}`;
}

const carModels = ['Perodua Myvi', 'Proton X50', 'Honda Civic', 'Toyota Vios', 'Perodua Bezza', 'Proton Saga', 'Honda HR-V', 'Toyota Corolla'];
const carColors = ['White', 'Silver', 'Black', 'Red', 'Blue', 'Grey'];

// ─── Junctions (4 connected junctions for multi-junction view) ───
export const JUNCTIONS: Junction[] = [
  { id: 'JCT-01', name: 'Jalan Ampang × Jalan P. Ramlee', position: [0, 0], status: 'clear', vehicleCount: 12, avgSpeed: 42, signalPhase: 'GREEN' },
  { id: 'JCT-02', name: 'Jalan P. Ramlee × Jalan Pinang', position: [14, 0], status: 'clear', vehicleCount: 8, avgSpeed: 38, signalPhase: 'RED' },
  { id: 'JCT-03', name: 'Jalan Ampang × Avenue K', position: [0, 14], status: 'clear', vehicleCount: 15, avgSpeed: 35, signalPhase: 'GREEN' },
  { id: 'JCT-04', name: 'Persiaran Petronas × Suria', position: [14, 14], status: 'clear', vehicleCount: 6, avgSpeed: 28, signalPhase: 'AMBER' },
];

// ─── Hospitals ───
const HOSPITALS: Hospital[] = [
  { id: 'HKL', name: 'Hospital Kuala Lumpur', distanceKm: 3.2, etaMin: 8, emergencyCapacity: 'available', hasTraumaUnit: true, icuBeds: 12 },
  { id: 'HUKM', name: 'Hospital Canselor Tuanku Muhriz (UKM)', distanceKm: 6.8, etaMin: 14, emergencyCapacity: 'available', hasTraumaUnit: true, icuBeds: 8 },
  { id: 'SJMC', name: 'Subang Jaya Medical Centre', distanceKm: 12.5, etaMin: 22, emergencyCapacity: 'limited', hasTraumaUnit: false, icuBeds: 3 },
  { id: 'GHL', name: 'Gleneagles Hospital KL', distanceKm: 2.1, etaMin: 6, emergencyCapacity: 'available', hasTraumaUnit: true, icuBeds: 5 },
  { id: 'PWH', name: 'Prince Court Medical Centre', distanceKm: 1.5, etaMin: 5, emergencyCapacity: 'limited', hasTraumaUnit: false, icuBeds: 2 },
];

function nearestHospital(junctionPos: [number, number]): Hospital {
  // Simulate distance calculation from junction position
  const distances = HOSPITALS.map((h, i) => ({
    h,
    dist: Math.hypot(junctionPos[0] * 0.3 + i * 0.5, junctionPos[1] * 0.2 + i * 0.3),
  }));
  distances.sort((a, b) => a.dist - b.dist);
  return distances[0].h;
}

// ─── Demo state controller ───
export class DemoEngine {
  scenario: DemoScenario = 'normal';
  junctions: Junction[] = JSON.parse(JSON.stringify(JUNCTIONS));
  speedingEvents: SpeedingEvent[] = [];
  summons: JPJSummon[] = [];
  accidents: AccidentIncident[] = [];
  responders: ResponderUnit[] = [];
  alerts: AlertBroadcast[] = [];
  pipelineStage: 'sense' | 'understand' | 'act' | 'learn' = 'sense';
  falseAlarmsBlocked = 0;
  totalResolved = 0;
  clock: number = Date.now() / 1000;
  private pendingFireAt: number | null = null;
  private listeners: Set<() => void> = new Set();
  private timer: ReturnType<typeof setInterval> | null = null;

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private notify() {
    this.clock = Date.now() / 1000;
    this.listeners.forEach(fn => fn());
  }

  start() {
    if (this.timer) return;
    this.timer = setInterval(() => this.tick(), 1000);
  }

  stop() {
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
  }

  private tick() {
    // Update junction traffic counts slightly for liveliness
    for (const j of this.junctions) {
      if (j.status === 'clear' || j.status === 'monitoring') {
        j.vehicleCount = Math.max(3, j.vehicleCount + Math.floor(Math.random() * 5) - 2);
        j.avgSpeed = Math.max(20, Math.min(60, j.avgSpeed + Math.floor(Math.random() * 7) - 3));
        // Cycle signals
        if (Math.random() < 0.15) {
          j.signalPhase = j.signalPhase === 'RED' ? 'GREEN' : j.signalPhase === 'GREEN' ? 'AMBER' : 'RED';
        }
      }
    }

    // Advance speeding events through workflow
    for (const ev of this.speedingEvents) {
      const age = Date.now()/1000 - ev.detectedAt;
      if(age >= 25 && ev.status !== 'summon_issued') {
        if(!this.summons.some(s=>s.evidenceRef===ev.id)) this.generateSummon(ev);
        ev.status='summon_issued'; this.pipelineStage='learn'; this.totalResolved++;
      } else if(age >= 20 && ev.status === 'evidence_captured') {
        ev.status='submitted_jpj'; this.pipelineStage='act';
      } else if(age >= 15 && ev.status === 'detected') {
        ev.status='evidence_captured'; this.pipelineStage='understand';
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><rect width="640" height="360" fill="#111923"/><path d="M0 260H640" stroke="#465467" stroke-width="90"/><rect x="210" y="190" width="220" height="66" rx="16" fill="#ab3e32"/><rect x="255" y="165" width="120" height="40" rx="10" fill="#475d72"/><rect x="255" y="215" width="130" height="30" fill="#fff"/><text x="320" y="237" text-anchor="middle" font-family="monospace" font-size="20">${ev.vehiclePlate}</text><text x="24" y="36" fill="#fff" font-family="monospace" font-size="16">SIMULATED CAPTURE / ${ev.cameraId}</text><text x="24" y="330" fill="#ffad67" font-family="monospace" font-size="18">${ev.speedKmh} km/h / LIMIT ${ev.limitKmh}</text></svg>`;
        ev.evidencePhoto='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
      }
    }

    // Timed demo lifecycle: detect, assess, confirm, send, acknowledge, respond.
    const now=Date.now()/1000;
    if(this.pendingFireAt !== null && now >= this.pendingFireAt) {
      this.pendingFireAt=null;
      this.triggerAccident('JCT-03','critical');
      const fire=this.accidents.at(-1)!;
      fire.incidentKind='electrical_fire'; fire.type='Electrical substation fire';
      fire.vehiclesInvolved=0; fire.estimatedCasualties=0; fire.plates=[];
      fire.observations=['Persistent smoke plume across successive frames','Flame-like region at the facility facade','Asset map identifies electrical infrastructure','Occupancy and injuries unverified; electrical isolation unconfirmed'];
      fire.recipients=['NG MERS 999 coordination','JBPM / Bomba','TNB control centre','PDRM perimeter control','Hospital EMS standby'];
      fire.position={lat:3.1719,lon:101.7116,x:-12,z:9};
      fire.aiAnalysis={severityReason:'Critical escalation risk: persistent smoke and flame indicators at an electrical asset; isolation and occupancy remain unconfirmed.',resourceNeeded:['Fire & Rescue','PDRM Traffic','Ambulance'],casualtyEstimate:'Unknown. No casualties inferred from smoke; responder verification required.',triagePriority:1,recommendation:'Request JBPM and TNB specialist response, establish a perimeter, and put EMS on standby. Do not enter until electrical isolation is confirmed.'};
    }
    for(const acc of this.accidents) {
      const age=now-acc.detectedAt;
      const fire=acc.incidentKind==='electrical_fire';
      const phase=age>=75?'closed':age>=68?'reopened':age>=60?'verifying':age>=50?'clearing':age>=40?'intervention':age>=35?'on_scene':'responding';
      if(acc.recoveryPhase!==phase){
        acc.recoveryPhase=phase;
        const messages={responding:'Response requested',on_scene:'Teams arrived and verified the incident location',intervention:fire?'TNB isolation confirmed in simulation; JBPM begins suppression':'EMS assessment completed; ambulance transfers the simulated casualty',clearing:fire?'Flames controlled; smoke reducing and perimeter maintained':'Tow team removes damaged vehicles',verifying:fire?'JBPM and TNB perform final hazard and access checks':'Marshal checks lane clearance against fresh camera observations',reopened:fire?'Authorised perimeter release; utility service remains subject to TNB checks':'Operator reopens road; diversion removed',closed:'Recovery confirmed; case closed and final report saved'};
        (acc.recoveryLog??=[]).push({at:now,message:messages[phase]});
      }
      if(age>=68){const j=this.junctions.find(j=>j.id===acc.junctionId);if(j)j.status='clear';}
      if(age>=75){
        if(acc.status!=='resolved'){acc.status='resolved';acc.resolvedAt=now;this.totalResolved++;}
        for(const r of this.responders.filter(r=>r.assignedIncident===acc.id)){
          const t=Math.max(0,1-(age-75)/10);r.status='returning';const length=Math.abs(acc.position.x)+Math.abs(acc.position.z);const remaining=t*length;r.position=remaining<=Math.abs(acc.position.x)?{x:Math.sign(acc.position.x)*remaining,z:0}:{x:acc.position.x,z:Math.sign(acc.position.z)*(remaining-Math.abs(acc.position.x))};r.eta=Math.max(0,Math.ceil(85-age));
          if(age>=85){r.status='available';r.assignedIncident=null;r.eta=null;}
        }
        if(this.accidents.every(a=>a.status==='resolved'))this.pipelineStage='learn';
        continue;
      }

      if(age>=35) {
        acc.status='ambulance_onscene';acc.ambulanceEta=0;
        for(const r of this.responders.filter(r=>r.assignedIncident===acc.id)) {r.status='onscene';r.eta=0;r.position={x:acc.position.x,z:acc.position.z};
          if(!fire && r.type==='ambulance' && age>=40){const t=Math.min(1,(age-40)/12);r.position={x:4*(1-t),z:2.3*t};}
        }
      } else if(age>=25) {
        acc.status='ambulance_enroute'; acc.mers999Status='dispatched';acc.ambulanceEta=Math.max(0,Math.ceil((35-age)*12));
        for(const r of this.responders.filter(r=>r.assignedIncident===acc.id)) {r.status='enroute';r.eta=acc.ambulanceEta;const t=Math.min(1,(age-25)/10);const length=Math.abs(acc.position.x)+Math.abs(acc.position.z);const distance=t*length;r.position=distance<=Math.abs(acc.position.x)?{x:Math.sign(acc.position.x)*distance,z:0}:{x:acc.position.x,z:Math.sign(acc.position.z)*(distance-Math.abs(acc.position.x))};}
      } else if(age>=21) {acc.mers999Status='acknowledged';}
      else if(age>=18 && !acc.mers999Ref) {this.triggerMERS999(acc);}
      else if(age>=13 && !acc.confirmedAt) {acc.status='confirmed';acc.confirmedAt=now;this.pipelineStage='act';}
      else if(age>=5 && acc.status==='detected') {acc.status='ai_analysing';this.pipelineStage='understand';}
      if(age>=28 && !acc.policeReportRef) {acc.policeReportRef=`PDRM-DEMO-${acc.id}`;acc.reportSentAt=now;}
    }

    this.notify();
  }

  // ─── Scenario switching ───
  setScenario(scenario: DemoScenario) {
    this.pendingFireAt=null;
    this.scenario = scenario;
    this.diversions.clear();
    this.vehiclePositions.clear();
    this.vehicleFrameAt = 0;
    this.speedingEvents = [];
    this.summons = [];
    this.accidents = [];
    this.responders = [];
    this.alerts = [];
    this.pipelineStage = 'sense';
    this.junctions = JSON.parse(JSON.stringify(JUNCTIONS));
    this.notify();
  }

  // ─── Trigger speeding ───
  triggerSpeeding(junctionId?: string) {
    const junction = junctionId
      ? this.junctions.find(j => j.id === junctionId)!
      : this.junctions[Math.floor(Math.random() * this.junctions.length)];

    const plate = generatePlate();
    const model = carModels[Math.floor(Math.random() * carModels.length)];
    const color = carColors[Math.floor(Math.random() * carColors.length)];
    const speed = 65 + Math.floor(Math.random() * 35); // 65-100 km/h
    const limit = 50;

    const ev: SpeedingEvent = {
      id: `SPD-${Date.now().toString(36).toUpperCase()}`,
      vehiclePlate: plate,
      vehicleModel: model,
      vehicleColor: color,
      speedKmh: speed,
      limitKmh: limit,
      junctionId: junction.id,
      junctionName: junction.name,
      detectedAt: Date.now()/1000,
      cameraId: `CAM-${junction.id}`,
      position: { x: junction.position[0], z: junction.position[1] },
      status: 'detected',
      evidencePhoto: '',
      riskScore: Math.min(100, Math.round((speed - limit) * 1.8 + 20)),
    };

    if(this.speedingEvents.some(e=>e.status!=='summon_issued')) return;
    this.vehiclePositions.set('V01', -20);
    this.speedingEvents.push(ev);
    junction.status = 'speeding';
    this.pipelineStage = 'sense';
    this.notify();
  }

  private generateSummon(ev: SpeedingEvent) {
    const excess = ev.speedKmh - ev.limitKmh;
    const fine = excess > 40 ? 300 : excess > 25 ? 200 : 150;
    const points = excess > 40 ? 6 : excess > 25 ? 4 : 3;

    const summon: JPJSummon = {
      referenceNo: `JPJ2026${Math.floor(Math.random() * 900000 + 100000)}`,
      summonId: `SUM-${Date.now().toString(36).toUpperCase()}`,
      vehiclePlate: ev.vehiclePlate,
      vehicleModel: ev.vehicleModel,
      ownerName: 'Owner details retrieved from JPJ registry',
      ownerIdNo: '••••••••',
      offenseCode: 'S.79(2) APJ 1987',
      offenseDescription: 'Exceeding speed limit — driving at a speed exceeding the prescribed limit',
      speedKmh: ev.speedKmh,
      limitKmh: ev.limitKmh,
      excessKmh: excess,
      fineAmount: fine,
      demeritPoints: points,
      location: `${ev.junctionName}, Kuala Lumpur`,
      dateTime: new Date(ev.detectedAt * 1000).toLocaleString('en-MY', { timeZone: 'Asia/Kuala_Lumpur' }),
      cameraId: ev.cameraId,
      evidenceRef: ev.id,
      status: 'issued',
      issuedAt: this.clock,
    };

    this.summons.push(summon);

    // Broadcast alert
    this.alerts.push({
      id: `ALT-${Date.now().toString(36)}`,
      type: 'vms',
      message: `SPEED ENFORCEMENT: ${ev.junctionName}. Vehicle ${ev.vehiclePlate} recorded at ${ev.speedKmh} km/h.`,
      targetArea: ev.junctionName,
      sentAt: this.clock,
      status: 'sent',
    });
  }

  // ─── Trigger multi-accident ───
  triggerAccident(junctionId?: string, severity?: 'minor' | 'moderate' | 'critical') {
    const junction = junctionId
      ? this.junctions.find(j => j.id === junctionId)!
      : this.junctions[Math.floor(Math.random() * this.junctions.length)];

    if (!severity) {
      const severities: ('minor' | 'moderate' | 'critical')[] = ['minor', 'moderate', 'critical'];
      severity = severities[Math.floor(Math.random() * severities.length)];
    }

    const vehiclesInvolved = severity === 'critical' ? 3 : severity === 'moderate' ? 2 : 1;
    const casualties = severity === 'critical' ? 3 : severity === 'moderate' ? 1 : 0;
    const hospital = nearestHospital(junction.position);

    const accident: AccidentIncident = {
      id: `ACC-${Date.now().toString(36).toUpperCase()}`,
      junctionId: junction.id,
      junctionName: junction.name,
      severity,
      type: severity === 'critical' ? 'Multi-vehicle collision' : severity === 'moderate' ? 'Vehicle collision' : 'Single-vehicle incident',
      vehiclesInvolved,
      estimatedCasualties: casualties,
      detectedAt: Date.now()/1000,
      confirmedAt: null,
      position: { lat: 3.1579 + (junction.position[0] * 0.001), lon: 101.7116 + (junction.position[1] * 0.001), x: junction.position[0], z: junction.position[1] },
      status: 'detected',
      nearestHospital: hospital,
      aiAnalysis: this.analyzeAccident(severity, vehiclesInvolved, casualties, junction, hospital),
      mers999Ref: null,
      mers999Status: 'not_sent',
      ambulanceEta: null,
      queueImpact: severity === 'critical' ? 15 : severity === 'moderate' ? 8 : 3,
    };

    accident.incidentKind='collision'; accident.plates=[generatePlate(),generatePlate()].slice(0,vehiclesInvolved);
    accident.observations=['Two vehicle tracks converge at the junction','Both tracks stop after the apparent impact','Lane obstruction persists across observations','Possible injury requires on-site confirmation'];
    accident.recipients=['NG MERS 999 coordination','Hospital EMS','PDRM Traffic','Tow service'];
    accident.position.x=4;accident.position.z=0;
    this.accidents.push(accident);
    junction.status = 'incident';
    this.pipelineStage = 'sense';
    this.notify();
  }

  triggerMultiAccident() {
    if(this.pendingFireAt!==null || this.accidents.some(a=>a.status!=='resolved')) return;
    this.triggerAccident('JCT-01','moderate');
    this.pendingFireAt=Date.now()/1000+8;
  }

  private analyzeAccident(severity: string, vehicles: number, casualties: number, junction: Junction, hospital: Hospital): AccidentAIAnalysis {
    const reasons: Record<string, string> = {
      critical: `Critical: ${vehicles} vehicles involved, ${casualties} potential casualties, high queue impact (${junction.name}). Trauma-capable hospital required.`,
      moderate: `Moderate: ${vehicles}-vehicle collision, ${casualties} potential injury, moderate traffic disruption at ${junction.name}.`,
      minor: `Minor: Single-vehicle incident at ${junction.name}. Low casualty risk, monitor and dispatch patrol.`,
    };

    const resources: Record<string, string[]> = {
      critical: ['Ambulance (trauma)', 'PDRM Traffic', 'Fire & Rescue', 'Tow Truck'],
      moderate: ['Ambulance', 'PDRM Traffic', 'Tow Truck'],
      minor: ['PDRM Patrol'],
    };

    const casualtyEst: Record<string, string> = {
      critical: `${casualties} casualties estimated — trauma unit activation recommended`,
      moderate: `${casualties} potential injury — standard emergency response`,
      minor: 'No casualties expected — monitor situation',
    };

    const priority = severity === 'critical' ? 1 : severity === 'moderate' ? 2 : 3;

    const recommendation = severity === 'critical'
      ? `Immediate dispatch to ${hospital.name} (${hospital.distanceKm}km, ETA ${hospital.etaMin}min). Trauma unit available. Auto-trigger MERS999.`
      : severity === 'moderate'
      ? `Dispatch ambulance to ${hospital.name} (${hospital.distanceKm}km, ETA ${hospital.etaMin}min). Notify PDRM traffic desk.`
      : `Dispatch PDRM patrol to ${junction.name}. Monitor and escalate if conditions change.`;

    return {
      severityReason: reasons[severity] || reasons.minor,
      resourceNeeded: resources[severity] || resources.minor,
      casualtyEstimate: casualtyEst[severity] || casualtyEst.minor,
      triagePriority: priority,
      recommendation,
    };
  }

  private triggerMERS999(acc: AccidentIncident) {
    acc.mers999Status = 'preparing';
    this.notify();

    {
      acc.mers999Ref = `MERS${Date.now().toString().slice(-8)}`;
      acc.mers999Status = 'sent';

      // Initialize responders if not already done
      if (this.responders.length === 0) {
        this.responders = [
          { id: 'AMB-01', callsign: 'Ambulance 01', type: 'ambulance', org: hospitalOrg(acc.nearestHospital.id), status: 'available', assignedIncident: null, eta: null, position: { x: acc.position.x, z: acc.position.z } },
          { id: 'AMB-02', callsign: 'Ambulance 02', type: 'ambulance', org: 'Hospital Kuala Lumpur EMS', status: 'available', assignedIncident: null, eta: null, position: { x: 0, z: 0 } },
          { id: 'PDRM-01', callsign: 'Trafik 1', type: 'police', org: 'PDRM Traffic', status: 'available', assignedIncident: null, eta: null, position: { x: 7, z: 7 } },
          { id: 'PDRM-02', callsign: 'Trafik 2', type: 'police', org: 'PDRM Traffic', status: 'available', assignedIncident: null, eta: null, position: { x: -7, z: 7 } },
          { id: 'FIRE-01', callsign: 'Bomba 01', type: 'fire', org: 'Bomba & Penyelamat KL', status: 'available', assignedIncident: null, eta: null, position: { x: 7, z: -7 } },
          { id: 'TOW-01', callsign: 'Tow 07', type: 'tow', org: 'DBKL Tow Service', status: 'available', assignedIncident: null, eta: null, position: { x: -7, z: -7 } },
        ];
      }

      // Reserve a different ambulance per incident; shared units cannot be double assigned.
      const ambulance=this.responders.find(r=>r.type==='ambulance'&&r.status==='available');
      if(ambulance){ambulance.status='dispatched';ambulance.assignedIncident=acc.id;ambulance.eta=120;}
      // Dispatch appropriate responders
      for (const resType of acc.aiAnalysis.resourceNeeded) {
        const typeMap: Record<string, string> = { 'Ambulance (trauma)': 'ambulance', 'Ambulance': 'ambulance', 'PDRM Traffic': 'police', 'PDRM Patrol': 'police', 'Fire & Rescue': 'fire', 'Tow Truck': 'tow' };
        const type = typeMap[resType];
        if (type) {
          const unit = this.responders.find(r => r.type === type && r.status === 'available');
          if (unit && type !== 'ambulance') { // ambulance handled by main flow
            unit.status = 'dispatched';
            unit.assignedIncident = acc.id;
            unit.eta = Math.floor(180 + Math.random() * 120);
          }
        }
      }

      // Broadcast alerts
      this.alerts.push(
        { id: `ALT-VMS-${Date.now().toString(36)}`, type: 'vms', message: `${acc.type.toUpperCase()}: ${acc.junctionName}. Divert via alternate routes. Expect delays.`, targetArea: acc.junctionName, sentAt: this.clock, status: 'sent' },
        { id: `ALT-CB-${Date.now().toString(36)}`, type: 'cell_broadcast', message: `Emergency incident at ${acc.junctionName}. Clear the area. Follow diversion signs.`, targetArea: '500m geofence', sentAt: this.clock, status: 'delivered' },
        { id: `ALT-WAZE-${Date.now().toString(36)}`, type: 'waze', message: `Road closure: ${acc.junctionName}. Update pushed to Waze & Google Maps.`, targetArea: 'KLCC precinct', sentAt: this.clock, status: 'sent' },
        { id: `ALT-HOSP-${Date.now().toString(36)}`, type: 'hospital_notify', message: acc.incidentKind==='electrical_fire' ? `EMS standby requested: electrical fire; occupancy and casualties unknown.` : `Possible injury at ${acc.junctionName}; request assessment by ${acc.nearestHospital.name} EMS. Injury count is unverified.`, targetArea: acc.nearestHospital.name, sentAt: this.clock, status: 'delivered' },
      );

      this.notify();
    }
  }

  resolveAccident(accId: string) {
    const acc = this.accidents.find(a => a.id === accId);
    if (!acc) return;
    acc.status = 'resolved';
    const junction = this.junctions.find(j => j.id === acc.junctionId);
    if (junction) junction.status = 'clear';
    // Free responders
    for (const r of this.responders) {
      if (r.assignedIncident === accId) {
        r.status = 'returning';
        r.assignedIncident = null;
        r.eta = null;
      }
    }
    this.totalResolved++;
    this.pipelineStage = 'learn';
    this.notify();
  }

  dismissSpeeding(evId: string) {
    const ev = this.speedingEvents.find(e => e.id === evId);
    if (!ev) return;
    this.speedingEvents = this.speedingEvents.filter(e => e.id !== evId);
    const junction = this.junctions.find(j => j.id === ev.junctionId);
    if (junction) junction.status = 'clear';
    this.falseAlarmsBlocked++;
    this.notify();
  }

  // ─── Generate backend state for JunctionScene ───
  // This creates realistic vehicle positions, camera observations, traffic data
  // so the 3D scene renders moving cars with the right scenario context.
  private vehicleSeed: { id: string; lane: number; speed: number; color: string; kind: string }[] = [];
  private obsCounter = 0;
  private vehicleFrameAt = 0;
  private diversions = new Map<string,DiversionTrack>();
  private vehiclePositions = new Map<string, number>();

  private ensureVehicles() {
    if (this.vehicleSeed.length === 0) {
      // Generate ~20 vehicles across 3 lanes (z = -9, 0, 9)
      const colors = ['#a9a7a5', '#c9c7c5', '#8a8a88', '#5a5a58', '#d0cecc', '#b0aeac', '#969492'];
      for (let i = 0; i < 20; i++) {
        const lane = [-9, 0, 9][i % 3];
        this.vehicleSeed.push({
          id: `V${String(i + 1).padStart(2, '0')}`,
          lane,
          speed: 0.5 + Math.random() * 0.5,
          color: colors[i % colors.length],
          kind: 'car',
        });
      }
    }
  }

  getBackendState(): any {
    this.ensureVehicles();
    const now = Date.now() / 1000;
    const obsId = `obs-${this.obsCounter++}`;
    const runId = `demo-${this.scenario}`;

    // Persist tracks between observations. World units represent ten metres;
    // heading zero follows the car model's +X axis.
    const elapsed = this.vehicleFrameAt ? Math.max(0, Math.min(2, now - this.vehicleFrameAt)) : 0;
    this.vehicleFrameAt = now;
    const trafficBlocked = this.accidents.some(a => a.incidentKind==='collision' && a.status !== 'resolved' && a.recoveryPhase!=='reopened');
    const speedEvent = this.speedingEvents.at(-1);
    const vehicles = this.vehicleSeed.map((v, i) => {
      const direction = i % 2 === 0 ? 1 : -1;
      const row = Math.floor(i / 6);
      const lane = [-9, 0, 9][Math.floor(i / 2) % 3] + (direction === 1 ? .75 : -.75);
      const previous = this.vehiclePositions.get(v.id) ?? (-19 + row * 11 + (Math.floor(i / 2) % 3) * 2);
      const isSpeeding = i === 0 && this.scenario === 'speeding' && !!speedEvent;
      const age = speedEvent ? now-speedEvent.detectedAt : 0;
      const speed = isSpeeding ? (36+(speedEvent.speedKmh-36)*Math.min(1,age/5)) / 3.6 : 10;
      let next = previous + direction * speed / 10 * elapsed;
      // Keep an active diversion until it rejoins the road, even after clearance.
      let diversion=this.diversions.get(v.id);
      const central=Math.abs(lane)<2;
      const closure=this.accidents.find(a=>a.incidentKind==='collision'&&a.status!=='resolved'&&a.recoveryPhase!=='reopened');
      const diversionReady=closure && now-closure.detectedAt>=13;
      const gate=direction===1?-12.75:16.75;
      const crossesGate=(gate-previous)*direction>=0 && (gate-next)*direction<=0;
      if(!diversion && diversionReady && central && crossesGate){
        diversion={points:direction===1?EAST_DIVERSION:WEST_DIVERSION,segment:0,distance:0};
        this.diversions.set(v.id,diversion);
      }
      // Cars already beyond the diversion junction turn back upstream from the queue.
      if(!diversion && diversionReady && central && previous>-12.75 && previous<16.75){
        const left=previous<4;
        const turnLane=left?-.75:.75;
        const turnX=previous+(left?1:-1)*.6;
        const route=left?EAST_DIVERSION:WEST_DIVERSION;
        diversion={points:[[previous,lane],[turnX,lane],[turnX,turnLane],[route[0][0],turnLane],...route],segment:0,distance:0};
        this.diversions.set(v.id,diversion);
      }
      if(diversion){
        const pose=advanceDiversion(diversion,elapsed*.9);
        this.vehiclePositions.set(v.id,pose.x);
        if(pose.done)this.diversions.delete(v.id);
        return {id:v.id,x:pose.x,z:pose.z,heading:pose.heading,speed_ms:9,kind:v.kind,rerouted:true};
      }
      // Briefly hold the approach while the incident is assessed.
      const queued = trafficBlocked && Math.abs(lane) < 2 && !diversionReady;
      const stop = direction === 1 ? -2 - row * 1.6 : 2 + row * 1.6;
      if (queued && (stop - previous) * direction >= 0) {
        next = direction === 1 ? Math.min(next, stop) : Math.max(next, stop);
      }
      if (next > 22) next -= 44;
      if (next < -22) next += 44;
      this.vehiclePositions.set(v.id, next);
      return {id:v.id, x:next, z:lane, heading:direction === 1 ? 0 : 180,
        speed_ms:queued && Math.abs(next-stop)<.01 ? 0 : speed, kind:v.kind};
    });
    // Keep the speeding track behind the next vehicle on its approach.
    for (const vehicle of vehicles) {
      if(vehicle.rerouted)continue;
      const direction = vehicle.heading === 0 ? 1 : -1;
      const leader = vehicles.filter(other => other.id !== vehicle.id && !other.rerouted && other.z === vehicle.z)
        .map(other => ({other, gap:((other.x-vehicle.x)*direction+44)%44}))
        .sort((a,b)=>a.gap-b.gap)[0];
      if (leader && leader.gap < 1.5) {
        vehicle.x = leader.other.x - direction*1.5;
        vehicle.speed_ms = Math.min(vehicle.speed_ms,leader.other.speed_ms);
        this.vehiclePositions.set(vehicle.id,vehicle.x);
      }
    }

    // Speed alerts for the scene
    const speedAlerts = this.speedingEvents.slice(-1).map(ev => ({
      plate: now-ev.detectedAt>=15 ? ev.vehiclePlate : '',
      phase: now-ev.detectedAt<5 ? 'ACCELERATING' : now-ev.detectedAt<10 ? 'MEASURING SPEED' : now-ev.detectedAt<15 ? 'READING PLATE' : 'EVIDENCE CAPTURED',
      id: ev.id,
      vehicle_id: 'V01',
      speed_kmh: ev.speedKmh,
      limit_kmh: ev.limitKmh,
      status: 'above_limit',
      fresh: ev.status !== 'summon_issued',
    }));

    // Camera observation for vehicle playback
    const sourceStatus = [{
      kind: 'camera_vehicle_tracks',
      status: 'fresh',
      observed_at: now,
      observation_id: obsId,
    }];

    const verdict = this.accidents.some(a=>a.status!=='resolved') ? 'INCIDENT'
      : this.speedingEvents.some(e => e.status !== 'summon_issued') ? 'WATCH'
      : 'NORMAL';

    const scenario = this.scenario === 'multi_accident' ? 'hospital_response'
      : this.scenario === 'speeding' ? 'speed_enforcement'
      : 'normal';

    // Build scene config for ambulance/recovery in accident scenario
    const scene = this.scenario === 'multi_accident' && this.accidents.length > 0 ? {
      enabled: true,
      ambulance: {
        status: this.accidents[0]?.status === 'ambulance_onscene' ? 'arrived'
          : this.accidents[0]?.status === 'ambulance_enroute' ? 'moving' : 'none',
      },
      recovery: {
        status: this.accidents[0]?.status === 'resolved' ? 'parked' : 'none',
      },
      routes: {
        route_a: [[0, 1], [-12, 1], [-12, -9], [9, -9]],
        route_b: [[0, 1], [4, 1], [4, 7]],
      },
    } : { enabled: false };

    return {
      run_id: runId,
      tick: Math.floor(now),
      verdict,
      scenario,
      vehicles,
      traffic: {
        approach_speed_kmh: this.junctions.reduce((a, j) => a + j.avgSpeed, 0) / this.junctions.length,
        queue: this.junctions.reduce((a, j) => a + j.vehicleCount, 0),
        blocked: trafficBlocked,
      },
      link: {
        type: '5G SA',
        status: 'ONLINE',
        freshness_s: 1,
      },
      source_status: sourceStatus,
      speed_alerts: speedAlerts,
      incident_id: this.accidents.length > 0 ? this.accidents[0].id : null,
      hazard: trafficBlocked ? { vehicle_id: 'V01' } : null,
      cleared: this.accidents.length>0 && this.accidents.every(a=>a.status==='resolved'),
      scene,
      // Pass demo snapshot data alongside
      demo: this.getSnapshot(),
    };
  }

  getSnapshot() {
    return {
      scenario: this.scenario,
      junctions: [...this.junctions],
      speedingEvents: [...this.speedingEvents],
      summons: [...this.summons],
      accidents: [...this.accidents],
      responders: [...this.responders],
      alerts: [...this.alerts],
      pipelineStage: this.pipelineStage,
      falseAlarmsBlocked: this.falseAlarmsBlocked,
      totalResolved: this.totalResolved,
      clock: this.clock,
    };
  }
}

function hospitalOrg(id: string): string {
  const map: Record<string, string> = {
    HKL: 'Hospital Kuala Lumpur EMS',
    HUKM: 'HUKM Emergency Department',
    SJMC: 'SJMC Emergency',
    GHL: 'Gleneagles Emergency',
    PWH: 'Prince Court Emergency',
  };
  return map[id] || 'Hospital EMS';
}

// Singleton
export const demoEngine = new DemoEngine();
