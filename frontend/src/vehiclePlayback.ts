export type VehiclePose = {id:string;x:number;z:number;heading:number};
type Frame = {time:number;vehicles:Map<string,VehiclePose>};

// Play observed frames one interval behind the feed. No velocity prediction:
// followers and leaders use the same timeline, and missing data cannot move cars.
export class VehiclePlayback {
  private frames:Frame[]=[];
  private run='';
  private observation='';
  private receivedOrigin=0;
  private observedOrigin=0;

  push(run:string,observation:string,observedAt:number,vehicles:VehiclePose[],receivedAt:number){
    if(!Number.isFinite(observedAt)||!observation)return;
    const time=observedAt*1000;
    const last=this.frames.at(-1);
    if(run!==this.run||(last&&time<last.time)){
      this.frames=[];
      this.observation='';
    }
    if(observation===this.observation)return;
    if(!this.frames.length){
      this.receivedOrigin=receivedAt;
      this.observedOrigin=time;
    }
    this.run=run;
    this.observation=observation;
    const frame={time,vehicles:new Map(vehicles.map(v=>[v.id,{...v}]))};
    if(this.frames.at(-1)?.time===time)this.frames.pop();
    this.frames.push(frame);
    this.frames=this.frames.slice(-8);
  }

  sample(id:string,now:number,reduced=false):VehiclePose|undefined{
    const first=this.frames[0],last=this.frames.at(-1);
    if(!first||!last)return;
    if(reduced)return last.vehicles.get(id);
    const time=this.observedOrigin+(now-this.receivedOrigin)-1100;
    if(time<=first.time)return first.vehicles.get(id);
    if(time>=last.time)return last.vehicles.get(id);
    const index=this.frames.findIndex(frame=>frame.time>=time);
    const before=this.frames[index-1],after=this.frames[index];
    const a=before.vehicles.get(id),b=after.vehicles.get(id);
    if(!a)return; // A new track appears when playback reaches its observation.
    if(!b||after.time-before.time>2500)return a;
    // Replay resets, lane changes and road wraparound are discontinuities,
    // not observed travel across the intervening buildings or stopped traffic.
    if(Math.hypot(b.x-a.x,b.z-a.z)>4)return a;
    const progress=(time-before.time)/(after.time-before.time);
    const turn=((b.heading-a.heading+540)%360)-180;
    return {id,x:a.x+(b.x-a.x)*progress,z:a.z+(b.z-a.z)*progress,heading:a.heading+turn*progress};
  }
}
