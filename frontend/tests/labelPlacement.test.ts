import {test} from 'node:test';
import assert from 'node:assert/strict';
import {overlapsPanel,placeLabel} from '../src/labelPlacement.ts';

const surface={left:54,right:1200,top:0,bottom:800};
test('a tag in free scene space stays anchored',()=>{
  assert.deepEqual(placeLabel({left:500,right:700,top:300,bottom:350},surface,[]),{x:0,y:0});
});
test('spillback moves clear of stats and other labels without leaving the canvas',()=>{
  const label={left:80,right:290,top:350,bottom:405};
  const obstacles=[{left:70,right:300,top:270,bottom:740},
    {left:70,right:620,top:90,bottom:250},{left:820,right:1190,top:100,bottom:780},
    {left:400,right:620,top:350,bottom:420}];
  const offset=placeLabel(label,surface,obstacles)!;
  assert.ok(offset);
  const moved={left:label.left+offset.x,right:label.right+offset.x,top:label.top+offset.y,bottom:label.bottom+offset.y};
  assert.ok(moved.left>=surface.left+8&&moved.right<=surface.right-8);
  assert.ok(moved.top>=surface.top+8&&moved.bottom<=surface.bottom-8);
  assert.ok(obstacles.every(obstacle=>!overlapsPanel(moved,obstacle)));
  assert.deepEqual(placeLabel(label,surface,obstacles),offset);
});
test('an offscreen tag is brought inside the scene',()=>{
  const label={left:-150,right:50,top:300,bottom:350};
  const offset=placeLabel(label,surface,[])!;
  assert.equal(label.left+offset.x,surface.left+8);
});
test('no available space holds a tag rather than covering a control',()=>{
  assert.equal(placeLabel({left:80,right:290,top:350,bottom:405},surface,[surface]),undefined);
});
