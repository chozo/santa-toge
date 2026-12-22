// Light, weather and set pieces layered onto the CPU road renderer in world.mjs.
// Everything soft (glows, powder) is a small pre-rendered sprite, so a frame costs a few
// hundred drawImage calls instead of live gradients. Without a DOM the sprites are absent
// and callers simply draw nothing.
import {WIDTH,HAZARDS,BALL,ballX,JUMPS,RAMP,rampLift,liftAt} from './course.mjs';
const TAU=Math.PI*2,clamp=(n,a,b)=>Math.max(a,Math.min(b,n)),mix=(a,b,t)=>a+(b-a)*t;
const smooth=x=>{const u=clamp(x,0,1);return u*u*(3-2*u);},mod=(a,n)=>((a%n)+n)%n;
export function noise(i){let k=Math.imul((i|0)^0x7f4a7c15,0x45d9f3b);k=Math.imul(k^(k>>>16),0x45d9f3b);return ((k^(k>>>16))>>>0)/4294967296;}

// ---- Time of day: sunset at the summit, full night by the town. ----
const LEVELS=20,nightTint=[.29,.40,.68];
export const nightAt=s=>smooth((s-170)/1000);
let level=0,tints=new Map();
export function setNight(n){const l=Math.round(clamp(n,0,1)*LEVELS);if(l!==level){level=l;tints=new Map();}return level/LEVELS;}
// Opaque scene colours darken with the evening. rgba() overlays and anything emissive are left alone.
export function tint(c){
 if(!level||typeof c!=='string'||(c[0]!=='#'&&!c.startsWith('rgb(')))return c;
 let t=tints.get(c);if(t)return t;
 let v;if(c[0]==='#'){const n=parseInt(c.slice(1),16);v=[n>>16,n>>8&255,n&255];}else v=c.slice(4,-1).split(',').map(Number);
 t='rgb('+v.map((a,i)=>Math.round(a*mix(1,nightTint[i],level/LEVELS))).join(',')+')';
 if(tints.size>9000)tints.clear();tints.set(c,t);return t;
}

// ---- Sprites ----
const sprites=new Map();
function sheet(w,h,paint){if(typeof document==='undefined'||!document.createElement)return null;const c=document.createElement('canvas');if(!c.getContext)return null;c.width=w;c.height=h;paint(c.getContext('2d'));return c;}
function sprite(name){
 if(sprites.has(name))return sprites.get(name);
 let img;
 if(name==='puff')img=sheet(96,96,g=>{const base=g.createRadialGradient(48,46,0,48,48,47);base.addColorStop(0,'rgba(238,246,252,.62)');base.addColorStop(.5,'rgba(230,240,249,.30)');base.addColorStop(1,'rgba(226,238,248,0)');g.fillStyle=base;g.fillRect(0,0,96,96);for(let i=0;i<13;i++){const a=i*2.399,r=6+noise(i*13+5)*19,x=48+Math.cos(a)*r,y=48+Math.sin(a)*r,q=9+noise(i*3+1)*11,l=g.createRadialGradient(x,y,0,x,y,q);l.addColorStop(0,'rgba(240,247,252,.30)');l.addColorStop(1,'rgba(226,238,248,0)');g.fillStyle=l;g.fillRect(0,0,96,96);}});
 else if(name==='aurora')img=sheet(2,128,g=>{const l=g.createLinearGradient(0,0,0,128);l.addColorStop(0,'rgba(120,70,220,0)');l.addColorStop(.35,'rgba(110,90,235,.35)');l.addColorStop(.72,'rgba(50,235,165,.75)');l.addColorStop(.93,'rgba(150,255,205,.9)');l.addColorStop(1,'rgba(120,255,200,0)');g.fillStyle=l;g.fillRect(0,0,2,128);});
 else img=sheet(64,64,g=>{const l=g.createRadialGradient(32,32,0,32,32,32);l.addColorStop(0,'rgba('+name+',1)');l.addColorStop(.16,'rgba('+name+',.55)');l.addColorStop(.45,'rgba('+name+',.16)');l.addColorStop(1,'rgba('+name+',0)');g.fillStyle=l;g.fillRect(0,0,64,64);});
 sprites.set(name,img);return img;
}
export const LIGHT={warm:'255,186,96',red:'255,74,54',green:'92,255,140',blue:'110,176,255',gold:'255,214,110',white:'232,242,255'};
export function glow(ctx,x,y,rx,color,alpha,ry=rx){
 const img=sprite(color);if(!img||alpha<=.01||rx<.4)return;
 ctx.globalCompositeOperation='lighter';ctx.globalAlpha=Math.min(1,alpha);ctx.drawImage(img,x-rx,y-ry,rx*2,ry*2);
 ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
}
export function puff(ctx,x,y,r,alpha){const img=sprite('puff');if(!img||alpha<=.01)return false;ctx.globalAlpha=Math.min(1,alpha);ctx.drawImage(img,x-r,y-r,r*2,r*2);ctx.globalAlpha=1;return true;}

