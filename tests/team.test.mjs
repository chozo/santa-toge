import test from 'node:test';
import assert from 'node:assert/strict';
import {drawTeam,modelStats,recoveryRiderPose} from '../dist/team.mjs';
import {makeCamera} from '../dist/world.mjs';
const base={s:30,x:0,sledX:0,sledYaw:0,speed:22,phase:'race',elapsed:2,clock:2,lean:0};
function inspect(sim){
 let paths=[],p=[],ink='#000',n=0;
 const ctx={save(){},restore(){},get fillStyle(){return ink},set fillStyle(c){ink=c},beginPath(){p=[]},moveTo(x,y){p.push([x,y])},lineTo(x,y){p.push([x,y])},closePath(){},stroke(){},fill(){n++;if(p.length>=3) paths.push([ink,p]);}};
 const cam=makeCamera(sim,390,650,true), polys=drawTeam(ctx,cam.project,sim,{width:390,height:650,clock:2,reducedMotion:true});
 let stats={pts:paths.reduce((n,[c,p])=>n+p.length,0),polys,redX:0,redN:0,gold:0,min:Infinity,max:-Infinity,shape:0};
 for(let [c,path] of paths){let m=/^rgb\((\d+),(\d+),(\d+)\)$/.exec(c);for(let [x,y] of path){
  assert.ok(Number.isFinite(x)&&Number.isFinite(y));if(m){stats.min=Math.min(stats.min,x);stats.max=Math.max(stats.max,x);stats.shape+=x*.023+y*.017;
   if(+m[1]>+m[2]*2.25&&+m[1]>+m[3]*1.65){stats.redN++;stats.redX+=x;}
   if(+m[1]>+m[2]*1.11&&+m[2]>+m[3]*1.35)stats.gold++;
  }
 }}
 stats.redX/=stats.redN;return stats;
}
test('team contains substantial solid geometry, visible lacquer, coat, antlers and runners',()=>{
 let s=inspect(base),m=modelStats();assert.ok(s.polys>350&&s.pts>1200);assert.ok(m.deerBodyFaces>300&&m.santaFaces>400&&m.sledFaces>200);assert.ok(s.redN>80&&s.gold>80);
 assert.ok(s.max-s.min>55&&s.max-s.min<350);
});
test('outward lean changes the real projected red rider silhouette in both directions',()=>{
 let l=inspect({...base,lean:-1}),r=inspect({...base,lean:1});
 assert.ok(r.redX-l.redX>8,`red centroids ${l.redX} → ${r.redX}`);
});
const recovery=(subphase,progress,extra={})=>({...base,phase:'recovery',s:36,speed:0,recovery:{subphase,progress,originS:25.6,originX:-.8,originYaw:0,originLean:-.3,fallS:27.4,fallX:-2.4,side:-1,...extra}});
test('fall, getting up, running, and mounting are distinct complete finite rendered poses',()=>{
 const poses=[base,{...base,phase:'race',scrapeAge:.16,side:-1},recovery('fall',.43),recovery('wait',.22),recovery('return',.44),recovery('mount',.48)].map(inspect);
 assert.ok(new Set(poses.map(v=>Math.round(v.shape*8))).size>=5);
 for(const p of poses)assert.ok(p.redN>40);
});
test('the rider reaches the actual snow position and continuous return/mount anchors on both sides',()=>{
 for(const sg of [-1,1]){
  const ex={side:sg,fallX:sg*2.4};const pose=(stage,t)=>recoveryRiderPose(recovery(stage,t,ex));
  const fall=pose('fall',1),ground=pose('wait',0),standing=pose('wait',1),run=pose('return',0),rear=pose('return',1),mount=pose('mount',0),seat=pose('mount',1);
  assert.ok(Math.abs(fall.s-27.4)<1e-6);assert.ok(Math.abs(fall.x-sg*2.4)<1e-6);assert.ok(pose('fall',.40).y>fall.y+.7);
  for(const [a,b] of [[fall,ground],[standing,run],[rear,mount]])for(const key of ['s','x','y'])assert.ok(Math.abs(a[key]-b[key])<1e-6);
  assert.ok(standing.y>ground.y+.4);
  assert.ok(Math.abs(seat.s-(36-4.4-.13))<1e-6);
  assert.ok(Math.abs(seat.x)<1e-5);assert.equal(seat.seat,1);
 }
});
test('the frozen recovery pose persists while paused; a soft bump stays in the sled',()=>{
 const r=recovery('return',.36);
 assert.deepEqual(recoveryRiderPose(r),recoveryRiderPose({...r,phase:'paused',prevPhase:'recovery'}));
 assert.equal(recoveryRiderPose({...base,scrapeAge:.1,side:-1}),null);
});
test('Santa flails above the sled, then rolls twice with fading bounces through the snow',()=>{
 for(const side of [-1,1]){
  const pose=(p)=>recoveryRiderPose(recovery('fall',p,{side,fallX:side*2.4,originX:side*.8}));
  const air=pose(.23),hit=pose(.43),roll=pose(.59),rest=pose(1);
  assert.ok(air.y>1.65&&air.flail>.9&&air.tuck===0);
  assert.ok(roll.tuck>.98&&roll.flail===0&&roll.dust>0);
  assert.ok(side*(hit.roll-roll.roll)>Math.PI);
  assert.ok(Math.abs(side*(hit.roll-rest.roll)-4*Math.PI)<1e-9);
  for(let i=2;i<=50;i++){
   const old=pose((i-1)/50),now=pose(i/50);
   assert.ok(now.s>=old.s&&side*(now.x-old.x)>=0&&side*(old.roll-now.roll)>=-1e-9);
  }
  assert.equal(rest.dust,0);
  assert.equal(rest.tuck,0);
 }
});
