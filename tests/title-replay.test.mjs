import test from 'node:test';
import assert from 'node:assert/strict';
import {recordTitleReplay} from '../src/title-replay.mjs';
import {makeCamera} from '../src/world.mjs';
import {trackPose,liftAt} from '../src/course.mjs';

test('the title loop comes from a clean real run with both reindeer and the swinging Santa in frame',()=>{
 const frames=recordTitleReplay();
 assert.ok(frames.length>240&&frames.length<360);
 assert.ok(frames.at(-1).s-frames[0].s>200);
 assert.ok(Math.max(...frames.map(s=>Math.abs(s.lean)))>.8);
 for(const r of frames){
  assert.equal(r.ejections,0);
  assert.equal(r.impacts,0);
  for(const [w,h] of [[320,568],[390,780],[667,375],[1440,900]]){
   const c=makeCamera(r,w,h,true);
   for(const [ds,lat,y] of [[0,r.x+.55,2],[0,r.x-.55,2],[-4.4,r.sledX+.65*r.lean,1.4]]){
    const a=trackPose(r.s+ds), q=c.project(a.x+Math.cos(a.yaw)*lat,a.y+y+liftAt(r,r.s+ds),a.z-Math.sin(a.yaw)*lat);
    assert.ok(q.visible&&q.x>w*.035&&q.x<w*.965&&q.y>h*.08&&q.y<h*.64,`rider or deer off the title area: ${w}×${h} ${q.x},${q.y}`);
   }
  }
 }
});
