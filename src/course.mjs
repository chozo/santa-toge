// Distance is in metres along the projected centre line. +x right, +y up, +z forward.
// Each bend has a smooth clothoid-like entry and exit: no discontinuity at signage.
export const WIDTH=4.8, LENGTH=1640;
const def=[
 [66,148,1,.0195,'白樺の右'],[171,253,-1,.0215,'白樺の左'],
 [307,405,1,.0250,'稲妻折返し'],[429,490,-1,.013,'粉雪の左'],
 [558,644,-1,.023,'月見ヘアピン'],[674,731,1,.017,'月見の出口'],
 [790,853,1,.020,'氷壁の右'],[864,932,-1,.021,'氷壁の左'],
 [998,1106,1,.023,'銀嶺ヘアピン'],[1146,1218,-1,.020,'針葉樹の左'],
 [1274,1345,-1,.018,'鳴鈴の左'],[1356,1441,1,.024,'鳴鈴の右'],
 [1496,1573,-1,.021,'最終の左']
];
export const TURNS=Object.freeze(def.map(([start,end,direction,k,name],i)=>Object.freeze({start,end,direction,k,name,index:i,apex:(start+end)/2,severity:k>=.022?3:k>=.018?2:1})));
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
export function curveAt(s){for(const q of TURNS)if(s>=q.start&&s<q.end){let u=(s-q.start)/(q.end-q.start);return q.direction*q.k*Math.min(1,Math.sin(Math.PI*u)*1.85)**2;}return 0;}
const mountainGrade=s=>-.064-.031*Math.sin(s*.008+.5)-.014*Math.sin(s*.023),
 mountainHeight=s=>-.064*s+.031/.008*(Math.cos(s*.008+.5)-Math.cos(.5))+.014/.023*(Math.cos(s*.023)-1);
// The last straight eases from the downhill into the level valley street.
const VALLEY_START=LENGTH-44, FLAT_GRADE=-.004, vg=mountainGrade(VALLEY_START), vh=mountainHeight(VALLEY_START),
 flatHeight=vh+(LENGTH-VALLEY_START)*(vg+FLAT_GRADE)/2;
export function gradeAt(s){
 if(s<=VALLEY_START)return mountainGrade(s);
 const u=clamp((s-VALLEY_START)/(LENGTH-VALLEY_START),0,1);
 return vg+(FLAT_GRADE-vg)*u*u*(3-2*u);
}
export function heightAt(s){
 if(s<=VALLEY_START)return mountainHeight(s);
 if(s>=LENGTH)return flatHeight+(s-LENGTH)*FLAT_GRADE;
 const d=s-VALLEY_START,u=d/(LENGTH-VALLEY_START);
 return vh+d*(vg+(FLAT_GRADE-vg)*u*u*(1-u*.5));
}
const step=2, lim=LENGTH, table=[];let x=0,z=0,yaw=0;
for(let s=0;s<=lim;s+=step){table.push({x,z,yaw});const delta=curveAt(s+step*.5)*step;x+=Math.sin(yaw+delta*.5)*step;z+=Math.cos(yaw+delta*.5)*step;yaw+=delta;}
// After the timing line, advance through a separate decorative S-shaped road. Each
// period joins at the same heading and translates forward, never snapping back.
const runoutSpan=384,turnRate=Math.PI*2/runoutSpan,runoutAmplitude=.56,runout=[];
const runoutYaw=s=>{const q=s*turnRate;return runoutAmplitude*Math.sin(q)*(.5-.5*Math.cos(q));};
export function runoutCurveAt(s){const q=Math.max(0,s-LENGTH)%runoutSpan*turnRate,c=Math.cos(q);return runoutAmplitude*turnRate*(.5+.5*c-c*c);}
x=0;z=0;
for(let s=0;s<=runoutSpan;s+=step){runout.push([x,z,runoutYaw(s)]);const a=runoutYaw(s+step*.5);x+=Math.sin(a)*step;z+=Math.cos(a)*step;}
const runoutShift=runout.at(-1)[1],end=table.at(-1),endCos=Math.cos(end.yaw),endSin=Math.sin(end.yaw);
export function trackPose(s){
 if(!Number.isFinite(s))s=0;
 if(s>LENGTH){
  const p=(s-LENGTH)%runoutSpan,laps=Math.floor((s-LENGTH)/runoutSpan),k=Math.floor(p/step),u=p/step-k,a=runout[k],b=runout[k+1];
  const dx=a[0]+(b[0]-a[0])*u,dz=a[1]+(b[1]-a[1])*u+laps*runoutShift;
  return{x:end.x+endCos*dx+endSin*dz,y:heightAt(s),z:end.z-endSin*dx+endCos*dz,yaw:end.yaw+runoutYaw(p)};
 }
 const i=Math.floor(clamp(s/step,0,table.length-2)),u=clamp(s/step-i,0,1),a=table[i],b=table[i+1],h=a.yaw+(b.yaw-a.yaw)*u;
 const tail=Math.min(0,s);return {x:a.x+(b.x-a.x)*u+Math.sin(h)*tail,y:heightAt(s),z:a.z+(b.z-a.z)*u+Math.cos(h)*tail,yaw:h};
}
export function turnInfo(s){
 const t=TURNS.find(t=>s<t.end);if(!t)return{direction:0,severity:0,distance:Math.max(0,LENGTH-s),name:'フィニッシュ',active:false,index:-1};
 return {...t,distance:Math.max(0,t.start-s),active:s>=t.start};
}

// ---- Set pieces. All sit on straights, at fixed distances, so a run stays learnable. ----
// log: spans x0..x1 and leaves one side open. ball: rolls across from side `from` once the
// team is `BALL.trigger` metres away, so approach speed decides where it is met.
export const HAZARDS=Object.freeze([
 {type:'ball',s:524,from:1},{type:'log',s:964,x0:-WIDTH,x1:.1},
 {type:'ball',s:1250,from:-1},{type:'log',s:1470,x0:-.1,x1:WIDTH}
].map((h,index)=>Object.freeze({...h,index})));
export const BALL=Object.freeze({trigger:62,radius:1,start:7.5,rate:3.4});
export const ballX=(h,age)=>h.from*(BALL.start-BALL.rate*age);
export const JUMPS=Object.freeze([264,744,1592]);
// A rounded snowdrift: `length` metres of rise to `height`, leaving the crest at slope `kick`.
export const RAMP=Object.freeze({length:5.5,height:1.05,kick:.19});
export function rampLift(s){for(const j of JUMPS){const d=s-j;if(d>=-RAMP.length&&d<=0){const u=(d+RAMP.length)/RAMP.length;return RAMP.height*u*u*(3-2*u)+RAMP.kick*RAMP.length*u*u*(u-1);}}return 0;}
// Height above the road for any point of the team. The arc depends on distance from the lip,
// so the sled follows the same path as the deer 4.4 m later.
export function liftAt(sim,s){
 const f=sim?.flight,d=f?s-f.s0:-1;
 if(d>0)return Math.max(0,RAMP.height+RAMP.kick*d-8*d*d/(f.v*f.v));
 return rampLift(s);
}
// Next thing to announce that is not a bend.
export function nextAlert(s){
 let best=null;
 for(const h of HAZARDS)if(h.s>s&&(!best||h.s<best.s))best={type:h.type,s:h.s,open:h.type==='log'?(h.x0<-1?1:-1):0};
 for(const j of JUMPS)if(j>s&&(!best||j<best.s))best={type:'jump',s:j,open:0};
 return best&&{...best,distance:best.s-s};
}
