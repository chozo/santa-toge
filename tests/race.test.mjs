import test from 'node:test';
import assert from 'node:assert/strict';
import {Race,RULES} from '../src/sim.mjs';
import {TURNS,LENGTH,WIDTH,curveAt,gradeAt,heightAt,trackPose,turnInfo,runoutCurveAt} from '../src/course.mjs';
import {drive,runRace,keyPilot,lateBrake} from '../tools/qa/pilot.mjs';
const noop=()=>({}),r3=()=>{let r=new Race(); r.start();for(let i=0;i<181;i++)r.tick(1/60);return r;};
test('countdown, pause, resume, and reset neither advance the course nor lose the timer',()=>{
 let r=new Race();assert.equal(r.phase,'ready');r.start();r.tick(.25);r.pause();r.tick(1);assert.equal(r.countdown.toFixed(2),'2.75');assert.equal(r.phase,'paused');r.resume();for(let i=0;i<12;i++)r.tick(.25);assert.equal(r.phase,'race');
 r.tick(.1,{steer:.4});r.pause();let x=r.s;r.tick(.2);assert.equal(r.s,x);r.resume();r.tick(.1);assert.ok(r.s>x);r.start();assert.equal(r.s,0);assert.equal(r.peakSpeed,0);assert.equal(r.outcome,null);
});
test('course is an integrated horizontal spline with descending elevation, matching sign of turns',()=>{
 for(let s=-12;s<LENGTH+30;s+=1.37){let a=trackPose(s),b=trackPose(s+.1),d=Math.hypot(a.x-b.x,a.z-b.z);
 assert.ok(d>.096&&d<.104);assert.ok(heightAt(s+.1)<heightAt(s));assert.ok(Math.abs(curveAt(s))<.026);}
 assert.ok(TURNS.some(t=>t.direction===-1)&&TURNS.some(t=>t.direction===1));assert.ok(TURNS.length>=8);
});
test('navigator warns before turn and maintains same direction through its apex',()=>{
 for(let t of TURNS){let a=turnInfo(t.start-4),b=turnInfo(t.apex);assert.equal(a.direction,t.direction);assert.equal(a.distance,4);assert.equal(a.active,false);assert.equal(b.active,true); assert.equal(b.direction,Math.sign(curveAt(t.apex)));}
 assert.equal(turnInfo(LENGTH).direction,0);
});
test('the road under the finish gate continues into seamless, unbounded 3D snow bends',()=>{
 let left=false,right=false;
 for(let i=0;i<920;i++){
  const s=LENGTH-3+i*7.27,k=runoutCurveAt(s);left ||= k<-.001;right ||= k>.001;
  const a=trackPose(s),b=trackPose(s+.1);
  assert.ok(Math.abs(Math.hypot(a.x-b.x,a.z-b.z)-.1)<.001);
  assert.ok(Math.abs(a.yaw-b.yaw)<.0016);assert.ok(b.y<a.y);
 }
 for(const repeat of [0,1,5,100]){
  const s=LENGTH+384*repeat,a=trackPose(s-.03),b=trackPose(s),c=trackPose(s+.03);
  assert.ok(Math.abs(a.yaw-c.yaw)<1e-4);
  assert.ok(Math.hypot(a.x+c.x-2*b.x,a.y+c.y-2*b.y,a.z+c.z-2*b.z)<1e-4);
 }
 assert.ok(left&&right);
});
test('steering moves the running deer first before the rear of the sleigh follows',()=>{
 let r=r3();for(let i=0;i<20;i++)r.tick(1/120,{steer:1});assert.ok(r.x>.12);assert.ok(r.x-r.sledX>.1);assert.ok(r.sledYaw>0);
});
test('use the inside of turn, rear and Santa swing out on opposite signs in the first S-bend',()=>{
 let {logs}=runRace(Race,r=>drive(r));for(let turn of TURNS.slice(0,2)){const p=logs.filter(f=>Math.abs(f.s-turn.apex)<19);
 assert.ok(p.some(f=>f.x*turn.direction>1 &&(f.rear-f.x)*turn.direction< -1.3 && f.lean*turn.direction<-.38));}
});
test('same downhill bend: pre-braking damps the external swing rather than just lowering score',()=>{
 let go=r3(),slow=r3();for(let i=0;i<950;i++){let a=drive(go),b=drive(slow,'gentle');go.tick(1/120,a);slow.tick(1/120,b);}
 assert.ok(go.s>slow.s);
 let peak=mode=>{const {logs}=runRace(Race,r=>drive(r,mode));return Math.max(...logs.filter(f=>f.s>75&&f.s<141).map(f=>Math.abs(f.rear-f.x)));};
 assert.ok(peak('pace')>peak('gentle')+.3);
});
test('light rail rub reduces speed, retains control, and is counted only once until clear',()=>{
 let r=r3();r.events();const left={steer:-1};let before;
 while(r.impacts===0&&r.s<36){before=r.speed;r.tick(1/120,left);}
 const hit=r.events().find(e=>e.type==='scrape');
 assert.equal(hit?.part,'deer');assert.equal(hit.side,-1);assert.equal(r.phase,'race');assert.equal(r.recovery,null);
 assert.ok(r.speed<before*.9);assert.equal(r.ejections,0);assert.ok(r.scrapeAge<.04);
 const s=r.s;for(let i=0;i<205;i++)r.tick(1/120,left);
 assert.ok(r.s>s+15);assert.equal(r.impacts,1);assert.equal(r.events().filter(e=>e.type==='scrape').length,0);
 for(let i=0;i<93;i++)r.tick(1/120,{steer:1});
 assert.ok(r.x>-WIDTH+1.3);assert.equal(r._rail[0],false);
 for(let i=0;i<230&&r.impacts<2;i++)r.tick(1/120,{...left,brake:1});
 assert.equal(r.impacts,2);assert.equal(r.phase,'race');
});
test('strong sled contact: deer decelerate then wait in place while Santa returns, mounts, and only then restart',()=>{
 let r=r3(),old=r.s;while(r.phase==='race'&&r.s<130){old=r.s;r.tick(1/120);}
 let e=r.events().find(e=>e.type==='eject');assert.ok(e);assert.equal(e.part,'sled');assert.equal(e.side,-1);assert.equal(e.cause,'rail');
 assert.equal(r.phase,'recovery');assert.equal(r.recovery.subphase,'fall');assert.equal(r.impacts,1);assert.equal(r.ejections,1);
 assert.ok(Math.abs(r.x)+.71<WIDTH);assert.ok(r.s>=old);
 const fallen={x:r.recovery.fallX,s:r.recovery.fallS},start=r.s,begin=r.elapsed,startSpeed=r.speed;
 r.tick(.25,{steer:-1,brake:1});assert.ok(r.s>start);assert.ok(r.speed<startSpeed);
 for(let i=0;i<240&&r.recovery.subphase==='fall';i++)r.tick(1/120);
 assert.equal(r.recovery.subphase,'wait');const stopped=r.s, x=r.x, rear=r.sledX;
 assert.ok(stopped>start+4&&stopped<start+8);assert.equal(r.speed,0);
 const oldTimer=r.elapsed,prog=r.recovery.progress;r.pause();r.tick(.25);assert.equal(r.phase,'paused');assert.equal(r.s,stopped);assert.equal(r.elapsed,oldTimer);assert.equal(r.recovery.progress,prog);r.resume();
 const stages=[];for(let n=0;n<500&&r.phase==='recovery';n++){
  assert.equal(r.speed,0);assert.equal(r.s,stopped);assert.equal(r.x,x);assert.equal(r.sledX,rear);
  assert.equal(r.recovery.fallS,fallen.s);assert.equal(r.recovery.fallX,fallen.x);assert.equal(r.steer,0);assert.equal(r.brake,0);
  if(stages.at(-1)!==r.recovery.subphase)stages.push(r.recovery.subphase);
  r.tick(1/120,{steer:1,brake:1});
 }
 assert.deepEqual(stages,['wait','return','mount']);assert.equal(r.phase,'race');
 assert.equal(r.speed,0);assert.equal(r.s,stopped);assert.equal(r.recovery,null);assert.equal(r.outcome,null);
 assert.ok(Math.abs(r.elapsed-begin-Object.values(RULES.recovery).reduce((a,b)=>a+b,0))<1e-8);
 assert.deepEqual(r.events().map(e=>e.type),['wait','return','mount','recover']);
 for(let i=0;i<100;i++)r.tick(1/120,{steer:-1});
 assert.ok(r.speed>0&&r.s>stopped+1);assert.equal(r.ejections,1);
});
test('no-contact loss from a prolonged swing does not add a rail strike and also resumes',()=>{
 const {r,ev}=runRace(Race,r=>drive(r,'coast'));
 assert.equal(r.outcome,'clear');assert.ok(r.ejections>=1);
 assert.ok(ev.some(e=>e.type==='eject'&&e.cause==='swing'));
 assert.equal(r.impacts,0);assert.ok(r.elapsed>70);
});
test('near the finish an ejection waits for reboarding before completing the race',()=>{
 const r=r3();r.s=LENGTH-.09;r.x=2.2;r.sledX=-2.5;r.speed=25;
 r._eject('swing','sled',-1);let seen=[];for(let i=0;i<900&&r.phase!=='result';i++){r.tick(1/120);seen.push(...r.events().map(e=>e.type));}
 assert.equal(r.s,LENGTH);assert.equal(r.outcome,'clear');
 assert.deepEqual(seen.slice(-7),['eject','wait','return','mount','recover','finish','result']);
});
test('after crossing, only decorative movement continues; timing, best-speed data and counters freeze forever',()=>{
 const r=r3();Object.assign(r,{s:LENGTH-.1,speed:26,peakSpeed:29,catches:5,impacts:4,ejections:3,elapsed:65});r.events();
 r.tick(RULES.step);assert.equal(r.phase,'finish');assert.equal(r.outro.s,LENGTH);assert.equal(r.outro.speed,r.speed);
 const stats=()=>[r.s,r.speed,r.elapsed,r.peakSpeed,r.catches,r.impacts,r.ejections,r.outcome];
 const final=stats(),events=r.events();let count=0,visual=r.outro.s;
 while(r.phase!=='result'&&count++<120){r.tick(RULES.step,{steer:-1,brake:1});events.push(...r.events());assert.ok(r.outro.s>visual);visual=r.outro.s;assert.deepEqual(stats(),final);}
 assert.ok(r.outro.s>LENGTH+20);assert.deepEqual(events.map(e=>e.type),['finish','result']);
 const stopped=r.outro.s;assert.equal(r.pause(),true);r.tick(.24);assert.equal(r.outro.s,stopped);r.resume();assert.equal(r.phase,'result');
 for(let n=0;n<1000;n++)r.tick(.25,{steer:1,brake:1});
 assert.ok(r.outro.s>stopped+4800);assert.ok(Math.abs(r.outro.speed-21.2)<.02);assert.deepEqual(stats(),final);assert.deepEqual(r.events(),[]);
 r.start();assert.equal(r.outro,null); assert.equal(r.s,0);assert.equal(r.elapsed,0);assert.equal(r.ejections,0);
});
test('well beyond three rail contacts and falls the ordinary neutral run still finishes',()=>{
 const {r,ev}=runRace(Race,noop);
 assert.equal(r.outcome,'clear');assert.equal(r.s,LENGTH);assert.ok(r.impacts>=4);assert.ok(r.ejections>=4);
 assert.equal(ev.filter(e=>e.type==='eject').length,r.ejections);
 assert.equal(ev.filter(e=>e.type==='recover').length,r.ejections);
 assert.ok(r.elapsed>100&&r.elapsed<155);
 assert.equal(ev.at(-1).type,'result');
});
test('pace decisions change final time and catches while all safe lines remain achievable',()=>{
 let safe=runRace(Race,r=>drive(r,'gentle')).r,quick=runRace(Race,r=>drive(r)).r,drag=runRace(Race,r=>drive(r,'held-brake')).r;
 for(let r of [safe,quick,drag]){assert.equal(r.outcome,'clear');assert.equal(r.impacts,0);assert.equal(r.s,LENGTH);}
 assert.ok(quick.elapsed+15<safe.elapsed&&safe.elapsed<drag.elapsed);assert.ok(quick.catches>=8);assert.ok(quick.catches>safe.catches);
});
test('human-rate discrete key decisions, not instantaneous telemetry: 4 Hz steering can win',()=>{
 let {r}=runRace(Race,keyPilot(.25));assert.equal(r.outcome,'clear');assert.equal(r.impacts,0);assert.ok(r.catches>=8);
});
test('leaning on a rail or using brake constantly is possible but not competitive',()=>{
 const quick=runRace(Race,lateBrake).r;
 for(let ctrl of [{brake:1},{steer:1},{steer:-1}]){const {r}=runRace(Race,()=>ctrl);
 assert.equal(r.outcome,'clear');assert.ok(r.impacts>0);assert.equal(r.catches,0);assert.ok(r.elapsed>=quick.elapsed+17);}
});
for(let fps of [30,60,120])test('route complete, no crashes, predictable time at '+fps+' fps',()=>{
 let {r,ev}=runRace(Race,r=>drive(r),{fps});assert.equal(r.outcome,'clear');assert.equal(r.impacts,0);assert.ok(Math.abs(r.elapsed-69)<.2);assert.equal(ev.at(-1).type,'result');
});
test('invalid delta ignored; starting a retry clears all previous records and physics',()=>{
 let {r}=runRace(Race,noop);r.start();r.tick(NaN);r.tick(-1);assert.equal(r.countdown,3);assert.equal(r.slide,0);assert.equal(r.lean,0);assert.equal(r.impacts,0);assert.equal(r.ejections,0);assert.equal(r.recovery,null);assert.equal(r.scrapeAge,99);assert.equal(r.catches,0);assert.equal(r.outcome,null);
});
for(let latency of [.5,.7,.9])test('first S: even '+latency+' s after the 30 m warning, moderate held brake and one short rein pulse work',()=>{
 for(const duration of [.35,.65,1]){const r=new Race();r.start();let seen=-1,armedAt=0,guard=0;
 while(r.s<274&&r.impacts<3&&guard++<10000){const t=turnInfo(r.s);
 if(t.index!==seen&&t.distance<=30){seen=t.index;armedAt=r.rideTime;}
 const age=seen===t.index?r.rideTime-armedAt:-99,steer=age>=latency&&age<latency+duration?t.direction:0,brake=age>=latency&&(!t.active||r.s<t.end-12);
 r.tick(1/60,{steer,brake});}
 assert.equal(r.impacts,0);assert.ok(r.s>=274);assert.ok(r.rideTime<22);
 }
});

test('clean late-braking line beats a full-throttle run that throws Santa',()=>{
 const controlled=runRace(Race,lateBrake).r,alwaysFast=runRace(Race,r=>drive(r,'coast')).r;
 assert.equal(controlled.impacts,0);assert.equal(controlled.outcome,'clear');assert.ok(alwaysFast.impacts+alwaysFast.ejections>0);
 assert.ok(controlled.elapsed+2<alwaysFast.elapsed);
});
test('the final downhill eases smoothly into the nearly level town street at the timing line',()=>{
 const start=LENGTH-44;
 assert.ok(gradeAt(start)<-.04);
 for(const s of [start-.1,start,start+.1,LENGTH-22,LENGTH-.1,LENGTH,LENGTH+.1,LENGTH+70]){
  const slope=(heightAt(s+.005)-heightAt(s-.005))/.01;
  assert.ok(Math.abs(slope-gradeAt(s))<1e-5);
 }
 assert.ok(Math.abs(heightAt(LENGTH+150)-heightAt(LENGTH))<1);
});
