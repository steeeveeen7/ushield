import {test} from 'node:test';
import assert from 'node:assert/strict';
import {VehiclePlayback} from '../src/vehiclePlayback.ts';

const pose=(id:string,x:number,z=.8)=>({id,x,z,heading:0});
test('one-second observations produce steady motion throughout the interval',()=>{
  const playback=new VehiclePlayback();
  playback.push('run','a',100,[pose('car',0)],0);
  playback.push('run','b',101,[pose('car',2)],1000);
  assert.equal(playback.sample('car',1350)?.x,.5);
  assert.equal(playback.sample('car',1600)?.x,1);
  assert.equal(playback.sample('car',1850)?.x,1.5);
  assert.equal(playback.sample('car',2100)?.x,2);
});
test('cars freeze at the final observation without extrapolation',()=>{
  const playback=new VehiclePlayback();
  playback.push('run','a',100,[pose('car',0)],0);
  playback.push('run','b',101,[pose('car',2)],1000);
  assert.equal(playback.sample('car',20000)?.x,2);
  playback.push('run','c',110,[pose('car',3)],10000);
  assert.equal(playback.sample('car',10000)?.x,2);
});
test('observed turning traffic interpolates smoothly through the diversion',()=>{
  const playback=new VehiclePlayback();
  playback.push('run','a',100,[{...pose('car',-12),heading:270}],0);
  playback.push('run','b',101,[{...pose('car',-12,-.35),heading:270}],1000);
  assert.equal(playback.sample('car',1600)?.z,.2250000000000001);
});
test('shared interpolation preserves follower spacing and stopped positions',()=>{
  const playback=new VehiclePlayback();
  playback.push('run','a',100,[pose('lead',0),pose('follower',-1.4)],0);
  playback.push('run','b',101,[pose('lead',.3),pose('follower',-1.1)],1000);
  playback.push('run','c',102,[pose('lead',.3),pose('follower',-1.1)],2000);
  for(let now=1100;now<4100;now+=16){
    const lead=playback.sample('lead',now)!;
    const follower=playback.sample('follower',now)!;
    assert.ok(lead.x-follower.x>=1.3999);
    assert.ok(lead.x<=.3);
  }
});
test('wraparound never interpolates through the centre of the road',()=>{
  const playback=new VehiclePlayback();
  playback.push('run','a',100,[pose('car',-21)],0);
  playback.push('run','b',101,[pose('car',21)],1000);
  assert.equal(playback.sample('car',1600)?.x,-21);
  assert.equal(playback.sample('car',2100)?.x,21);
});
test('other UI updates do not restart playback; reduced motion uses latest pose',()=>{
  const playback=new VehiclePlayback();
  playback.push('run','a',100,[pose('car',0)],0);
  playback.push('run','b',101,[pose('car',2)],1000);
  playback.push('run','b',101,[pose('car',2)],1400);
  assert.equal(playback.sample('car',1600)?.x,1);
  assert.equal(playback.sample('car',1600,true)?.x,2);
  playback.push('new-run','c',10,[pose('car',-10)],2000);
  assert.equal(playback.sample('car',2000)?.x,-10);
});