// ---- Sky ----
let veil=null;
export function nightSky(ctx,c,n,clock,still){
 if(n<=.02)return;const {w,h,cX,cY,yaw}=c;
 ctx.save();ctx.globalCompositeOperation='multiply';ctx.fillStyle='rgb('+nightTint.map((v,i)=>Math.round(255*mix(1,[.26,.36,.62][i],n))).join(',')+')';ctx.fillRect(0,0,w,h);ctx.restore();
 const time=still?0:clock,horizon=cY-h*.12;
 for(let i=0;i<120;i++){
  const a=mod(noise(i*5)*TAU-yaw+Math.PI,TAU)-Math.PI;if(Math.abs(a)>1.15)continue;
  const x=cX+Math.tan(a)*c.f,y=(noise(i*11)**1.3)*horizon;if(x<0||x>w)continue;
  const q=.5+noise(i*17)*.9;ctx.fillStyle='rgba(240,246,255,'+(n*(.35+.5*noise(i*3)+.15*Math.sin(time*2+i)))+')';ctx.fillRect(x,y,q,q);
 }
 const img=sprite('aurora'),power=smooth((n-.35)/.55);if(!img||power<=0)return;
 // Curtains are painted one pixel wide on a tiny canvas; scaling it up blends them seamlessly.
 const sky=veil||=sheet(128,96,()=>{}),g=sky.getContext('2d'),step=w/128,down=96/horizon;g.clearRect(0,0,128,96);g.globalCompositeOperation='lighter';
 for(let band=0;band<2;band++)for(let i=0;i<128;i++){const x=(i+.5)*step;
  const a=(x-cX)/c.f+yaw,wave=Math.sin(a*2.6+band*2+time*.11)+.5*Math.sin(a*6.1-time*.17+band),
   curtain=.55+.45*Math.sin(a*19+time*.5+band*3+wave*2),foot=horizon*(.93-band*.24)+wave*h*.035,tall=h*(.17+.06*Math.sin(a*4+band));
  g.globalAlpha=power*(.62-.2*band)*(.3+curtain)*.8*smooth(.75+.5*Math.sin(a*1.7+band*1.9));
  g.drawImage(img,i,(foot-tall)*down,1,tall*down);
 }
 const edge=g.createLinearGradient(0,58,0,96);edge.addColorStop(0,'rgba(0,0,0,0)');edge.addColorStop(1,'rgba(0,0,0,1)');
 g.globalAlpha=1;g.globalCompositeOperation='destination-out';g.fillStyle=edge;g.fillRect(0,58,128,38);
 ctx.globalCompositeOperation='lighter';ctx.drawImage(sky,0,0,w,horizon);
 ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
}
// Aerial perspective: thin air between the far ground and the near ground.
export function haze(ctx,c,n,alpha){
 const {w,h,cY}=c,top=cY-h*.07,low=cY+h*.13,col=[mix(232,70,n),mix(186,102,n),mix(178,158,n)].map(Math.round).join(',');
 const g=ctx.createLinearGradient(0,top,0,low);g.addColorStop(0,'rgba('+col+',0)');g.addColorStop(.5,'rgba('+col+','+alpha+')');g.addColorStop(1,'rgba('+col+',0)');ctx.fillStyle=g;ctx.fillRect(0,top,w,low-top);
}
export function fireworks(ctx,c,clock){
 const {w,h,cX}=c,colors=['gold','red','green','blue'];
 for(let j=0;j<3;j++){
  const t=clock*.55+j/3,id=Math.floor(t)*7+j,u=t-Math.floor(t),x=cX+(noise(id)-.5)*w*.85,y=h*(.07+noise(id+3)*.17),R=Math.min(w,h)*(.17+.10*noise(id+5)),col=LIGHT[colors[id%4]],fade=(1-u)**1.4;
  glow(ctx,x,y,R*1.5,col,.5*Math.max(0,1-u*4));
  for(let i=0;i<54;i++){const a=i/54*TAU*3+id,k=(1-(1-u)**3)*(.38+.22*(i/18|0)+.08*noise(i+id));glow(ctx,x+Math.cos(a)*R*k,y+Math.sin(a)*R*k+R*.4*u*u,2.6+R*.05,i%5?col:LIGHT.white,fade);}
 }
}

