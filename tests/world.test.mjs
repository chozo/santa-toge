import test from 'node:test';
import assert from 'node:assert/strict';
import {makeCamera,createWorld} from '../dist/world.mjs';
import {trackPose,LENGTH} from '../dist/course.mjs';
test('pursuit camera follows both the lead team and the delayed sideways sled on either hand of the pass',()=>{
 for(const [w,h] of [[390,720],[320,490],[800,400],[1280,730]])for(let s=5;s<LENGTH;s+=17)for(const side of [-1,1]){
 const sim={s,x:-.6*side,sledX:3.52*side,speed:28,lean:.97*side,phase:'race'};
 const cam=makeCamera(sim,w,h,true);for(const [ds,offset] of [[0,sim.x],[-4.4,sim.sledX]]){const p=trackPose(s+ds),a=cam.project(p.x+offset*Math.cos(p.yaw),p.y+1.1,p.z-offset*Math.sin(p.yaw));
 assert.ok(a.visible&&Number.isFinite(a.scale));assert.ok(a.x>w*-.02&&a.x<w*1.02,`x ${s}/${w}: ${a.x}`);assert.ok(a.y>0&&a.y<h);}}
});
test('software renderer draws finite coordinates in ready/race/recovery and finish without WebGL/assets',()=>{
 let n=0;const grad={addColorStop(){}};let canvas={width:390,height:640,getBoundingClientRect:()=>({width:390,height:640})};
 const noop=(...p)=>{n++;for(let x of p)if(typeof x==='number')assert.ok(Number.isFinite(x));};
 let ctx=new Proxy({canvas,createLinearGradient:()=>grad,createRadialGradient:()=>grad},{get:(o,k)=>k in o?o[k]:noop});canvas.getContext=()=>ctx;
 let scene=createWorld(canvas);
 for(const [i,phase] of ['ready','race','recovery','recovery','recovery','recovery','finish'].entries()){
  const s=80+i*110,subphase=['fall','wait','return','mount'][i-2];
  scene.draw({phase,s,speed:phase==='recovery'?0:24,x:0,sledX:i*.5,lean:-.6,clock:i*5,elapsed:i*5,side:1,
   recovery:subphase?{subphase,progress:.42,fallS:s-8.5,fallX:4.7,originS:s-10.75,originX:3.9,side:1}:null},1/60);
 }
 assert.ok(n>2000);
});
test('light rail contact adds transient snow and sparks on either side without stopping the renderer',()=>{
 const grad={addColorStop(){}},noop=()=>{},palette=[],canvas={width:390,height:640,getBoundingClientRect:()=>({width:390,height:640})};
 const ctx=new Proxy({canvas,createLinearGradient:()=>grad,createRadialGradient:()=>grad,
  fill(){palette.push(this.fillStyle)},stroke(){palette.push(this.strokeStyle)}},{get:(o,k)=>k in o?o[k]:noop});
 canvas.getContext=()=>ctx;const world=createWorld(canvas);
 for(const side of [-1,1])for(const [age,reduced,wantSnow,wantSparks] of [[.12,false,true,true],[.12,true,true,false],[.72,false,false,false]]){
  palette.length=0;
  world.draw({phase:'race',s:104,x:0,sledX:side*3.95,speed:18,side,clock:2,scrapeAge:age,hitPointS:97.8,hitPointX:side*5.19,impactPart:'sled',reduceMotion:reduced},1/60);
  assert.equal(palette.some(c=>typeof c==='string'&&c.startsWith('rgba(225,242,247,')),wantSnow);
  assert.equal(palette.some(c=>typeof c==='string'&&/^rgba\(255,(245,188|193,76),/.test(c)),wantSparks);
 }
});
test('passing the one real finish gate leaves it behind, while offscreen runout rendering keeps bounded caches',()=>{
 const grad={addColorStop(){}},noop=()=>{},labels=[],windows=[],canvas={width:390,height:640,getBoundingClientRect:()=>({width:390,height:640})};
 const ctx=new Proxy({canvas,createLinearGradient:()=>grad,createRadialGradient:()=>grad,fillText(v){labels.push(v);},fill(){if(this.fillStyle==='#ffd895')windows.push(1);}},{get:(o,k)=>k in o?o[k]:noop});
 canvas.getContext=()=>ctx;const world=createWorld(canvas),r={phase:'race',s:LENGTH-12,speed:27,x:0,sledX:0,clock:63};
 world.draw({...r,s:500});assert.equal(windows.length,0);world.draw(r);assert.ok(windows.length>0,'lit town windows should be visible before the finish');assert.deepEqual(labels,['ノエルの街  /  FINISH']);labels.length=0;
 Object.assign(r,{phase:'finish',s:LENGTH,outro:{s:LENGTH+1,speed:27,x:0,sledX:0},endAge:.03});
 world.draw(r);assert.deepEqual(labels,['ノエルの街  /  FINISH']);labels.length=0;
 r.phase='result';r.endAge=1.2;r.outro.s=LENGTH+27;
 world.draw(r);assert.deepEqual(labels,[]);
 // Long or idle results can cross several decorative S-bend periods; never repeat the gate
 // or accumulate a new permanent cache entry for every region seen.
 for(let i=1;i<=36;i++){r.outro.s+=243.5;r.clock+=11.4;world.draw(r);}
 assert.deepEqual(labels,[]);const {rings,colors}=world.cacheSize();assert.ok(rings<=640&&colors<=8960);
});
