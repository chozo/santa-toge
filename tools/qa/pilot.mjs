// For reproducible balance tests only; the deployed application has no assist or autopilot.
import {curveAt,turnInfo,HAZARDS,ballX} from '../../src/course.mjs';
// Aim for the open side of a log, or behind/ahead of where the snowball will be on arrival.
export function dodge(r,target){
 for(const h of HAZARDS){
  const d=h.s-r.s;if(d<-5.6||d>42||r.hazards[h.index].done)continue;
  if(h.type==='log')return h.x0<-1?2.4:-2.4;
  const bx=ballX(h,Math.max(0,r.hazards[h.index].age)+Math.max(0,d)/Math.max(12,r.speed));
  if(Math.abs(bx)<6)return Math.max(-3.2,Math.min(3.2,bx>0?bx-3.1:bx+3.1));
 }
 return target;
}
export function drive(r,mode='pace'){
 const v=r.speed,look=turnInfo(r.s+v*.65),here=turnInfo(r.s),curve=curveAt(r.s+v*.18),
  ahead=look.active?look.direction:0, target=dodge(r,ahead*(mode==='pace'||mode==='boost'?1.95:1.35));
 const desired=(target-r.x)*1.65 - r.vx*.17 + curve*v*v*.34;
 const steer=Math.max(-1,Math.min(1,desired/(4.9+v*.105)));
 const bLook=turnInfo(r.s+v*.94), risky=bLook.active||here.active;
 const limit=(bLook.active?bLook:here).severity>=3?21.7:25.8;
 let brake=risky?Math.max(0,Math.min(1,(v-limit)*.64)):0;
 if(mode==='gentle')brake=risky?Math.max(0,Math.min(1,(v-16.5)*.66)):0;
 if(mode==='held-brake')brake=1;
 if(mode==='coast')brake=0;
 const clearRoad=mode==='boost'&&!risky&&turnInfo(r.s).distance>30&&brake===0;
 return {steer,brake,boost:clearRoad&&r.boostT<=0&&r.bells>=1};
}
export function runRace(Race,fn,opts={}){
 let r=new Race();r.start();let logs=[],ev=[];let step=1/(opts.fps||60),timer=0,prevSecond=-1;
 while(r.phase!=='result'&&timer<240){
  r.tick(step,fn(r));timer+=step;
  ev.push(...r.events().map(e=>({s:+r.s.toFixed(1),v:+r.speed.toFixed(1),x:+r.x.toFixed(1),rear:+r.sledX.toFixed(1),...e})));
  if(Math.floor(r.rideTime)!==prevSecond){logs.push({t:r.rideTime,s:r.s,x:r.x,rear:r.sledX,lean:r.lean});prevSecond=Math.floor(r.rideTime);}
 }
 return {r,ev,logs};
}
export function keyPilot(period=.25,fast=false){
 let last=-1,cmd={steer:0,brake:0};
 return r=>{const now=Math.floor(r.rideTime/period);
 if(now!==last){last=now;const t=turnInfo(r.s+12),inside=dodge(r,t.active?t.direction*1.6:0),err=inside-r.x-.3*r.vx;cmd={steer:Math.abs(err)>.4?Math.sign(err):0,brake:+(t.active&&r.speed>(t.severity===3?(fast?25:22.2):26))};}return cmd;};
}

export function lateBrake(r){
 const v=r.speed, turn=turnInfo(r.s+v*.65), curved=curveAt(r.s+v*.18),
       target=dodge(r,(turn.active?turn.direction:0)*1.95),
       steer=((target-r.x)*1.65-r.vx*.17+curved*v*v*.34)/(4.9+v*.105),
       b=turnInfo(r.s+v*.6);
 return {steer,brake:b.active&&b.severity===3?Math.max(0,Math.min(1,(v-26)*.64)):0};
}
