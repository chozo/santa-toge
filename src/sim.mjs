import {curveAt,gradeAt,runoutCurveAt,turnInfo,TURNS,WIDTH,LENGTH,HAZARDS,BALL,ballX,JUMPS,liftAt} from './course.mjs';
export {WIDTH,LENGTH};
export const RULES=Object.freeze({halfWidth:WIDTH,step:1/120,recovery:Object.freeze({fall:1.05,wait:.50,return:1.10,mount:.85}),
 bells:3,boostTime:1.5,boostPush:7.5,topSpeed:39,gain:Object.freeze({catch:.5,near:.5,graze:.35,jump:.35})});
const clamp=(a,min,max)=>Math.max(min,Math.min(max,a)),exp=(rate,t)=>1-Math.exp(-rate*t),dflt={};
const SLED_TRAIL=4.4, DEER_EDGE=.71, SLED_EDGE=.65, HYSTERESIS=.26;
const rearEdge=r=>SLED_EDGE+Math.sin(Math.abs(r.sledYaw))*.57;
const afterLine=phase=>phase==='finish'||phase==='result';
const active=phase=>['race','countdown','recovery'].includes(phase)||afterLine(phase);
export class Race {
 constructor(){this.reduceMotion=false;this.reset();}
 reset(){
  Object.assign(this,{phase:'ready',prevPhase:null,outcome:null,s:0,x:0,vx:0,sledX:0,sledV:0,sledYaw:0,lean:0,leanV:0,speed:0,peakSpeed:0,elapsed:0,clock:0,rideTime:0,steer:0,brake:0,slide:0,tension:0,
  impacts:0,ejections:0,catches:0,countdown:3,side:0,endAge:0,catchAge:99,invul:0,scrapeAge:99,
  impactPart:'sled',hitPointS:0,hitPointX:0,recovery:null,outro:null,_rail:[false,false],_loaded:0,
  runId:(this.runId||0)+1,_buf:[],_acc:0,_turnId:-1,_maxOut:0,_apexSpeed:0,_nextCatch:null,_turnDirty:false,
  bells:1,boostT:0,boosts:0,nears:0,flight:null,air:0,airAge:0,hazards:HAZARDS.map(()=>({age:-1,broken:false,done:false,min:9})),
  _boostHeld:false,_graze:9});
 }
 start(){this.reset();this.phase='countdown';this.notify('ready');}
 notify(type,data={}){this._buf.push({type,...data});}
 events(){let e=this._buf;this._buf=[];return e;}
 pause(){if(active(this.phase)){this.prevPhase=this.phase;this.phase='paused';return true;}return false;}
 resume(){if(this.phase==='paused'){this.phase=this.prevPhase;this.prevPhase=null;return true;}return false;}
 tick(dt,control=dflt){
  if(!Number.isFinite(dt)||dt<=0||!active(this.phase))return;
  this._acc+=Math.min(dt,.25);const step=RULES.step;
  let steer=clamp(+control.steer||0,-1,1),brake=clamp(+control.brake||0,0,1);
  const wants=!!control.boost;
  if(wants&&!this._boostHeld)this._boost();
  this._boostHeld=wants;
  while(this._acc+1e-9>=step){this._acc-=step;this._step(step,steer,brake);}
 }
 _boost(){
  if(this.phase!=='race'||this.boostT>0||this.bells<1)return;
  this.bells-=1;this.boostT=RULES.boostTime;this.boosts++;this.notify('boost');
 }
 _gain(kind){this.bells=Math.min(RULES.bells,this.bells+RULES.gain[kind]);}
 _step(dt,h,b){
  this.clock+=dt;
  if(this.phase==='countdown'){this.countdown=Math.max(0,this.countdown-dt);if(this.countdown<1e-7){this.countdown=0;this.phase='race';this.speed=15;this.notify('start');}return;}
  if(afterLine(this.phase)){
   this.endAge+=dt;this._outroTick(dt);
   if(this.phase==='finish'&&this.endAge>=.92){this.phase='result';this.notify('result');}
   return;
  }
  for(const q of this.hazards)if(q.age>=0)q.age+=dt;
  if(this.phase==='recovery'){this.elapsed+=dt;this.scrapeAge+=dt;this._recoverTick(dt);return;}
  if(this.phase!=='race')return;
  this.invul=Math.max(0,this.invul-dt);this.rideTime+=dt;this.elapsed+=dt;this.catchAge+=dt;this.scrapeAge+=dt;
  this.boostT=Math.max(0,this.boostT-dt);const flying=this.air>0;if(flying)b=0;
  this.steer+=(h-this.steer)*exp(9,dt);this.brake+=(b-this.brake)*exp(10,dt);
  const slope=-gradeAt(this.s),roadCurve=curveAt(this.s),rearCurve=curveAt(this.s-SLED_TRAIL);
  const v=this.speed, centrip=roadCurve*v*v, rForce=rearCurve*v*v;
  // Deer actively follow the road's sweep; at speed, imperfect grip takes them outwards.
  const laneV=this.steer*(4.9+.105*v)*(flying?.45:1)*(1-.40*this.brake) - centrip*.34*(1-.40*this.brake);
  this.vx+=(laneV-this.vx)*exp(3.9,dt);this.x+=this.vx*dt;
  // The runner sled has no steering of its own. Signed centrifugal load, a damped
  // lateral spring (traces), and brake drag model its delayed outward swing/snap-back.
  let k=3.82+this.brake*2.85, damp=2.05+this.brake*1.6;
  const rearA=k*(this.x-this.sledX) + .57*this.vx - damp*this.sledV - .88*rForce;
  this.sledV+=rearA*dt;this.sledX+=this.sledV*dt;this.slide=this.sledX-this.x;
  const yawGoal=clamp(Math.atan2(this.x-this.sledX,SLED_TRAIL)-.029*this.sledV,-.94,.94);
  this.sledYaw+=(yawGoal-this.sledYaw)*exp(5.4,dt);
  const leanGoal=clamp(.31*this.slide-.054*rearA-.045*rForce,-1.02,1.02);
  this.leanV+=(19*(leanGoal-this.lean)-4.6*this.leanV)*dt;this.lean=clamp(this.lean+this.leanV*dt,-1.12,1.12);
  this.tension=clamp(Math.abs(this.slide)/4.2 + .028*Math.abs(this.sledV),0,1);
  const resistance=(flying?.0022:.00335)*v*v+.011*Math.abs(centrip)+.018*Math.abs(this.vx);
  const floor=this.invul>0?11.8*(1-this.invul/1.10)**1.30:11.8;
  this.speed=clamp(v+(2.28+8.6*slope-resistance-this.brake*7.6+(this.boostT>0?RULES.boostPush:0))*dt,floor,RULES.topSpeed);this.peakSpeed=Math.max(this.speed,this.peakSpeed);
  const from=this.s;this.s=Math.min(LENGTH,this.s+this.speed*dt);
  this._flightTick(dt,from);
  const info=turnInfo(this.s);
  if(info.active&&info.index!==this._turnId){this._turnId=info.index;this._turnDirty=this.invul>0;this._maxOut=0;this._apexSpeed=0;this._graze=9;}
  if(info.active){this._graze=Math.min(this._graze,WIDTH-Math.max(Math.abs(this.x)+DEER_EDGE,Math.abs(this.sledX)+rearEdge(this)));this._maxOut=Math.max(this._maxOut,-info.direction*this.slide);if(Math.abs(this.s-info.apex)<8)this._apexSpeed=Math.max(this._apexSpeed,this.speed);}
  else if(this._turnId>=0){
   const prev=TURNS[this._turnId];if(!this._turnDirty&&this._maxOut>1.25&&this._apexSpeed>=17.0)
      this._nextCatch={until:prev.end+36,dir:prev.direction,out:this._maxOut,turn:this._turnId};
   if(!this._turnDirty&&this._graze<.7&&this._apexSpeed>=20){this.nears++;this._gain('graze');this.notify('near',{what:'rail'});}
   this._turnId=-1;
  }
  if(this._hazardTick()||this._railTick(dt))return;
  // A long, violent outward swing can unseat Santa even if nothing touches the rail.
  const extreme=this.invul<=0&&this.air<=0&&this.speed>21&&Math.abs(this.slide)>4.72&&Math.abs(this.lean)>.97&&this.tension>.96;
  this._loaded=extreme?this._loaded+dt:Math.max(0,this._loaded-dt*3);
  if(this._loaded>=.14){this._eject('swing','sled',Math.sign(this.slide)||1);return;}
  if(this._nextCatch){
   const c=this._nextCatch;if(this.s>c.until)this._nextCatch=null;
   else if(Math.abs(this.slide)<1 && Math.abs(this.sledX)<WIDTH-1.2){this.catches++;this.catchAge=0;this._gain('catch');this.notify('catch',{index:c.turn,peak:c.out});this._nextCatch=null;}
  }
  if(this.s>=LENGTH){
   this.phase='finish';this.endAge=0;this.outcome='clear';
   const {s,speed,x,vx,sledX,sledV,sledYaw,lean,leanV,steer,brake,slide,tension}=this;
   this.outro={s,speed,x,vx,sledX,sledV,sledYaw,lean,leanV,steer,brake,slide,tension};
   this.notify('finish');
  }
 }
 _flightTick(dt,from){
  for(const j of JUMPS)if(from<j&&this.s>=j){this.flight={s0:j,v:Math.max(5,this.speed)};this.airAge=0;this.notify('launch');}
  const was=this.air>0,up=this.flight?liftAt(this,this.s):0;
  this.air=this.flight&&this.s>=this.flight.s0?up:0;
  if(this.air>0)this.airAge+=dt;
  else if(was){
   const rough=Math.abs(this.slide)>1.5||Math.abs(this.vx)>3.4;
   if(rough){this.speed*=.86;this.leanV+=2.4*(Math.sign(this.slide)||1);}
   else if(this.airAge>.45)this._gain('jump');
   this.notify('land',{rough,air:this.airAge});
  }
 }
 _hazardTick(){
  for(const h of HAZARDS){
   const q=this.hazards[h.index];if(q.done)continue;
   if(q.age<0){if(this.s<h.s-BALL.trigger||this.s>h.s)continue;q.age=0;this.notify('hazard',{what:h.type});}
   const mid=h.type==='ball'?ballX(h,q.age):0;
   const clear=(x,half)=>h.type==='ball'?Math.abs(x-mid)-BALL.radius-half:h.x0<-1?x-half-h.x1:h.x0-x-half;
   let gap=9,part='deer';
   if(Math.abs(this.s-h.s)<.9)gap=clear(this.x,DEER_EDGE);
   if(Math.abs(this.s-SLED_TRAIL-h.s)<1.1){const g=clear(this.sledX,rearEdge(this));if(g<gap){gap=g;part='sled';}}
   q.min=Math.min(q.min,gap);
   if(gap<0&&this.invul<=0){
    q.broken=q.done=true;this.impacts++;this.impactPart=part;this._turnDirty=true;this._nextCatch=null;
    if(this.speed>=17.4){this._eject(h.type,part,Math.sign(part==='sled'?this.sledX-mid:this.x-mid)||1);return true;}
    this.speed*=.6;this.notify('smash',{what:h.type});
   }else if(this.s-SLED_TRAIL>h.s+1.2){
    q.done=true;
    if(q.min<.9&&q.min>=0){this.nears++;this._gain('near');this.notify('near',{what:h.type});}
   }
  }
  return false;
 }
 _outroTick(dt){
  // Presentation only: continue the crossing pose and then safely coast. None of
  // these values are ever copied into the time, distance or scoring state.
  const o=this.outro, road=runoutCurveAt(o.s),rear=runoutCurveAt(o.s-SLED_TRAIL),prev=o.speed;
  o.speed+=(21.2-o.speed)*exp(.76,dt);o.s+=(prev+o.speed)*.5*dt;
  const target=clamp(-road*o.speed*o.speed*.29,-1.05,1.05);
  o.vx+=(2.72*(target-o.x)-3.34*o.vx)*dt;o.x+=o.vx*dt;
  if(Math.abs(o.x)>WIDTH-DEER_EDGE){o.x=Math.sign(o.x)*(WIDTH-DEER_EDGE);if(o.vx*o.x>0)o.vx=0;}
  const rearA=3.82*(o.x-o.sledX)+.51*o.vx-2.4*o.sledV-.80*rear*o.speed*o.speed;
  o.sledV+=rearA*dt;o.sledX+=o.sledV*dt;
  const limit=WIDTH-rearEdge(o);
  if(Math.abs(o.sledX)>limit){o.sledX=Math.sign(o.sledX)*limit;if(o.sledV*o.sledX>0)o.sledV=0;}
  o.slide=o.sledX-o.x;o.tension=clamp(Math.abs(o.slide)/4.2+.028*Math.abs(o.sledV),0,1);
  const yawGoal=clamp(Math.atan2(o.x-o.sledX,SLED_TRAIL)-.029*o.sledV,-.80,.80);
  o.sledYaw+=(yawGoal-o.sledYaw)*exp(4.8,dt);
  const leanGoal=clamp(.31*o.slide-.054*rearA,-1.02,1.02);
  o.leanV+=(19*(leanGoal-o.lean)-4.6*o.leanV)*dt;o.lean=clamp(o.lean+o.leanV*dt,-1.12,1.12);
  o.steer+=(clamp(road*o.speed*o.speed*.17,-.35,.35)-o.steer)*exp(3,dt);o.brake*=Math.exp(-5*dt);
 }
 _railTick(dt){
  const reach=rearEdge(this);
  for(let i=0;i<2;i++){
   const side=i===0?-1:1, deer=side*this.x+DEER_EDGE, sled=side*this.sledX+reach, edge=Math.max(deer,sled);
   if(edge<WIDTH-HYSTERESIS)this._rail[i]=false;
   if(edge<=WIDTH)continue;
   const impact=this.invul<=0&&!this._rail[i],part=sled>=deer?'sled':'deer';
   const lateral=side*(part==='sled'?this.sledV:this.vx);
   if(impact){
    this._rail[i]=true;this.impacts++;this.impactPart=part;this.side=side;this.scrapeAge=0;
    this.hitPointS=this.s-(part==='sled'?SLED_TRAIL:0);this.hitPointX=side*(WIDTH+.39);
    this._turnDirty=true;this._nextCatch=null;
    const hard=this.air<=0&&this.speed>=17.4&&(lateral>=(part==='sled'?4.10:5.35)||(this.speed>20&&part==='sled'&&Math.abs(this.slide)>4.22));
    if(hard){this._eject('rail',part,side);return true;}
    // One discrete speed loss per contact; the remaining sustained rub is mild drag.
    this.speed=Math.max(10.5,this.speed*(.85-.05*clamp(lateral/7,0,1)));
    this.leanV-=side*1.45;this.notify('scrape',{part,side});
   }else if(this.invul<=0){
    // A held steering input cannot turn the guardrail into the fastest racing line.
    this._turnDirty=true;this._nextCatch=null;
    this.speed=Math.max(10.5,this.speed-(.55+Math.max(0,this.speed-13)*.75)*dt);
   }
   if(deer>WIDTH){this.x=side*(WIDTH-DEER_EDGE-.018);if(this.vx*side>0)this.vx*=impact?-.23:0;}
   if(sled>WIDTH){this.sledX=side*(WIDTH-reach-.018);if(this.sledV*side>0)this.sledV*=impact?-.28:0;}
  }
  this.slide=this.sledX-this.x;
  return false;
 }
 _eject(cause,part,side){
  this.ejections++;this.impactPart=part;this.side=side;this._turnDirty=true;this._nextCatch=null;this._loaded=0;this.boostT=0;this.flight=null;this.air=0;
  const originS=this.s-SLED_TRAIL,originX=this.sledX,launchSpeed=Math.min(this.speed*.56,13,Math.max(0,(LENGTH-this.s-.025)*2/RULES.recovery.fall));
  const coast=launchSpeed*RULES.recovery.fall*.5, tumbleDistance=Math.min(clamp(this.speed*.16,1.7,3.8),Math.max(.15,coast*.78));
  this.recovery={subphase:'fall',time:0,progress:0,cause,side,originS,originX,
    originYaw:this.sledYaw,originLean:this.lean, fallS:originS+tumbleDistance,fallX:clamp(originX+side*1.68,-WIDTH+.06,WIDTH-.06),
    startS:this.s,startX:this.x, coast, launchSpeed};
  this.phase='recovery';this.speed=launchSpeed;this.vx=0;this.steer=0;this.brake=0;
  this.notify('eject',{part,side,cause});
 }
 _recoverTick(dt){
  const r=this.recovery,d=RULES.recovery[r.subphase];
  r.time=Math.min(d,r.time+dt);if(d-r.time<1e-9)r.time=d;r.progress=r.time/d;
  if(r.subphase==='fall'){
   const u=r.progress, settle=u*u*(3-2*u);
   // Integrated braking curve: at the start input is locked, and at the end both stop at the same course distance for all waiting phases.
   this.s=Math.min(LENGTH,r.startS+r.coast*(2*u-u*u));this.speed=r.launchSpeed*(1-u);
   this.x=r.startX*(1-settle);this.sledX=r.originX*(1-settle);
   this.sledV=-r.originX*6*u*(1-u)/d;this.sledYaw=r.originYaw*(1-settle);
   this.lean=r.originLean*(1-settle);this.leanV=0;this.slide=this.sledX-this.x;this.tension=Math.abs(this.slide)*.19;
  }
  if(r.time+1e-9<d)return;
  const next={fall:'wait',wait:'return',return:'mount'}[r.subphase];
  if(next){r.subphase=next;r.time=0;r.progress=0;this.notify(next,{side:r.side});return;}
  this.phase='race';this.recovery=null;this.speed=0;this.invul=1.10;
  this._rail.fill(false);this._loaded=0;this.notify('recover');
 }
}
