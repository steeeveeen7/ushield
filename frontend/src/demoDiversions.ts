export type Point = [number,number];
export type DiversionTrack = {points:Point[];segment:number;distance:number};
export function advanceDiversion(track:DiversionTrack,travel:number){
 while(track.segment<track.points.length-1){
  const a=track.points[track.segment],b=track.points[track.segment+1];
  const length=Math.hypot(b[0]-a[0],b[1]-a[1]);
  if(track.distance+travel<length){track.distance+=travel;break;}
  travel-=Math.max(0,length-track.distance);track.segment++;track.distance=0;
 }
 const done=track.segment>=track.points.length-1;
 const a=track.points[Math.min(track.segment,track.points.length-2)],b=track.points[Math.min(track.segment+1,track.points.length-1)];
 const length=Math.hypot(b[0]-a[0],b[1]-a[1])||1;
 const t=done?1:track.distance/length;
 return {x:a[0]+(b[0]-a[0])*t,z:a[1]+(b[1]-a[1])*t,heading:Math.atan2(-(b[1]-a[1]),b[0]-a[0])*180/Math.PI,done};
}
export const EAST_DIVERSION:Point[]=[[-12.75,.75],[-12.75,-8.25],[16.75,-8.25],[16.75,.75],[22,.75]];
export const WEST_DIVERSION:Point[]=[[16.75,-.75],[16.75,-9.75],[-12.75,-9.75],[-12.75,-.75],[-22,-.75]];