// ---- Roadside ----
const bulbs=['red','gold','green','blue','warm'];
export function treeLights(ctx,x,y,H,id,clock,n){
 const W=H*.42,r=clamp(H*.035,1.1,9);
 for(let i=0;i<15;i++){const v=(i+.6)/15.5,span=W*v*.92,px=x+Math.sin(i*2.4)*span*.5,py=y-H*(.95-v*.80);
  glow(ctx,px,py,r*2.1,LIGHT[bulbs[(i+id)%5]],(.5+.45*n)*(.65+.35*Math.sin(clock*3+i*1.7)));}
 glow(ctx,x,y-H*.97,r*4.2,LIGHT.gold,.55+.4*n);
}
export function roadLamp(ctx,P,side,n,line,pools){
 const x=side*(WIDTH+.62),a=P(x,.1),b=P(x,2.5),arm=P(x-side*.55,2.55);if(!b.visible||b.scale<1.3)return;
 line(ctx,a,b,b.scale*.07,'#3b4350');line(ctx,b,arm,b.scale*.055,'#3b4350');
 ctx.fillStyle='#ffe2a6';ctx.beginPath();ctx.arc(arm.x,arm.y+arm.scale*.12,Math.max(.8,arm.scale*.11),0,TAU);ctx.fill();
 glow(ctx,arm.x,arm.y+arm.scale*.12,Math.min(170,arm.scale*1.5),LIGHT.warm,.35+.6*n);
 const near=P(side*2.7,.03,-2.4),far=P(side*2.7,.03,2.4),mid=P(side*2.7,.03);
 if(near.visible&&far.visible)pools.push([mid.x,mid.y,Math.min(520,mid.scale*3.6),LIGHT.warm,.10+.36*n,Math.min(260,Math.max(1.5,Math.abs(near.y-far.y)*.95))]);
}
export function garland(ctx,P,clock){
 for(let i=0;i<=16;i++){const u=i/16,q=P((u*2-1)*(WIDTH+.5),4.1-1.15*Math.sin(Math.PI*u));if(q.visible)glow(ctx,q.x,q.y,clamp(q.scale*.17,1,22),LIGHT[bulbs[i%5]],.75+.25*Math.sin(clock*4+i));}
}

