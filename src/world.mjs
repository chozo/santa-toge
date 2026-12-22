// Mt. Noel: CPU perspective expedition renderer. No WebGL, network asset, or GPU extension required.
import {WIDTH,LENGTH,trackPose,TURNS,liftAt} from './course.mjs';
import {drawTeam,recoveryRiderPose} from './team.mjs';
import {noise,LIGHT,nightAt,setNight,tint,glow,puff,nightSky,haze,fireworks,treeLights,roadLamp,garland,hazards,snowfall,boostTrail} from './scenery.mjs';
const PI=Math.PI,TAU=PI*2,S=4;
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=(x)=>{const u=clamp(x,0,1);return u*u*(3-2*u);};
const mixYaw=(a,b,t)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*t;
const scenePhase=(sim)=>sim.phase==='paused'?sim.prevPhase:sim.phase;
const inOutro=(sim)=>!!sim.outro&&['finish','result'].includes(scenePhase(sim));
function visualState(race){return inOutro(race)?{...race,...race.outro}:race;}
function rgb(a,b,f=0){return 'rgb('+[0,1,2].map(i=>Math.round(mix(a[i],b[i],f))).join(',')+')';}
const atmosphere=[125,158,181];
const roadDark=[121,148,171],roadLight=[167,188,202],roadCentre=[148,170,188],edgeSnow=[223,230,231],bankSnow=[200,215,222],shelter=[135,161,183],woods=[74,106,131];
const W=WIDTH;
function point(p,x,y=0,front=0){let co=Math.cos(p.yaw),si=Math.sin(p.yaw);return[p.x+x*co+front*si,p.y+y,p.z-x*si+front*co];}
function at(s,x,y=0){return point(trackPose(s),x,y);}
const hashHeight=(s,side)=>Math.max(0,Math.sin(s*.020+side*1.8)*.64+Math.sin(s*.008-.7)*.42+.33);
function elevation(s,v){
 const base=mountainEdge(s,v), blend=smooth((s-(LENGTH-52))/52);
 if(!blend||Math.abs(v)<=W)return base;
 const edge=Math.abs(v)-W, sidewalk=edge<.58?.14:edge<3?.20:.12;
 return mix(base,sidewalk,blend);
}
function mountainEdge(s,v){
 let l=Math.abs(v)-W,sg=Math.sign(v),hill=hashHeight(s,sg);
 if(l<=0)return 0.05*(1-Math.pow(Math.abs(v)/W,1.6));
 if(l<1.1)return .15+.31*l+.07*Math.sin(s*.64+sg);
 if(l<2.6)return .44+(l-1.1)*.12+.10*Math.sin(s*.28+sg);
 return .65+.18*Math.sin(s*.14+sg)+Math.min(17,l-2.6)*(hill*.45-.19)+.03*l*Math.sin(s*.11+sg)+Math.min(1,(l-2.6)/6)*(.55*Math.sin(s*.10+v*.42)+.32*Math.sin(s*.23-v*.71));
}
// A result can remain open indefinitely. Cache only a bounded recent stretch of
// track-space geometry/colors, never every metre seen during the runout.
const rings=new Map(),RING_LIMIT=640,COLOR_LIMIT=8960;
function remember(cache,key,value,limit){if(cache.size>=limit)cache.delete(cache.keys().next().value);cache.set(key,value);return value;}
const X=[-42,-29,-21,-15.5,-11.3,-9.2,-7.4,-5.85,-W,-W+.32,-2.8,-1.95,-.97,0,.97,1.95,2.8,W-.32,W,5.85,7.4,9.2,11.3,15.5,21,29,42];
const RL=X.indexOf(-W),RR=X.indexOf(W);
function ring(k){if(rings.has(k))return rings.get(k);let s=k*S,p=trackPose(s),pts=X.map((v,i)=>{let ext=Math.max(0,Math.abs(v)-W),wig=ext>0?Math.sin(k*.41+i)*Math.min(.38,ext*.12):0;return point(p,v+wig,elevation(s,v)+.012)});return remember(rings,k,{k,s,p,pts},RING_LIMIT);}
function loadAsset(n){if(typeof Image==='undefined')return null;let i=new Image();i.src=new URL(n,import.meta.url).href;return i;}
export function makeCamera(sim,w,h,reduced=false){
 return chaseCamera(visualState(sim),w,h,reduced);
}
function chaseCamera(sim,w,h,reduced){
 const atS=sim.s||0,p=trackPose(atS-11.4),front=trackPose(atS+2),grade=(trackPose(atS+7).y-p.y)/18.4,
   v=sim.speed||0,clk=sim.clock||sim.elapsed||0,impact=scenePhase(sim)==='impact',fx=impact&&!reduced?Math.sin(Math.min(1,(sim.impactAge||0)/.43)*PI):0,
   lat=clamp((sim.x||0)*.29+(sim.sledX||0)*.62,-W*.96,W*.96);
 // Do not lock to the swinging sled: the stable pursuit camera exposes the difference in paths.
 const hop=liftAt(sim,atS-4.4),rush=smooth((sim.boostT||0)/.45);
 let pos=point(p,lat+(reduced?0:.035*Math.sin(clk*31)*v/32)+(sim.side||0)*fx*.12,2.97+(reduced?0:.033*Math.sin(clk*(9+v*.12))*v/32)+fx*.055+hop*.42);
 const near=trackPose(atS-4.4),sled=point(near,sim.sledX||0,.5);
 const toward=Math.atan2(sled[0]-pos[0],sled[2]-pos[2]), follow=clamp(Math.atan2(Math.sin(toward-p.yaw),Math.cos(toward-p.yaw)),-.58,.58);
 let yaw=p.yaw+(front.yaw-p.yaw)*.22+follow*.43,pitch=Math.atan(grade)-.015;
 const focused=clamp(v/32,0,1);
 let f=Math.min(w*(1.23-.075*focused),h*(.92-.077*focused)),cX=w*.5,cY=h*(w/h<.83?.37:.355),roll=reduced?0:clamp((sim.sledV||0)*.0034,-.022,.022);
 f*=1-(reduced?.04:.13)*rush;
 if(sim.titleReplay){
  const wide=w/h>=1.15;
  cX=w*(wide?.69:.5);cY=h*(wide?.37:.24);
  f=Math.min(w*(wide?1.06:1.20),h*(wide?.99:.77));
 }
 const rc=sim.recovery,rider=scenePhase(sim)==='recovery'&&rc&&recoveryRiderPose(sim);
 if(rider){
  // Widen around both subjects. Use the same rider anchor as the 3D rig so the camera
  // follows the fall and the walk back, even in portrait on a hairpin.
  const stage=rc.subphase,u=clamp(Number(rc.progress)||0,0,1),
    blend=stage==='fall'?smooth(u/.39):stage==='mount'?1-smooth((u-.34)/.66):1,
    side=Math.sign(rc.side)||1,back=Math.max(13.1,atS-rider.s+6.6),anchor=trackPose(atS-back),
    cameraLat=clamp((sim.sledX||0)*.38+rider.x*.34-side*1.28,-W*1.05,W*1.05),
    goal=point(anchor,cameraLat,2.72),
    bearing=(q)=>Math.atan2(q[0]-goal[0],q[2]-goal[2]),
    off=(a)=>Math.atan2(Math.sin(a-anchor.yaw),Math.cos(a-anchor.yaw));
  const extent=[
   off(bearing(at(rider.s-.57,rider.x-.76))),off(bearing(at(rider.s-.57,rider.x+.76))),
   off(bearing(at(atS-5.6,(sim.sledX||0)-1.0))),off(bearing(at(atS-5.6,(sim.sledX||0)+1.0))),
   off(bearing(at(atS-.8,(sim.x||0)-1.17))),off(bearing(at(atS-.8,(sim.x||0)+1.17)))
  ],lo=Math.min(...extent),hi=Math.max(...extent),
    yawGoal=anchor.yaw+(lo+hi)*.5,
    localGrade=(near.y-anchor.y)/Math.max(1,back-4.4),recoveryF=Math.min(w*1.05,h*.88,w*.455/Math.max(.18,Math.tan((hi-lo)*.5)));
  pos=pos.map((n,i)=>mix(n,goal[i],blend));
  yaw=mixYaw(yaw,yawGoal,blend);pitch=mix(pitch,Math.atan(localGrade)-.047,blend);
  f=mix(f,recoveryF,blend);cY=mix(cY,h*(w/h<.83?.48:.466),blend);roll*=1-blend;
 }
 if(inOutro(sim)){
  // Continue the same pursuit shot through the gate. Make room for the race card
  // ahead of its appearance, not by cutting to an unrelated backdrop.
  const blend=scenePhase(sim)==='result'?1:smooth(((sim.endAge||0)-.07)/.69);
  const sideCard=w>h&&w>=520;
  if(sideCard){
   const free=w-clamp(w*.37,248,360)-(h<=520?53:28);
   cX=mix(cX,free*.52,blend);f=mix(f,Math.min(f,free*.96),blend);
  }else{
   const safeFloor=Math.max(126,h-(h>=680?173:161)),lift=Math.min(h*.34,safeFloor*.48);
   cY=mix(cY,lift,blend);f=mix(f,Math.min(f,(safeFloor-lift-8)/.62),blend);
  }
  roll*=1-.75*blend;
 }
 const c=Math.cos(yaw),ss=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch),cr=Math.cos(roll),sr=Math.sin(roll);
 function cam(x,y,z){let dx=x-pos[0],dy=y-pos[1],dz=z-pos[2],forward=dx*ss+dz*c;return [dx*c-dz*ss,dy*cp-forward*sp,dy*sp+forward*cp];}
 function screen(x,y,z){let scale=f/Math.max(z,.18);return{x:cX+(x*cr+y*sr)*scale,y:cY+(x*sr-y*cr)*scale,z,scale,visible:z>.38};}
 function project(x,y,z){let p=cam(x,y,z);return screen(...p);}
 return{project,cam,screen,pos,yaw,pitch,roll,f,cX,cY,sp,cp,w,h};
}
function paintPoly(ctx,points,col,emits=false){
 let any=false,ok=true;for(let i=0;i<points.length;i++){any=any||points[i].visible;ok=ok&&points[i].visible;}if(!any)return;
 ctx.beginPath();let first=true;
 for(let i=0,l=points.length;i<l;i++){
  let p=points[i],a=points[(i+l-1)%l];
  // Clip world polygons against the near plane in homogeneous projected space.
  if(!ok&&a.visible!==p.visible){
   const da=Math.max(.18,a.z),db=Math.max(.18,p.z),t=clamp((.40-a.z)/(p.z-a.z),0,1);let center=ctx._cc;
   const ax=(a.x-center[0])*da,ay=(a.y-center[1])*da,bx=(p.x-center[0])*db,by=(p.y-center[1])*db;
   let x=center[0]+mix(ax,bx,t)/.40,y=center[1]+mix(ay,by,t)/.40;if(first)ctx.moveTo(x,y);else ctx.lineTo(x,y);first=false;
  }
  if(p.visible){if(first)ctx.moveTo(p.x,p.y);else ctx.lineTo(p.x,p.y);first=false;}
 }
 if(!first){ctx.closePath();if(!emits)col=tint(col);ctx.fillStyle=col;ctx.fill();if(ok){ctx.lineWidth=.50;ctx.strokeStyle=col;ctx.stroke();}}
}
function line(ctx,a,b,width,c){if(!a.visible||!b.visible||width<.12)return;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.strokeStyle=tint(c);ctx.lineWidth=Math.min(140,width);ctx.stroke();}
function viewPoint(proj,wp){return proj(wp[0],wp[1],wp[2]);}
function background(ctx,img,c){
 const {w,h,cY,cX}=c,sky=ctx.createLinearGradient(0,0,0,h);
 sky.addColorStop(0,'#294662');sky.addColorStop(.31,'#f6c59d');sky.addColorStop(.50,'#91a9bd');sky.addColorStop(1,'#758ba0');ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
 if(img?.complete&&img.naturalWidth){const sw=Math.round(img.naturalWidth*.823),ih=Math.max(w*.41,h*.84),iw=ih*sw/img.naturalHeight;
  // Infinite far-field skybox, mirrored seam; angle and not translation sets the parallax.
  const off=(.22*iw-c.yaw*iw/2.20),left=cX+off-iw*.50,top=cY-ih*.49;
  const lo=Math.floor((0-left)/iw),hi=Math.ceil((w-left)/iw);
  const skyTop=top+1;if(skyTop>0){ctx.fillStyle='#1b304f';ctx.fillRect(0,0,w,skyTop);}
  for(let i=lo;i<hi;i++){ctx.save();const odd=Math.abs(i)%2;ctx.translate(left+(i+odd)*iw,top);if(odd)ctx.scale(-1,1);ctx.drawImage(img,1,0,sw-2,img.naturalHeight,-1,0,iw+2,ih);ctx.restore();}
  // The source plate has a moon near its outer right edge. That area is excluded above, and this unique celestial marker does not repeat on mirrored ridge segments.
  const moonAngle=Math.atan2(Math.sin(.72-c.yaw),Math.cos(.72-c.yaw));if(Math.abs(moonAngle)<1.08){let mx=cX+Math.tan(moonAngle)*c.f,my=Math.max(ih*.061,cY-ih*.345),rr=clamp(ih*.012,3,12);
   ctx.save();ctx.beginPath();ctx.arc(mx,my,rr,0,TAU);ctx.clip();ctx.drawImage(img,img.naturalWidth*.8705,img.naturalHeight*.0905,img.naturalWidth*.026,img.naturalHeight*.045,mx-rr,my-rr,rr*2,rr*2);ctx.restore();}
  let base=top+ih-1;if(base<h){ctx.fillStyle='#334954';ctx.fillRect(0,base,w,h-base);}
 }else{for(let i=0;i<3;i++){let y=cY+(i-1)*.08*h;ctx.beginPath();ctx.moveTo(0,h);for(let x=0;x<=w+12;x+=12){let a=(x-cX)/w*3+c.yaw+i*5;ctx.lineTo(x,y-h*(.065*Math.sin(a*7)+.037*Math.cos(a*14)+.013*Math.sin(a*36)));}ctx.lineTo(w,h);ctx.fillStyle=['#8798a9','#718ca1','#547181'][i];ctx.fill();}}
}
const stripColors=(k,j,rf)=>{
 let mid=(X[j]+X[j+1])*.5,ab=Math.abs(mid),i=j<X.length/2-1?0:1;
 let b=ab>20?woods:ab>9?shelter:ab>W?bankSnow:ab>W-.3?edgeSnow:ab>2.85?roadLight:ab>2.55?roadLight:ab>1.96?roadDark:ab>1?roadCentre:roadLight;
 let h=clamp((Math.sin(k*.21+i*.9)*.024+noise(Math.floor(k/2)*17+j*.125)*.026)+rf*.45,0,.72);
 if(ab>W&&k*S<LENGTH-20){
  // Low sun from the sunset side: warm crests, blue hollows. This is what gives the snow its shape.
  const s=k*S,across=(elevation(s,X[j+1])-elevation(s,X[j]))/(X[j+1]-X[j]),along=(elevation(s+S,mid)-elevation(s,mid))/S,y=trackPose(s).yaw,
   co=Math.cos(y),si=Math.sin(y),nx=-across*co-along*si,nz=across*si-along*co,lit=(nx*-.42+.45+nz*.76)/Math.hypot(nx,1,nz),u=smooth((lit-.12)/.62);
  const snow=[mix(92,255,u),mix(126,226,u),mix(176,205,u)],far=smooth((ab-14)/26)*.45;
  return rgb(snow.map((v,q)=>mix(v,b[q],.22)),woods,clamp(far+h*.6,0,.6));
 }
 return rgb(b,atmosphere,h);
};
const colCache=new Map();
function staticCol(k,j){let id=Math.round(k*4)*32+j;return colCache.get(id)||remember(colCache,id,stripColors(k,j,0),COLOR_LIMIT);}
function rail(ctx,a,b,sg,project){
 const P=(r,x,y)=>viewPoint(project,point(r.p,sg*x,y));
 const outside=W+.46;let t=[P(a,outside,.68),P(b,outside,.68),P(b,outside,.88),P(a,outside,.88)];
 paintPoly(ctx,t,'#8499a6');line(ctx,t[2],t[3],t[3].scale*.045,'#e7e9e4');
 const p=P(a,outside,.18),q=P(a,outside,.75);line(ctx,p,q,p.scale*.071,'#526a79');
}
function tree(ctx,atlas,proj,pose,lat,ht,id,depth,lit){
 const h=elevation(pose.s,lat),p=viewPoint(proj,point(pose.p,lat,h-.11));if(!p.visible)return;
 const H=ht*p.scale,Wd=H*.57;if(H<2||p.x+Wd<0||p.x-Wd>ctx.canvas._cssW||p.y-H>ctx.canvas._cssH||p.y<0)return;
 if(atlas?.complete&&atlas.naturalWidth){let w=atlas.naturalWidth/6;ctx.drawImage(atlas,(Math.abs(id)%6)*w,0,w,atlas.naturalHeight,p.x-Wd*.5,p.y-H,Wd,H);if(lit)treeLights(ctx,p.x,p.y,H,Math.abs(id),lit.clock,lit.n);}
 else {ctx.fillStyle='#355a60';ctx.beginPath();ctx.moveTo(p.x,p.y-H);ctx.lineTo(p.x+Wd*.4,p.y-H*.14);ctx.lineTo(p.x-Wd*.4,p.y-H*.14);ctx.fill();}
}
function sign(ctx,proj,r,sg,turn,importance=1){
 const x=sg*(W+.95),h=elevation(r.s,x),bottom=viewPoint(proj,point(r.p,x,h)),up=viewPoint(proj,point(r.p,x,h+1.55));
 if(!up.visible||up.scale<2||up.x<-100||up.x>ctx.canvas._cssW+100)return;
 line(ctx,bottom,up,Math.max(.6,up.scale*.077),'#536677');
 const f=up.scale*.89,u=up.x,v=up.y,dir=turn>0?1:-1;
 glow(ctx,u,v,f*2.1,LIGHT.warm,.16+.3*ctx._night);ctx.fillStyle='#8f460b';ctx.fillRect(u-f*.64,v-f*.46,1.28*f,.92*f);
 ctx.fillStyle='#f9b445';ctx.fillRect(u-f*.59,v-f*.405,1.18*f,.81*f);
 ctx.fillStyle='#2e3941';ctx.beginPath();ctx.moveTo(u-dir*.35*f,v-.34*f);ctx.lineTo(u-dir*.03*f,v-.34*f);ctx.lineTo(u+dir*.36*f,v);ctx.lineTo(u-dir*.03*f,v+.34*f);ctx.lineTo(u-dir*.35*f,v+.34*f);ctx.lineTo(u+dir*.02*f,v);ctx.fill();
}
function pole(ctx,project,r,sg){
 const pos=W+.50,p=(y)=>viewPoint(project,point(r.p,sg*pos,y));let a=p(.20),b=p(1.55);
 if(!b.visible||b.scale<1.1)return;line(ctx,a,b,Math.max(.55,b.scale*.058),'#e3ebe8');
 line(ctx,p(1.17),b,Math.max(.65,b.scale*.076),'#db423e');line(ctx,p(.69),p(.91),Math.max(.65,b.scale*.069),'#db423e');
}
function gate(ctx,project,s,label,town=false){
 let p=trackPose(s),P=(x,y,f=0)=>viewPoint(project,point(p,x,y,f));
 let a=P(-W-.20,.17),b=P(W+.2,.17),T=4.7,at=P(-W-.2,T),bt=P(W+.2,T);if(!(at.visible&&bt.visible))return;
 for(let sg of [-1,1]){let x=sg*(W+.2);line(ctx,P(x,0),P(x,T+.15),P(x,2).scale*.15,'#c9d6db');line(ctx,P(x+.24,0),P(x+.24,T+.1),P(x,2).scale*.09,'#536278');for(let i=0;i<4;i++)line(ctx,P(x,i+0.1),P(x+.24,i+.8),P(x,2).scale*.065,'#ab5650');}
 paintPoly(ctx,[P(-W-.33,T+.36),P(W+.33,T+.36),P(W+.33,T-.40),P(-W-.33,T-.40)],town?'#244c58':'#922f42');
 const c=P(0,T);if(c.scale>4){ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle='#fff7e2';ctx.font='bold '+Math.max(4,c.scale*.52)+'px system-ui,sans-serif';ctx.fillText(label,c.x,c.y);}
}
// Real track-space buildings, not a screen-space backdrop: the lit houses pass
// on either side as Santa rides through the finish into the valley.
function chalet(ctx,pr,r,side,row,back=false){
 const seed=row*43+side*73+(back?107:0),d=noise(seed),b=noise(seed+11),j=noise(seed+19);
 const center=side*(back?21+b*9:10+b*2.5),sx=2.24+d*1.35,sz=2.66+j*.72,
 base=.13,wall=2.6+j*1.25,peak=wall+1.38+b*.36;
 const P=(x,y,z)=>viewPoint(pr,point(r.p,center+x,y,z));
 const tones=[['#bfa183','#947253','#694735'],['#a0adb8','#7e929f','#4c5d6b'],['#b78370','#976257','#5d4245'],['#b6ad95','#917e67','#5c514d']];
 const [front,sidewall,trim]=tones[Math.floor(d*tones.length)],fog=clamp((P(0,wall,0).z-62)/175,0,.65), faces=[];
 const F=(col,...corners)=>{const q=corners.map(v=>P(...v));faces.push({q,col,depth:q.reduce((sum,v)=>sum+v.z,0)/q.length});};
 // Faces and windows are added together; draw windows on their supporting walls
 // rather than testing screen-space placement.
 const farSide=center<0?-1:1,near=-farSide;
 const faceSide=x=>{F(sidewall,[x,base,-sz],[x,base,sz],[x,wall,sz],[x,wall,-sz]);};
 faceSide(farSide*sx);
 F(front,[-sx,base,-sz],[sx,base,-sz],[sx,wall,-sz],[0,peak,-sz],[-sx,wall,-sz]);
 F(trim,[-sx,base,sz],[sx,base,sz],[sx,wall,sz],[0,peak,sz],[-sx,wall,sz]);
 faceSide(near*sx);
 for(const g of [-1,1])F(g===near?'#f3f4e9':'#b0c6d2',
  [0,peak+.09,-sz-.39],[0,peak+.09,sz+.39],[g*(sx+.27),wall+.01,sz+.39],[g*(sx+.27),wall+.01,-sz-.39]);
 // Sort just the structural faces. Painted apertures use the wall normal so
 // the visible gable/road side gets glass, not the face on the far side.
 faces.sort((a,b)=>b.depth-a.depth);
 ctx.save();for(const {q,col} of faces){ctx.globalAlpha=1;paintPoly(ctx,q,col);if(fog){ctx.globalAlpha=fog;paintPoly(ctx,q,'#90a7b9');}}ctx.globalAlpha=1-fog*.63;
 const south=P(0,1,-sz), north=P(0,1,sz);
 const window=(p,x,y)=>{paintPoly(ctx,[p(x-.40,y-.50),p(x+.40,y-.50),p(x+.40,y+.50),p(x-.40,y+.50)],'#554844');
  const pane=[p(x-.31,y-.40),p(x+.31,y-.40),p(x+.31,y+.40),p(x-.31,y+.40)],mid=p(x,y);
  paintPoly(ctx,pane,'#ffd895',true);if(mid.visible)glow(ctx,mid.x,mid.y,Math.min(150,mid.scale*1.5),LIGHT.warm,.5);
  const a=p(x,y-.42),b=p(x,y+.42),c=p(x-.33,y),d=p(x+.33,y);line(ctx,a,b,Math.max(.4,a.scale*.044),'#9c6346');line(ctx,c,d,Math.max(.4,c.scale*.041),'#9c6346');};
 if(south.z<north.z+.01&&south.visible){const face=(x,y)=>P(x,y,-sz-.025);
  for(const x of [-sx*.55,sx*.55])window(face,x,wall*.67);
  paintPoly(ctx,[face(-.41,base),face(.41,base),face(.41,1.51),face(-.41,1.51)],trim);
  if(d>.44){const a=face(0,wall+.63);if(a.visible&&a.scale>3){ctx.fillStyle='#ffce75';ctx.beginPath();ctx.arc(a.x,a.y,Math.max(.7,a.scale*.22),0,TAU);ctx.fill();}}
 }
 const inner=P(near*sx,1,0),outer=P(farSide*sx,1,0);
 if(inner.z<outer.z+.01&&inner.visible){const face=(z,y)=>P(near*(sx+.025),y,z);for(const z of [-sz*.56,sz*.56])window(face,z,wall*.68);}
 ctx.restore();
}
function lantern(ctx,pr,r,side){
 const P=(x,y)=>viewPoint(pr,point(r.p,side*x,y));
 const a=P(W+1.03,.14),b=P(W+1.03,3.6),c=P(W+.47,3.6);
 if(!c.visible||c.scale<1.15)return;
 line(ctx,a,b,b.scale*.085,'#354552');line(ctx,b,c,b.scale*.071,'#354552');
 const q=Math.max(1,c.scale*.13);
 glow(ctx,c.x,c.y+q*.6,Math.min(210,c.scale*1.7),LIGHT.warm,.85);ctx.fillStyle='#ffd488';ctx.beginPath();ctx.arc(c.x,c.y+q*.6,q,0,TAU);ctx.fill();
 ctx.fillStyle='#536372';ctx.fillRect(c.x-q*1.3,c.y-q*.40,q*2.6,q*.82);
}
function finishLine(ctx,project){
 const cellCount=18,width=(W-.12)*2/cellCount,poses=[trackPose(LENGTH-.51),trackPose(LENGTH-.255),trackPose(LENGTH)];
 for(let i=0;i<cellCount;i++)for(let j=0;j<2;j++){
  const left=-W+.12+i*width,right=left+width,P=(p,x)=>viewPoint(project,point(p,x,.06));
  paintPoly(ctx,[P(poses[j],left),P(poses[j+1],left),P(poses[j+1],right),P(poses[j],right)],(i+j)%2?'#324552':'#e5edef');
 }
}
function speedFX(ctx,c,sim,reduced){
 const v=sim.speed||0,out=inOutro(sim);if(reduced||(sim.phase!=='race'&&!out)||v<13)return;
 const intens=clamp((v-9)/23,0,1)*(out?.55:1)*(sim.boostT>0?1.7:1),phase=sim.s*.10;
 ctx.save();const w=c.w,h=c.h,cx=c.cX,cy=c.cY;ctx.lineCap='round';
 for(let j=0;j<(sim.boostT>0?52:26);j++){let rnd=noise(j*31+7),k=(rnd+phase*.034*(.6+noise(j*15)))%1,sg=j%2?-1:1;
  let dx=sg*(.22+.8*noise(j*5+21)),dy=-.42+noise(j*9+3)*1.22,
  r=.04+k*k*.78,x=cx+dx*w*r,y=cy+dy*h*r,l=.008+.026*k*intens;
  ctx.strokeStyle='rgba(235,246,251,'+Math.min(.8,k*.5*intens)+')';ctx.lineWidth=.55+1.3*k;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+dx*w*l,y+dy*h*l);ctx.stroke();}
 ctx.restore();
}
function spray(ctx,project,sim,front){
 const v=sim.speed||0,dx=sim.sledV||0,br=sim.brake||0,active=sim.phase==='impact',power=clamp((Math.abs(dx)*.16+.21+br*.65+Math.abs(sim.slide||0)*.17)*Math.min(1,v/16)+(active?1.4:0),0,1.6);
 if(power<=.02||sim.air>0)return;const t=sim.clock||0,age=sim.impactAge||0;
 const n=front?19:30,p0=trackPose((sim.s||0)-4.4),side=sim.side||1;
 for(let i=0;i<n;i++){
  let k=active?Math.min(1,age*1.02+noise(i*11)*.18):(t*(.65+noise(i*3)*1.3)+noise(i*11))%1,sg=i%2?-1:1;
  let lat=(sim.sledX||0)+sg*(.56+k*(.38+noise(i*37)*1.2)*power)-dx*.20*k,fr=-.72-k*(.55+noise(i*9)*2.35),rise=.10+Math.sin(k*PI)*(.20+noise(i*13)*.57)*power;
  if(active){lat=(sim.sledX||0)+side*(k*1.3)+(noise(i*3)-.5)*k*4;rise=.28+Math.sin(k*PI)*2.75*(.6+noise(i*17));fr=-.1+(noise(i*5)-.5)*k*3;}
  let a=viewPoint(project,point(p0,lat,rise,fr));if(!a.visible)continue;
  let rr=a.scale*(.022+k*.061)*power,alpha=(1-k)*power*(front?.60:.38);
  if(puff(ctx,a.x,a.y,rr*5.2,alpha*.95))continue;
  ctx.fillStyle='rgba(229,244,249,'+Math.min(.85,alpha)+')';ctx.beginPath();ctx.arc(a.x,a.y,Math.max(.35,rr),0,TAU);ctx.fill();
 }
}
function railContact(ctx,project,sim,front){
 if(scenePhase(sim)!=='race'||!Number.isFinite(sim.scrapeAge)||sim.scrapeAge<0||sim.scrapeAge>.57)return;
 const age=sim.scrapeAge,side=Math.sign(sim.side)||1,where=Number.isFinite(sim.hitPointS)?sim.hitPointS:sim.s-(sim.impactPart==='deer'?0:4.4),
   edge=clamp(Math.abs(sim.hitPointX||W+.44),W-.14,W+.51),anchor=trackPose(where),quick=1-clamp(age/.57,0,1),
   motion=!sim.reduceMotion;
 // Rail-height warm sparks and low cold powder share the same fixed collision point; neither rides with the sled.
 if(front&&age<.13){const p=viewPoint(project,point(anchor,side*edge,.72));if(p.visible){
  const r=clamp(.10*p.scale,1.5,11),light=ctx.createRadialGradient(p.x,p.y,.1,p.x,p.y,r*2.5);
  light.addColorStop(0,'rgba(255,246,190,'+(.96*(1-age/.13))+')');light.addColorStop(.35,'rgba(255,175,62,'+(.62*(1-age/.13))+')');light.addColorStop(1,'rgba(255,162,38,0)');
  ctx.fillStyle=light;ctx.fillRect(p.x-r*2.5,p.y-r*2.5,r*5,r*5);
 }}
 if(front&&motion)for(let i=0;i<13;i++){
  const k=i+157,delay=noise(k*4)*.074,t=age-delay,life=.18+noise(k*8)*.23;if(t<0||t>=life)continue;
  const jump=.78+noise(k*22)*2.7,drift=.35+noise(k*42)*2.5,flow=1.8+noise(k*5)*6.7;
  const spark=(t)=>viewPoint(project,point(anchor,side*(edge-drift*t+noise(k*11)*.12),Math.max(.13,.68+.16*noise(k*23)+jump*t-7*t*t),-.08-flow*t));
  const a=spark(t),b=spark(Math.max(0,t-.038));line(ctx,a,b,clamp(a.scale*.014,.9,3),'rgba('+(i%3===0?'255,245,188':'255,193,76')+','+(.93*(1-t/life))+')');
 }
 if(!front)for(let i=0;i<(motion?22:7);i++){
  const j=i+43,t=age-noise(j*13)*.09;if(t<0)continue;
  const x=side*(edge-(.27+noise(j*19)*1.87)*t),yp=.12+Math.sin(Math.min(1,t/.58)*PI)*(.18+.82*noise(j*15)),
    z=-.08-t*(3.4+noise(j*8)*4.8),p=viewPoint(project,point(anchor,x,yp,z));if(!p.visible)continue;
  ctx.fillStyle='rgba(225,242,247,'+(quick*.60)+')';ctx.beginPath();ctx.arc(p.x,p.y,clamp(p.scale*(.033+t*.26),.5,18),0,TAU);ctx.fill();
 }
}
export function createWorld(canvas,{onAssetReady}={}){
 const ctx=canvas.getContext('2d',{alpha:false});if(!ctx)throw Error('Canvasの準備ができませんでした');
 const atlas=loadAsset('../assets/spruce.webp'),ridge=loadAsset('../assets/ridge.webp'),snow=loadAsset('../assets/snowtrack.webp');
 if(onAssetReady)for(const img of [atlas,ridge,snow])img?.addEventListener('load',onAssetReady);
 let width=0,height=0,ratio=1,quality=1,pace=1/60,slow=0;
 const atlases=new Map();
 // One darkened copy of the tree atlas per evening level in use; only the newest few are kept.
 function shadedAtlas(n){
  if(n<=0||!atlas?.complete||!atlas.naturalWidth||typeof document==='undefined')return atlas;
  if(atlases.has(n))return atlases.get(n);
  const q=document.createElement('canvas'),g=q.getContext('2d');q.width=q.naturalWidth=atlas.naturalWidth;q.height=q.naturalHeight=atlas.naturalHeight;q.complete=true;
  g.drawImage(atlas,0,0);g.globalCompositeOperation='source-atop';g.fillStyle='rgba(12,26,62,'+(.66*n)+')';g.fillRect(0,0,q.width,q.height);
  if(atlases.size>=2)atlases.delete(atlases.keys().next().value);atlases.set(n,q);return q;
 }
 // Lower the internal resolution, never the frame's content, when a device cannot keep up.
 function watchPace(dt){if(!(dt>0)||dt>.1)return;pace+=(dt-pace)*.05;slow=pace>.0245?slow+1:0;if(slow>70&&quality>.55){quality*=.82;slow=0;pace=1/60;}}
 function resize(){const bounds=canvas.getBoundingClientRect();const w=Math.max(1,Math.round(bounds.width)),h=Math.max(1,Math.round(bounds.height));
 const d=quality*Math.max(.6,Math.min(globalThis.devicePixelRatio||1,2,Math.sqrt(1700000/(w*h))));if(w!==width||h!==height||d!==ratio){width=w;height=h;ratio=d;canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);canvas._cssW=w;canvas._cssH=h;}}
 function draw(race,dt=0){
  watchPace(dt);resize();const sim=visualState(race),c=chaseCamera(sim,width,height,sim.reduceMotion),pr=c.project;ctx._cc=[c.cX,c.cY];const w=width,h=height;
  ctx.globalAlpha=1;ctx.lineJoin='round';ctx.lineCap='butt';
  const clock=sim.reduceMotion?0:sim.clock||0,n=setNight(nightAt(sim.s||0)),trees=shadedAtlas(n),here=(s,x,y=0)=>viewPoint(pr,at(s,x,y));ctx._night=n;
  background(ctx,ridge,c);nightSky(ctx,c,n,clock,sim.reduceMotion);if(inOutro(sim)&&!sim.reduceMotion)fireworks(ctx,c,clock);
  let veil=0;const pools=[];
  let start=Math.floor(((sim.s||0)-16)/S),end=Math.floor(((sim.s||0)+210)/S),last=null,screenRings=[];
  for(let k=start;k<end+2;k++){let n=k*S-sim.s<4?4:1;for(let q=0;q<n;q++){const r=ring(k+q/n);screenRings.push({r,pp:r.pts.map(a=>viewPoint(pr,a))});}}
  const signs=new Map();for(const turn of TURNS)if(turn.start<sim.s+190&&turn.end>sim.s-20){for(let o of [-3,7,19,31]){let f=Math.floor((turn.start+o)/S);signs.set(f,turn.direction);}}
  for(let i=screenRings.length-2;i>=0;i--){
   const {r:a,pp:A}=screenRings[i],{r:b,pp:B}=screenRings[i+1];let k=a.k,ds=a.s-sim.s;
   if(!A.some(p=>p.visible)||!B.some(p=>p.visible))continue;
   while(veil<3&&ds<[150,100,62][veil])haze(ctx,c,n,[.42,.30,.18][veil++]);
   for(let j=0;j<X.length-1;){let next=j===RL?RR:j+1,col=j===RL?(a.s>=LENGTH?'#93aab9':'#a8becf'):a.s>=LENGTH&&(j===RL-1||j===RR)?'#c8d5dc':staticCol(k,j);paintPoly(ctx,[A[j],B[j],B[next],A[next]],col);j=next;}
   if(snow?.complete&&snow.naturalWidth){
    // Subdivide strongly foreshortened near tiles: the two affine triangle pieces then agree to subpixel precision.
    const span=b.s-a.s,sub=ds<6?2:ds<19?4:ds<38?2:1,iw=snow.naturalWidth,sz=snow.naturalHeight,part=sz/48*span/sub;
    let u=A[RL],v=A[RR];
    for(let q=0;q<sub;q++){
     let t=(q+1)/sub,pose=q+1<sub?trackPose(a.s+span*t):null;
     let l=pose?viewPoint(pr,point(pose,-W,.012)):B[RL],r=pose?viewPoint(pr,point(pose,W,.012)):B[RR];
     let tex=(((a.s%48)+48)%48)*sz/48+q*part;
     if(l.z>.46&&r.z>.46&&u.z>.46&&v.z>.46 && Math.min(l.y,r.y,u.y,v.y)<=h+3 && Math.max(l.y,r.y,u.y,v.y)>=0){
      for(let tri=0;tri<2;tri++){
       let p=tri?v:l,bb=tri?u:r,cc=tri?r:u;ctx.save();ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(bb.x,bb.y);ctx.lineTo(cc.x,cc.y);ctx.closePath();ctx.clip();
       if(!tri)ctx.transform((bb.x-p.x)/iw,(bb.y-p.y)/iw,(cc.x-p.x)/part,(cc.y-p.y)/part,p.x,p.y);
       else ctx.transform((p.x-bb.x)/iw,(p.y-bb.y)/iw,(p.x-cc.x)/part,(p.y-cc.y)/part,bb.x+cc.x-p.x,bb.y+cc.y-p.y);
       ctx.globalAlpha=.39-.25*n;ctx.drawImage(snow,0,sz-part-tex,iw,part,0,0,iw,part);ctx.restore();}
     }u=l;v=r;
    }
   }
   const P=(r,x,y=.063)=>viewPoint(pr,point(r.p,x,y));
   // Narrow ski grooves and salt: aligned to the 3D curve, without a texture floating under the team.
   if(ds<103){for(let j=0;j<8;j++){
    const x=[-3.38,-2.63,-1.12,-.65,.94,1.71,2.65,3.53][j],dev=.085*Math.sin(k*.11+j*4);
    const z1=P(a,x+dev),z2=P(b,x+.085*Math.sin((k+1)*.11+j*4));
    line(ctx,z1,z2,z1.scale*(j%2?.022:.032),'rgba(88,112,133,.38)');}
    // Compressed snow and intermittent herringbone scratches.
    for(let j=0;j<(ds<50?10:4);j++){let n=k*43+j*15,off=(noise(n)-.5)*W*1.95,len=.08+.8*noise(n+2),z0=noise(n+1)*3;
     let pp=viewPoint(pr,point(a.p,off,.072,z0)),q=viewPoint(pr,point(a.p,off+.08*noise(n+8),.071,z0+len));line(ctx,pp,q,Math.max(.32,pp.scale*.018),'rgba(235,239,237,.38)');}}
   if((k%4+4)%4<2){let p=P(a,0),q=P(b,0);line(ctx,p,q,p.scale*.065,'rgba(223,180,109,.78)');}
   if(b.s===LENGTH)finishLine(ctx,pr);
   for(let sg of [-1,1]){
    let x=sg*(W-.32);const p=P(a,x,.045),q=P(b,x,.045);line(ctx,p,q,p.scale*.056,'rgba(245,244,226,.75)');
    if(ds<152&&a.s<LENGTH)rail(ctx,a,b,sg,pr);
    if(a.s>=LENGTH){const x=sg*(W+.14),u=P(a,x,.18),v=P(b,x,.18);line(ctx,u,v,u.scale*.10,'#e2e6e5');}
   }
   // Keep tall props after their own section so nearer ground covers bases around crests.
   if(Number.isInteger(k))for(let sg of [-1,1]){
    if(a.s>=LENGTH){
     const m=k-LENGTH/S;
     if((m+(sg>0?2:0))%4===1)chalet(ctx,pr,a,sg,k);
     if((m+(sg>0?0:2))%6===3)chalet(ctx,pr,a,sg,k,true);
     if((m+(sg>0?2:0))%5===0)lantern(ctx,pr,a,sg);
     continue;
    }
    let kd=k*23+sg*724;if(noise(kd+3)<.68*(1-smooth((a.s-(LENGTH-47))/47))){const lat=sg*(W+2.2+noise(kd+1)*9),ht=2.6+noise(kd+4)*5.9;tree(ctx,trees,pr,a,lat,ht,kd,ds,ds<130&&noise(kd+9)<.34?{clock,n}:null);}
    if(k%2===0&&a.s<LENGTH-20){let lat=sg*(W+12+noise(kd+42)*14);tree(ctx,trees,pr,a,lat,5+noise(kd+81)*9,kd+1,ds);}
    if(k%3===0)pole(ctx,pr,a,sg);
    if(k%8===(sg>0?0:4)&&ds<170)roadLamp(ctx,(x,y,f=0)=>viewPoint(pr,point(a.p,x,y,f)),sg,n,line,pools);
   }
   if(ds<46)for(let i=0;i<5;i++){const q=noise(k*41+i*7),x=(i%2?1:-1)*(W+.8+q*7),tw=Math.sin(clock*3+q*40+k);if(tw>.35){const p=P(a,x,elevation(a.s,x)+.04);if(p.visible)glow(ctx,p.x,p.y,clamp(p.scale*.045,1,5),LIGHT.white,tw*.8);}}
   if(Number.isInteger(k)){hazards(ctx,here,sim,k,S,n,line);if(a.s>LENGTH+6&&k%6===0)garland(ctx,(x,y)=>P(a,x,y),clock);}
   const dir=signs.get(k);if(dir)sign(ctx,pr,a,-dir,dir);
   if(k===Math.floor(LENGTH/S))gate(ctx,pr,LENGTH,'ノエルの街  /  FINISH',true);
   if(k===0&&sim.s<5)gate(ctx,pr,.05,'COL DE NOËL');
  }
  for(const q of pools)glow(ctx,...q);
  // Runners leave twin tracks and a hanging cloud but the red rider's silhouette stays readable.
  if((sim.phase==='race'&&!(sim.air>0))||inOutro(sim)){for(let sg of [-1,1]){let pp;for(let j=0;j<=8;j++){
   let s0=sim.s-5.4-j*.53,offset=(sim.sledX||0)+sg*.50-(sim.sledV||0)*j*.018;
   let q=viewPoint(pr,at(s0,offset,.061));if(pp)line(ctx,pp,q,q.scale*.046,'rgba(85,114,132,'+(.54*(1-j/10))+')');pp=q;}}}
  // Sleigh lamp on the road ahead, strongest at night.
  {const a=here(sim.s+3,sim.x||0,.03),b=here(sim.s+12,sim.x||0,.03),m=here(sim.s+6,sim.x||0,.03);if(a.visible&&b.visible)glow(ctx,m.x,(a.y+b.y)/2,Math.min(420,m.scale*3.4),LIGHT.warm,.10+.38*n,Math.abs(a.y-b.y)*.95);}
  if(!sim.reduceMotion)spray(ctx,pr,sim,false);
  railContact(ctx,pr,sim,false);
  drawTeam(ctx,pr,sim,{width:w,height:h,clock:sim.clock||0,reducedMotion:!!sim.reduceMotion, camera:c.pos,night:n});
  if(!sim.reduceMotion)boostTrail(ctx,here,sim,sim.s||0,smooth((sim.boostT||0)/.3));
  railContact(ctx,pr,sim,true);
  if(!sim.reduceMotion)spray(ctx,pr,sim,true);
  speedFX(ctx,c,sim,sim.reduceMotion);
  snowfall(ctx,c,sim,sim.s||0,sim.speed||0);
  let vig=ctx.createRadialGradient(w*.5,h*.48,w*.23,w*.5,h*.62,Math.max(w*.8,h*.8));vig.addColorStop(0,'rgba(13,29,47,0)');vig.addColorStop(1,'rgba(8,16,38,.42)');ctx.fillStyle=vig;ctx.fillRect(0,0,w,h);
 }
 return{draw,resize,cacheSize:()=>({rings:rings.size,colors:colCache.size})};
}
