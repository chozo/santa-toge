import test from 'node:test';
import assert from 'node:assert/strict';
import {Race,RULES} from '../src/sim.mjs';
import {HAZARDS,JUMPS,RAMP,TURNS,LENGTH,WIDTH,BALL,ballX,liftAt,rampLift,nextAlert} from '../src/course.mjs';
import {drive,runRace,keyPilot,lateBrake} from '../tools/qa/pilot.mjs';
import {createWorld} from '../src/world.mjs';
const racing=(over={})=>{const r=new Race();r.start();for(let i=0;i<181;i++)r.tick(1/60);r.events();return Object.assign(r,over);};
const until=(r,done,ctrl={},max=3000)=>{const ev=[];for(let i=0;i<max&&!done(r);i++){r.tick(1/120,typeof ctrl==='function'?ctrl(r):ctrl);ev.push(...r.events());}return ev;};

test('jumps and obstacles sit on straights, with a boosted jump landing before the next bend or the line',()=>{
 for(const s of [...HAZARDS.map(h=>h.s),...JUMPS])assert.ok(!TURNS.some(t=>s>=t.start&&s<=t.end),'inside a bend: '+s);
 for(const j of JUMPS){const next=Math.min(LENGTH,...TURNS.filter(t=>t.start>j).map(t=>t.start)),f={flight:{s0:j,v:RULES.topSpeed}};
  assert.equal(liftAt(f,next),0);assert.ok(liftAt(f,j+10)>1);assert.ok(Math.abs(rampLift(j)-RAMP.height)<1e-9);assert.ok(Math.abs(liftAt(f,j+1e-6)-RAMP.height)<1e-3);}
});
test('every log leaves room for the sled, and the alert names the open side',()=>{
 for(const h of HAZARDS.filter(h=>h.type==='log')){const room=h.x0<=-WIDTH?WIDTH-h.x1:h.x0+WIDTH;assert.ok(room>3.4);
  const a=nextAlert(h.s-20);assert.equal(a.type,'log');assert.equal(a.distance,20);assert.equal(a.open,h.x0<=-WIDTH?1:-1);}
});
test('boost spends one bell per press, not per frame held, and is faster than the bend-free pace',()=>{
 const r=racing({bells:2}),plain=racing();
 for(let i=0;i<120;i++){r.tick(1/120,{boost:true});plain.tick(1/120);}
 assert.equal(r.boosts,1);assert.equal(r.bells,1);assert.ok(r.speed>plain.speed+5);
 until(r,q=>q.boostT<=0,{boost:true});r.tick(1/120,{boost:true});assert.equal(r.boosts,1);
 r.tick(1/120);r.tick(1/120,{boost:true});assert.equal(r.boosts,2);
 for(let i=0;i<300;i++)r.tick(1/120,{boost:i%2});assert.equal(r.boosts,2,'no bells left');assert.ok(r.speed<=RULES.topSpeed);
});
test('a hard hit on a log or snowball throws Santa once; a slow one only costs speed',()=>{
 for(const h of HAZARDS){
  const setup=speed=>{const r=racing({s:h.s-4,speed});r.hazards[h.index].age=h.type==='ball'?BALL.start/BALL.rate:0;const x=h.type==='log'?(h.x0+h.x1)/2:0;r.x=r.sledX=x;return r;};
  const fast=setup(24),ev=until(fast,r=>r.phase!=='race'||r.s>h.s+8);
  assert.equal(ev.find(e=>e.type==='eject')?.cause,h.type);assert.equal(fast.hazards[h.index].broken,true);assert.equal(fast.impacts,1);
  until(fast,r=>r.phase==='race');until(fast,r=>r.s>h.s+12);assert.equal(fast.ejections,1);
  const slow=setup(13),soft=until(slow,r=>r.s>h.s+8);assert.ok(soft.some(e=>e.type==='smash'));assert.equal(slow.ejections,0);
 }
});
test('threading a narrow gap rings a bell, a wide one does not',()=>{
 const h=HAZARDS.find(h=>h.type==='log'&&h.x0<=-WIDTH);
 for(const [x,want] of [[h.x1+1.1,1],[h.x1+2.9,0]]){const r=racing({s:h.s-3,speed:24,x,sledX:x});until(r,q=>q.s>h.s+8);assert.equal(r.impacts,0);assert.equal(r.nears,want);assert.equal(r.bells,1+want*RULES.gain.near);}
});
test('airborne team follows one arc and rewards a straight landing only',()=>{
 for(const slide of [0,2.6]){const r=racing({s:JUMPS[0]-3,speed:26,x:0,sledX:slide,sledV:slide*2});let high=0;
  const ev=until(r,q=>{high=Math.max(high,q.air);return q.s>JUMPS[0]+3&&q.air===0;}),land=ev.find(e=>e.type==='land');
  assert.ok(high>1.2);assert.ok(land.air>.45);if(!slide){assert.equal(land.rough,false);assert.equal(r.bells,1+RULES.gain.jump);}}
});
test('clean lines avoid every obstacle, and a retry resets bells and obstacles',()=>{
 for(const pilot of [r=>drive(r),r=>drive(r,'boost'),r=>drive(r,'gentle'),keyPilot(.25),lateBrake]){const {r}=runRace(Race,pilot);assert.equal(r.outcome,'clear');assert.equal(r.ejections,0);assert.equal(r.impacts,0);
  r.start();assert.equal(r.bells,1);assert.ok(r.hazards.every(h=>h.age===-1&&!h.done));}
});
test('well-timed boosts pay off, but mashing the button loses to clean driving',()=>{
 const pace=runRace(Race,q=>drive(q)).r,boost=runRace(Race,q=>drive(q,'boost')).r,mash=runRace(Race,q=>({boost:Math.floor(q.clock*4)%2})).r;
 assert.ok(boost.boosts>=5&&boost.elapsed<pace.elapsed-3);assert.ok(mash.elapsed>pace.elapsed+25);
});
test('set pieces and night draw finite coordinates without sprites',()=>{
 let n=0;const check=(...p)=>{n++;for(const x of p)if(typeof x==='number')assert.ok(Number.isFinite(x));},grad={addColorStop(){}},canvas={getBoundingClientRect:()=>({width:390,height:700})};
 const ctx=new Proxy({canvas,createLinearGradient:()=>grad,createRadialGradient:()=>grad},{get:(o,k)=>k in o?o[k]:check});canvas.getContext=()=>ctx;const world=createWorld(canvas);
 runRace(Race,q=>{if(q.phase==='race'&&Math.floor(q.s/7)!==q._shot){q._shot=Math.floor(q.s/7);world.draw(q,1/60);}return drive(q,'boost');});assert.ok(n>10000);
});