// ---- Set pieces ----
// Things to dodge catch the sleigh's lamp: they keep most of their colour after dark.
function lit(c,n){const v=parseInt(c.slice(1),16);return 'rgb('+[v>>16,v>>8&255,v&255].map((a,i)=>Math.round(a*mix(1,[.86,.84,.90][i],n))).join(',')+')';}
function shape(ctx,pts,col,night=null){if(pts.some(p=>!p.visible))return;ctx.beginPath();pts.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();ctx.fillStyle=night===null?tint(col):lit(col,night);ctx.fill();}
// `at(s,x,y)` projects any course position.
// A wind-packed snowdrift blocks the road. Its near face follows rampLift(), the exact path the
// team takes, so what looks like a mound is what throws them; the lumps are only on the surface.
const DRIFT_BACK=3;
function driftHeight(j,d,x){
 const side=1-smooth((Math.abs(x)-(WIDTH-1))/1.4),lump=.13*Math.sin(x*1.25+j)+.08*Math.sin(x*2.7+d*.8+j*2);
 const body=d<=0?rampLift(j+Math.max(-RAMP.length,d)):RAMP.height*(1-smooth(d/DRIFT_BACK));
 return Math.max(0,body*(.55+.45*side)*(1+lump))+.02;
}
// Snow colours for the mound: u=0 is the blue hollow, u=1 the lit crown. It catches lamplight at night.
const snowTone=(u,n,a=1)=>'rgba('+[mix(136,255,u)*mix(1,.62,n),mix(166,250,u)*mix(1,.72,n),mix(206,248,u)*mix(1,.93,n)].map(Math.round).join(',')+','+a+')';
export function drift(ctx,at,j,n,sim){
 const rows=22,cols=22,half=WIDTH+.3,front=-RAMP.length-.6,step=(DRIFT_BACK-front)/rows;
 // The toe wanders, so it reads as settled snow and not as a built platform.
 const toe=x=>.75*Math.sin(x*1.1+j)+.4*Math.sin(x*2.7+j*3),grid=[];
 for(let r=0;r<=rows;r++){const d0=DRIFT_BACK-r*step,bend=smooth(-d0/RAMP.length);grid.push(Array.from({length:cols+1},(_,i)=>{const x=-half+2*half*i/cols,d=d0+toe(x)*bend,y=driftHeight(j,d,x);return{x,d,p:at(j+d,x,y)};}));}
 // Shade from the smooth surface itself, so neighbouring patches blend: steep faces toward us are blue.
 const light=v=>{const e=.25,rise=(driftHeight(j,v.d+e,v.x)-driftHeight(j,v.d-e,v.x))/(2*e),tilt=(driftHeight(j,v.d,v.x+e)-driftHeight(j,v.d,v.x-e))/(2*e);return smooth(.93-Math.max(0,rise)*2.35+tilt*1.1);};
 for(let r=0;r<rows;r++)for(let i=0;i<cols;i++){
  const q=[grid[r][i],grid[r][i+1],grid[r+1][i+1],grid[r+1][i]];if(q.some(v=>!v.p.visible))continue;
  const u=(light(q[0])+light(q[2]))/2;ctx.fillStyle=ctx.strokeStyle=snowTone(u,n);ctx.lineWidth=.9;ctx.lineJoin='round';
  ctx.beginPath();q.forEach((v,k)=>k?ctx.lineTo(v.p.x,v.p.y):ctx.moveTo(v.p.x,v.p.y));ctx.closePath();ctx.fill();ctx.stroke();
 }
 // Rounded heaps, half sunk into the mound and drawn from the crest forward, then crumbs at the toe.
 const heaps=Array.from({length:30},(_,i)=>{const crumb=i>=17;return{x:(noise(i*7+j)*2-1)*(WIDTH-.4),d:crumb?front-.9+noise(i*3+j)*1.6:-.1-noise(i*3+j)*RAMP.length*.95,r:crumb?.07+.15*noise(i*11+j):.42+.62*noise(i*11+j)};}).sort((a,b)=>b.d-a.d);
 for(const h of heaps){
  const y=driftHeight(j,h.d,h.x),p=at(j+h.d,h.x,y+h.r*.18);if(!p.visible)continue;const R=p.scale*h.r;if(R<.7)continue;
  // Flat, with a lit top and an edge that melts into the drift: a lump in the snow, not a ball on it.
  const crumb=h.r<.24,flat=crumb?.7:.46;ctx.save();ctx.translate(p.x,p.y);ctx.scale(1,flat);
  const low=ctx.createRadialGradient(0,R*.34,R*.2,0,R*.34,R*1.15);low.addColorStop(0,snowTone(.02,n,.75));low.addColorStop(1,snowTone(.02,n,0));ctx.fillStyle=low;ctx.beginPath();ctx.arc(0,R*.34,R*1.15,0,TAU);ctx.fill();
  const top=ctx.createRadialGradient(-R*.15,-R*.35,R*.05,0,-R*.08,R);top.addColorStop(0,snowTone(1,n));top.addColorStop(.6,snowTone(.9,n,.95));top.addColorStop(1,snowTone(.6,n,0));ctx.fillStyle=top;ctx.beginPath();ctx.arc(0,-R*.08,R,0,TAU);ctx.fill();ctx.restore();
 }
 // Powder settles the toe into the road and blows off the crest.
 for(let i=0;i<15;i++){const x=-WIDTH+2*WIDTH*(i+.5)/15,p=at(j+front+toe(x)-.1,x,.08);if(p.visible)puff(ctx,p.x,p.y,Math.min(150,p.scale*(.55+.35*noise(i+j))),.55-.2*n);}
 const t=sim.reduceMotion?0:sim.clock||0;
 for(let i=0;i<20;i++){const k=mod(noise(i*5)+t*(.5+.5*noise(i*9)),1),x=(noise(i*13)*2-1)*WIDTH*.92+k*1.3,p=at(j+k,x,RAMP.height+.1+k*.6);if(p.visible)puff(ctx,p.x,p.y,Math.min(130,p.scale*(.25+.55*k)),(1-k)*.6);}
}
export function ball(ctx,at,h,age,n){
 const x=ballX(h,Math.max(0,age)),r=BALL.radius;if(Math.abs(x)>13)return;
 const outside=Math.abs(x)-WIDTH-.4,hop=outside>-1.2&&outside<1.6?.9*Math.sin(Math.PI*clamp((outside+1.2)/2.8,0,1)):.1*Math.abs(Math.sin(age*7)),
  p=at(h.s,x,r+hop+(outside>0?.45:0)),g=at(h.s,x,.05);if(!p.visible||!g.visible)return;const R=p.scale*r;
 ctx.fillStyle='rgba(18,34,62,.34)';ctx.beginPath();ctx.ellipse(g.x,g.y,R*1.05,R*.24,0,0,TAU);ctx.fill();
 for(let i=0;i<7;i++){const k=mod(age*1.8+i/7,1),q=at(h.s,x+h.from*(.5+k*2.3),.2+k*.7);if(q.visible)puff(ctx,q.x,q.y,q.scale*(.35+.7*k),(1-k)*.75);}
 const l=ctx.createRadialGradient(p.x-R*.4,p.y-R*.45,R*.05,p.x,p.y,R*1.05);l.addColorStop(0,'#ffffff');l.addColorStop(.5,lit('#dbe8f4',n));l.addColorStop(1,lit('#7f9fc4',n));
 ctx.fillStyle=l;ctx.beginPath();ctx.arc(p.x,p.y,Math.max(.5,R),0,TAU);ctx.fill();
 // Lumps travel across the face so it visibly rolls.
 for(let i=0;i<9;i++){const a=noise(i*9)*TAU-h.from*age*BALL.rate/r,lat=(noise(i*5)-.5)*1.5;if(Math.cos(a)<.1)continue;
  ctx.fillStyle='rgba(76,108,150,'+(.30*Math.cos(a))+')';ctx.beginPath();ctx.ellipse(p.x+Math.sin(a)*R*.86,p.y+lat*R*.6,R*.17*Math.cos(a)+.2,R*.13,0,0,TAU);ctx.fill();}
 if(Math.abs(x)<WIDTH+3)glow(ctx,p.x,p.y,R*1.7,LIGHT.white,.10+.16*n);
}
export function log(ctx,at,h,n,line){
 const r=.46,open=h.x0<-1?h.x1:h.x0,sg=h.x0<-1?1:-1,Y=.42,S=(x,y,z=0)=>at(h.s+z,x,y),a=h.x0,b=h.x1;
 shape(ctx,[S(a,.03,-1),S(b,.03,-1),S(b,.03,.6),S(a,.03,.6)],'#7d97b1');
 const rows=[[-.05,-.32,'#4a3227'],[.14,-.45,'#744c35'],[.42,-.46,'#9a6a48'],[.68,-.36,'#b98458']];
 for(let i=0;i<rows.length;i++){const [y,z,col]=rows[i],next=rows[i+1]||[.90,-.05];shape(ctx,[S(a,y,z),S(b,y,z),S(b,next[0],next[1]),S(a,next[0],next[1])],col,n);}
 for(let i=0;i<10;i++){const u=mix(a,b,i/10),v=mix(a,b,(i+1)/10),d=q=>.60+.14*noise(q*7+h.index);shape(ctx,[S(u,d(i),-.42),S(v,d(i+1),-.42),S(v,1.12,.02),S(u,1.12,.02)],'#f4f9fc',n);}
 for(let i=0;i<5;i++){const x=mix(a,b,(i+.6)/5.4),t=S(x,1.25+noise(i*3+h.index)*.9,-.15);line(ctx,S(x,.7,-.2),t,t.scale*.09,lit('#7a5238',n));if(t.visible)puff(ctx,t.x,t.y,t.scale*.3,.8);}
 const e=S(open,Y,-.05);if(e.visible){ctx.fillStyle=lit('#dfae78',n);ctx.beginPath();ctx.ellipse(e.x,e.y,Math.max(.4,e.scale*r*.42),Math.max(.4,e.scale*r),0,0,TAU);ctx.fill();ctx.strokeStyle=lit('#94663f',n);ctx.lineWidth=Math.max(.4,e.scale*.05);ctx.beginPath();ctx.ellipse(e.x,e.y,Math.max(.2,e.scale*r*.2),Math.max(.2,e.scale*r*.5),0,0,TAU);ctx.stroke();}
 // A hazard lamp marks the blocked end; arrows on the snow point to the gap.
 const lamp=S(open-sg*.5,1.25);if(lamp.visible){ctx.fillStyle='#ff6a4a';ctx.beginPath();ctx.arc(lamp.x,lamp.y,Math.max(1,lamp.scale*.13),0,TAU);ctx.fill();glow(ctx,lamp.x,lamp.y,clamp(lamp.scale*1.5,4,190),LIGHT.red,.6+.35*n);}
 for(let i=0;i<3;i++){const s=h.s-9-i*5,c=sg*(2.4-i*.7);shape(ctx,[at(s,c-sg*.6,.06),at(s+1.3,c-sg*.6,.06),at(s+.65,c+sg*.7,.06)],'#ffb63f',0);}
}
export function hazards(ctx,at,sim,k,cell,n,line){
 for(const j of JUMPS)if(Math.floor((j-RAMP.length)/cell)===k)drift(ctx,at,j,n,sim);
 for(const h of HAZARDS){if(Math.floor(h.s/cell)!==k)continue;const q=sim.hazards?.[h.index];
  if(q?.broken){for(let i=0;i<9;i++){const p=at(h.s+(noise(i)-.5)*2.5,(noise(i*3+h.index)-.5)*6,.12);if(p.visible)puff(ctx,p.x,p.y,p.scale*.5,.9);}continue;}
  if(h.type==='log')log(ctx,at,h,n,line);else if(q?.age>=0)ball(ctx,at,h,q.age,n);}
}

// ---- Weather and foreground ----
export function snowfall(ctx,c,sim,s,speed){
 const still=sim.reduceMotion,N=still?45:130,t=still?0:(sim.clock||0),deep=24;ctx.lineCap='round';
 for(let pass=0;pass<2;pass++){
  ctx.beginPath();let any=false;
  for(let i=pass;i<N;i+=2){
   const z=1.2+mod(noise(i*3)*deep-(still?0:s*.9),deep),x=mod(noise(i*7)*22+t*.5+Math.sin(t+i)*.3,22)-11,y=mod(noise(i*13)*11-t*(1.1+noise(i)),11)-4.5;
   const a=c.screen(x,y,z);if(a.x<-20||a.x>c.w+20||a.y<-20||a.y>c.h+20)continue;
   const b=still?{x:a.x+.1,y:a.y+.1}:c.screen(x,y+.03,z+.05+speed*.017);ctx.moveTo(a.x,a.y);ctx.lineTo(b.x+.1,b.y+.1);any=true;
  }
  if(any){ctx.strokeStyle='rgba(240,247,255,'+(pass?.62:.38)+')';ctx.lineWidth=pass?2.1:1.3;ctx.stroke();}
 }
 ctx.lineCap='butt';
}
export function boostTrail(ctx,at,sim,s,power){
 if(power<=0)return;const t=sim.clock||0;
 for(const g of [-1,1]){const p=at(s-5.2,(sim.sledX||0)+g*.5,.15+liftAt(sim,s-5.2));if(p.visible)glow(ctx,p.x,p.y,Math.min(130,p.scale*1.1),LIGHT.gold,.75*power);}
 for(let i=0;i<34;i++){const k=mod(noise(i*3)+t*(1.4+noise(i*7)),1),p=at(s-4.8-k*4.6,(sim.sledX||0)+(noise(i*11)-.5)*(1.2+k*2.4),.2+noise(i*5)*1.1*(.4+k)+liftAt(sim,s-4.8-k*4.6));if(p.visible)glow(ctx,p.x,p.y,clamp(p.scale*.11,1,14),i%4?LIGHT.gold:LIGHT.white,power*(1-k));}
}
