// Articulated, perspective-projected 3D racing team. X right / Y up / Z forward.
// Models are built once. Joint, rein and rider transforms are driven by the race sim.
// Whole-team painter sorting permits the two leads and sled to overlap on a hairpin.
import {trackPose,liftAt} from './course.mjs';

const T=2*Math.PI, clamp=(n,l,h)=>Math.max(l,Math.min(n,h)), sat=n=>clamp(n,0,1),
 mix=(a,b,t)=>a+(b-a)*t, smooth=(p)=>{p=sat(p);return p*p*(3-2*p);},
 between=(p,a,b)=>smooth((p-a)/(b-a)), num=(a,b)=>Number.isFinite(a)?a:b;
function easeAngle(a,b,t){return a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*t;}
const pal=new Map();
function ink(c,v){
 let a=pal.get(c);if(!a){a=[];let n=parseInt(c.slice(1),16),r=n>>16,g=n>>8&255,b=n&255;
 for(let i=0;i<=30;i++){let s=.62+i*.025;
 a.push('rgb('+Math.min(255,Math.round(r*s+4*(1-i/30)))+','+Math.min(255,Math.round(g*s+6*(1-i/30)))+','+Math.min(255,Math.round(b*s+10*(1-i/30)))+')');}pal.set(c,a);}
 return a[clamp(Math.round(v*30),0,30)];
}
const I=[1,0,0,0, 0,1,0,0, 0,0,1,0];
function mul(a,b){let o=[];for(let r=0;r<3;r++){let j=4*r;for(let k=0;k<3;k++)o[j+k]=a[j]*b[k]+a[j+1]*b[k+4]+a[j+2]*b[k+8];o[j+3]=a[j]*b[3]+a[j+1]*b[7]+a[j+2]*b[11]+a[j+3];}return o;}
function mat(x=0,y=0,z=0,ry=0,rx=0,rz=0,s=1){
 let a=Math.cos(ry),b=Math.sin(ry),c=Math.cos(rx),d=Math.sin(rx),e=Math.cos(rz),f=Math.sin(rz);
 return [(a*e+b*d*f)*s,(-a*f+b*d*e)*s,b*c*s,x, c*f*s,c*e*s,-d*s,y,(-b*e+a*d*f)*s,(b*f+a*d*e)*s,a*c*s,z];
}
function pivot(x,y,z,ry,rx=0,rz=0){return mul(mat(x,y,z,ry,rx,rz),mat(-x,-y,-z));}
function at(m,p){return[m[0]*p[0]+m[1]*p[1]+m[2]*p[2]+m[3],m[4]*p[0]+m[5]*p[1]+m[6]*p[2]+m[7],m[8]*p[0]+m[9]*p[1]+m[10]*p[2]+m[11]];}
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],norm=a=>{let n=Math.hypot(...a)||1;return a.map(v=>v/n);};
function mesh(){return{v:[],f:[]};}
function vertex(m,p){m.v.push(p);return m.v.length-1;}
function face(m,ii,color,out){
 let n=cross(sub(m.v[ii[1]],m.v[ii[0]]),sub(m.v[ii[2]],m.v[ii[0]]));if(dot(n,n)<1e-12)return;
 if(out&&dot(n,out)<0){ii=ii.slice().reverse();n=n.map(v=>-v);}m.f.push([ii,norm(n),color]);
}
function orb(m,x,y,z,rx,ry,rz,color,N=10,L=6){
 let rows=[],i,j;for(j=0;j<=L;j++){let p=-Math.PI/2+Math.PI*j/L,co=Math.cos(p),si=Math.sin(p);let row=[];for(i=0;i<N;i++){let b=T*i/N;row.push(vertex(m,[x+rx*co*Math.cos(b),y+ry*si,z+rz*co*Math.sin(b)]));}rows.push(row);}
 for(j=0;j<L;j++)for(i=0;i<N;i++){let k=(i+1)%N,a=rows[j][i],b=rows[j][k],c=rows[j+1][k],d=rows[j+1][i];
 const id=j===0?[a,c,d]:j===L-1?[a,b,c]:[a,b,c,d];let p=(j+.5)*Math.PI/L-Math.PI/2,t=T*(i+.5)/N;face(m,id,color,[Math.cos(p)*Math.cos(t),Math.sin(p),Math.cos(p)*Math.sin(t)]);}
}
function tube(m,a,b,r,q,color,N=7){
 let dir=norm(sub(b,a)),u=norm(cross(dir,Math.abs(dir[1])>.90?[1,0,0]:[0,1,0])),v=cross(dir,u),A=[],B=[],nn=[];
 for(let i=0;i<N;i++){let t=T*i/N,co=Math.cos(t),si=Math.sin(t);let n=u.map((k,j)=>k*co+v[j]*si);nn.push(n);A.push(vertex(m,a.map((k,j)=>k+r*n[j])));B.push(vertex(m,b.map((k,j)=>k+q*n[j])));}
 for(let i=0;i<N;i++){let k=(i+1)%N;face(m,[A[i],A[k],B[k],B[i]],color,nn[i].map((v,j)=>v+nn[k][j]));}
 face(m,A,color,dir.map(v=>-v));face(m,B,color,dir);
}
function pipe(m,p,rs,c,N=7){for(let j=1;j<p.length;j++)tube(m,p[j-1],p[j],typeof rs==='number'?rs:rs[j-1],typeof rs==='number'?rs:rs[j],c,N);}
function box(m,x,y,z,rx,ry,rz,color){let v=[];for(let j of [-1,1])for(let k of [-1,1])for(let i of [-1,1])v.push(vertex(m,[x+i*rx,y+j*ry,z+k*rz]));for(let [ids,n] of [[[0,1,3,2],[0,-1,0]],[[4,5,7,6],[0,1,0]],[[0,2,6,4],[-1,0,0]],[[1,3,7,5],[1,0,0]],[[0,1,5,4],[0,0,-1]],[[2,3,7,6],[0,0,1]]])face(m,ids.map(k=>v[k]),color,n);}
const fur='#86624c', neck='#695347',dark='#3c3030',belly='#c5abaa',cream='#e6dacc',ant='#c3a588',hooves='#322b31',leather='#512b29',red='#b72034',wine='#861e32',cherry='#8c172b',gold='#f6bf67',brass='#b78650',silv='#adb9c6',boot='#2e2932',skin='#e1ab91';
function deerBody(){let body=mesh(),neckMesh=mesh(),headMesh=mesh(),m=body;
 orb(m,0,1.03,-.04,.27,.345,.625,fur,10,6);
 orb(m,0,1.01,-.43,.28,.34,.32,'#94725b',10,6);
 orb(m,0,.90,-.62,.19,.21,.19,'#b9a291',9,5);
 m=neckMesh;
 tube(m,[0,1.09,.23],[0,1.58,.51],.265,.175,neck,10);
 orb(m,0,1.4,.425,.213,.30,.228,'#827064',9,6);
 orb(m,0,1.53,.40,.155,.245,.116,'#c2ac9d',8,5);
 m=headMesh;
 orb(m,0,1.65,.59,.172,.208,.257,'#826951',10,6);
 tube(m,[0,1.65,.60],[0,1.60,.91],.141,.089,'#9a7963',8);
 orb(m,0,1.61,.89,.107,.095,.106,'#b4a195',8,5);
 for(let k of [-1,1]){
  tube(m,[k*.095,1.73,.515],[k*.325,1.82,.43],.094,.021,'#8e7560',7);
  tube(m,[k*.135,1.765,.50],[k*.30,1.802,.421],.050,.010,'#675448',6);
  orb(m,k*.144,1.70,.675,.024,.030,.034,'#28272d',7,4);
  orb(m,k*.162,1.711,.686,.009,.012,.010,'#f7dcb5',6,3);
  let b=(x,y,z)=>[k*x,y,z];
  pipe(m,[b(.11,1.79,.50),b(.18,1.95,.40),b(.31,2.15,.26),b(.46,2.34,.12),b(.54,2.53,-.06),b(.50,2.70,-.16)],[.064,.058,.048,.038,.022,.004],ant,7);
  pipe(m,[b(.16,1.91,.43),b(.24,1.99,.67),b(.32,2.13,.77),b(.30,2.22,.81)],[.037,.032,.016,.003],ant,6);
  pipe(m,[b(.30,2.13,.27),b(.47,2.22,.42),b(.56,2.4,.45)],[.041,.029,.004],ant,6);
  pipe(m,[b(.46,2.34,.12),b(.565,2.40,.21),b(.66,2.55,.26)],[.033,.022,.003],ant,6);
  pipe(m,[b(.52,2.49,-.015),b(.64,2.55,-.025),b(.71,2.65,-.01)],[.027,.016,.004],ant,6);
  // The traces go to the SURCINGLE, never to the antlers.
  pipe(m,[b(.12,1.59,.68),b(.174,1.67,.60),b(.14,1.74,.53)],.018,leather,5);
  m=body;pipe(m,[b(.17,1.39,.32),b(.255,1.19,.30),b(.264,.97,.28),b(.20,.82,.30)],.055,wine,6);
  orb(m,k*.261,1.16,.30,.027,.036,.035,gold,7,4);
  orb(m,k*.257,1.04,.25,.044,.053,.044,brass,7,4);m=headMesh;
 }
 m=body;tube(m,[0,1.15,-.62],[.03,1.08,-.86],.113,.021,'#ddcfc1',7);
 return {body,neckMesh,headMesh};
}
const deer=deerBody(), noses=['#db3839','#362b2f'].map(c=>{let m=mesh();orb(m,0,1.625,.958,.073,.062,.061,c,9,5);return m;});
function leg(upper,fore){let m=mesh();if(upper){
 tube(m,[0,0,0],[0,-.39,fore?.01:.11],.12,.058,fur,7);
 orb(m,0,-.09,.008,.132,.17,.11,fur,8,4);
 }else{let h=fore?0:-.10;
 tube(m,[0,0,0],[0,-.22,h-.02],.065,.05,'#795d50',7);
 tube(m,[0,-.22,h-.02],[0,-.44,h+.006],.053,.037,'#9b8170',7);
 tube(m,[0,-.40,h],[0,-.505,h+.024],.042,.050,cream,6);
 orb(m,0,-.51,h+.053,.057,.063,.086,hooves,7,4);}
 return m;
}
const legs=[[leg(true,false),leg(false,false)],[leg(true,true),leg(false,true)]];
function sledModel(){let m=mesh();
 // Curved double runners and raised struts, not an automobile chassis.
 for(let s of [-1,1]){
  const blade=[[-1.18,.22],[-1.06,.13],[-.79,.085],[.88,.085],[1.22,.16],[1.48,.33],[1.60,.56],[1.57,.73],[1.44,.78],[1.36,.71]].map(([z,y])=>[s*.62,y,z]);
  pipe(m,blade,[.033,.043,.048,.048,.048,.049,.047,.042,.035,.016],brass,7);
  for(let z of [-.71,.68]){pipe(m,[[s*.53,.53,z-.17],[s*.62,.18,z],[s*.62,.14,z+.17]],.040,silv,6);}
  pipe(m,[[s*.53,.48,-.90],[s*.64,.15,-.57],[s*.64,.15,.68],[s*.55,.51,.92]],.040,gold,7);
 }
 // Sculpted panel outline: high rear seat, open center, upswept prow.
 const prof=[[-1.06,1.10],[-.97,1.16],[-.81,1.11],[-.57,.91],[-.27,.72],[.36,.68],[.84,.78],[1.14,1.02],[1.29,1.13],[1.33,.97],[1.18,.69],[.90,.48],[.50,.42],[-.78,.42],[-1.01,.57]];
 function wid(z){return .60-Math.max(0,z-.55)*.17-Math.max(0,-.76-z)*.07;}
 for(let s of [-1,1]){
  let v=prof.map(([z,y])=>vertex(m,[s*wid(z),y,z])),cen=vertex(m,[s*.603,.67,0]);for(let i=0;i<v.length;i++)face(m,[cen,v[i],v[(i+1)%v.length]],i>=10?'#842337':'#b12b3e',[s,0,0]);
  pipe(m,prof.slice(0,9).map(([z,y])=>[s*wid(z),y+.014,z]),.028,gold,6);
  pipe(m,[[-.87,.57],[-.24,.53],[.64,.55],[1.01,.69]].map(([z,y])=>[s*(wid(z)+.012),y,z]),.018,brass,5);
  // Raised gold-tooled snow/mountain diamond on the lacquer.
  pipe(m,[[.0,.58],[.14,.64],[.0,.69],[-.14,.64],[.0,.58]].map(([z,y])=>[s*(wid(z)+.018),y,z]),.014,gold,5);
 }
 box(m,0,.475,0,.565,.065,.91,'#6c362d');
 box(m,0,.853,-.76,.56,.205,.095,'#9a2438');
 for(let y of [.73,.975])pipe(m,[[-.52,y,-.866],[.0,y-.025,-.88],[.52,y,-.866]],.011,brass,5);
 // A small diamond-shaped gold rally plate on the lacquered tailboard.
 const plateY=.85;
 const corners=[[0,plateY+.085,-.883],[.11,plateY,-.889],[0,plateY-.085,-.883],[-.11,plateY,-.889]];
 face(m,corners.map(p=>vertex(m,p)),gold,[0,0,-1]);
 for(let sg of [-1,1])pipe(m,[[sg*.116,plateY,-.888],[sg*.28,plateY+.028,-.887],[sg*.40,plateY+.064,-.879]],.009,brass,5);
 pipe(m,[[-.58,1.10,-1.03],[.0,1.09,-1.025],[.58,1.10,-1.03]],.035,gold,7);
 // Flared dashboard with a practical front hitch.
 box(m,0,.70,1.00,.49,.12,.07,'#8e2434');tube(m,[-.51,.85,1.02],[.51,.85,1.02],.034,.034,gold,8);
 box(m,0,.64,-.09,.49,.115,.40,'#853546');
 return m;
}
const sleigh=sledModel();
function luggage(){let m=mesh();
 // A trailing velvet parcel bag sits low on one side, never obscuring the rider.
 orb(m,.38,.80,-.46,.244,.29,.31,'#865734',10,6);
 tube(m,[.40,1.012,-.45],[.43,1.18,-.46],.115,.050,'#94623a',8);
 tube(m,[.425,1.125,-.455],[.431,1.171,-.46],.071,.056,gold,7);
 pipe(m,[[.42,1.145,-.49],[.45,1.18,-.56],[.51,1.14,-.58],[.46,1.13,-.50]],.021,brass,6);
 box(m,-.36,.78,.67,.144,.145,.154,'#a83b35');box(m,-.36,.78,.67,.033,.148,.157,gold);box(m,-.36,.927,.67,.148,.01,.026,gold);
 return m;
}
const cargo=luggage();
function santaTorso(){let m=mesh();
 orb(m,0,.20,0,.316,.395,.24,red,12,7);
 orb(m,0,-.033,-.01,.334,.096,.248,cream,11,5);
 orb(m,0,.11,-.018,.324,.060,.247,boot,11,4);
 box(m,0,.115,.223,.065,.043,.012,gold);
 // Capelet around his shoulders: dark crimson mantle above an ivory fleece line.
 orb(m,0,.43,-.03,.333,.105,.238,cream,11,5);
 orb(m,0,.47,-.035,.338,.098,.236,'#be3142',11,5);
 // Back seams, soft shoulders and stitches, visible from the chase camera.
 pipe(m,[[0,.09,-.249],[-.012,.24,-.239],[-.022,.34,-.213]],.009,'#8e2537',5);
 for(let side of [-1,1])orb(m,side*.244,.40,-.003,.123,.139,.143,red,8,5);
 return m;
}
const coat=santaTorso();
function santaHead(){let m=mesh();
 orb(m,0,.015,0,.205,.244,.183,skin,12,7);
 // White hair curls cover the nape under the night cap in rear chase view.
 orb(m,0,.044,-.123,.183,.140,.088,'#e3d9c8',11,6);
 for(let i=0;i<7;i++){let a=-1.39+.46*i;orb(m,.164*Math.sin(a),-.009+.011*Math.sin(i),-.104-.062*Math.cos(a),.047,.056,.042,'#e9dfcf',7,4);}
 for(let s of [-1,1]){orb(m,s*.193,.026,.008,.043,.068,.047,skin,8,5);
  orb(m,s*.078,.079,.154,.028,.018,.023,'#50403b',7,4);orb(m,s*.078,.117,.150,.062,.023,.026,'#f6eee1',8,4);}
 orb(m,0,.016,.185,.065,.052,.047,'#e4a18e',9,5);
 // Beard wraps the jaw, forming a bright side silhouette even when turned away.
 orb(m,0,-.099,.090,.207,.158,.130,'#e4daca',11,6);
 for(let i=0;i<7;i++){let a=-1.45+i*.48;
  orb(m,.174*Math.sin(a),-.119+.022*Math.sin(i*2),.098+.095*Math.cos(a),.055,.079,.051,'#f1e7d8',7,5);}
 tube(m,[0,-.155,.118],[.007,-.286,.174],.112,.020,'#e5dcd0',8);
 for(let s of [-1,1]){orb(m,s*.057,-.027,.173,.078,.038,.043,cream,8,5);
  orb(m,s*.162,-.020,-.020,.06,.089,.087,'#e7dfd2',8,5);}
 orb(m,0,.13,-.013,.211,.166,.191,'#b52136',12,6);
 tube(m,[0,.206,0],[-.051,.410,-.035],.170,.085,'#bd233a',9);
 tube(m,[-.051,.410,-.035],[-.121,.408,-.114],.085,.059,'#a82337',8);
 tube(m,[-.121,.408,-.114],[-.164,.314,-.162],.061,.022,'#ac2638',8);
 orb(m,-.165,.306,-.16,.063,.071,.066,'#f2eee0',8,5);
 orb(m,0,.173,-.006,.220,.071,.199,'#f7ecdb',12,5);
 for(let s of [-1,1]){orb(m,s*.177,.141,-.043,.05,.048,.10,'#e7dfce',7,4);}
 return m;
}
const head=santaHead();
function santaLeg(sign){let m=mesh();
 tube(m,[sign*.153,.015,-.009],[sign*.203,-.048,.275],.126,.105,red,8);
 tube(m,[sign*.203,-.044,.266],[sign*.225,-.29,.33],.104,.071,'#a61e36',8);
 tube(m,[sign*.218,-.185,.309],[sign*.228,-.34,.336],.098,.078,boot,8);
 tube(m,[sign*.218,-.177,.305],[sign*.220,-.222,.314],.105,.101,'#5b4b49',8);
 orb(m,sign*.228,-.345,.396,.087,.075,.154,boot,9,5);
 box(m,sign*.228,-.402,.407,.081,.011,.128,'#463b40');
 return m;
}
const santaLegs=[santaLeg(-1),santaLeg(1)];
function spatial(s,x,sim=null){let p=trackPose(s),ahead=trackPose(s+.25),up=sim?liftAt(sim,s):0,rise=sim?liftAt(sim,s+.25)-up:0,b=Math.atan2(ahead.y-p.y+clamp(rise,-.12,.12),.25),m=mat(p.x,p.y+up,p.z,p.yaw,-b,0);return mul(m,mat(x,0,0));}

// Shared with the chase camera: all states use the same world path; y is hip height
// relative to the snowy road. This returns positions, not animation state mutations.
export function recoveryRiderPose(sim){
 const r=sim?.recovery;
 if((sim?.phase!=='recovery'&&!(sim?.phase==='paused'&&sim?.prevPhase==='recovery'))||!r)return null;
 const p=sat(num(r.progress,0)),sg=Math.sign(r.side||sim.side)||1,nowS=num(sim.s,0)-4.4,nowX=num(sim.sledX,num(sim.x,0)),
       originS=num(r.originS,nowS),originX=num(r.originX,nowX),fallS=num(r.fallS,originS),fallX=num(r.fallX,originX+sg*1.4),
       rearS=nowS-1.29,rearX=nowX+sg*.72,bendYaw=Math.atan2(rearX-fallX,rearS-fallS),railYaw=Math.atan2(nowX-rearX,nowS-rearS);
 let f={subphase:r.subphase,progress:p,side:sg,s:fallS,x:fallX,y:.23,yaw:0,roll:-sg*1.40,pitch:0,gait:0,seat:0,brace:0,grip:0,dust:0,tuck:0,flail:0};
 switch(r.subphase){
 case 'fall':{
   // One continuous path: throw clear, hit the snow, then barrel-roll twice,
   // losing a little speed and bounce with each turn before coming to rest.
   const air=sat(p/.43),ground=sat((p-.43)/.57),spin=1-Math.pow(1-ground,1.58),
     travel=1-Math.pow(1-p,1.62),depart=between(p,0,.15),rise=4*air*(1-air),
     turns=spin*2,hop=Math.abs(Math.sin(Math.PI*turns))*Math.pow(1-ground,.6),
     settle=between(ground,.70,1);
   f.s=mix(originS-.13,fallS,travel);
   f.x=mix(originX+.19*num(r.originLean,num(sim.lean,0)),fallX,travel);
   f.y=p<.43?mix(.89,.65,air)+1.02*rise:mix(.65,.23,settle)+.27*hop;
   f.yaw=mix(num(r.originYaw,num(sim.sledYaw,0)),sg*.42,between(p,0,.48));
   f.roll=-sg*(1.40*between(air,0,1)+T*turns);
   f.pitch=-(.058*(1-air))+.38*rise+.12*hop;
   f.seat=1-depart;f.brace=depart*(1-.42*between(p,.35,.55)+.42*settle);
   f.flail=depart*(1-between(p,.34,.47));
   f.tuck=between(p,.34,.47)*(1-settle);
   f.dust=(between(p,.407,.46)*(1-between(p,.49,.71)))*.80+.47*hop;
   break;
 }
 case 'wait':{
   const rise=between(p,.12,.97);
   f.y=mix(.23,.77,rise);f.yaw=easeAngle(sg*.42,bendYaw,rise);f.roll=-sg*1.40*(1-rise);f.pitch=.34*Math.sin(Math.PI*rise)+.13*rise;
   f.brace=1-rise;f.dust=1-between(p,0,.80);
   break;
 }
 case 'return':{
   // The rider approaches from outside the chassis instead of passing through it.
   const reach=p*p*(3-2*p), bulge=.47*Math.sin(p*Math.PI);
   f.s=mix(fallS,rearS,reach);f.x=mix(fallX,rearX,reach)+sg*bulge;f.gait=between(p,0,.15)*(1-between(p,.83,1));
   f.y=.77+.066*f.gait*(1+Math.cos(T*p*8))*.5;
   f.yaw=easeAngle(bendYaw,railYaw,between(p,.57,1));f.pitch=.13+.10*f.gait;f.roll=.06*f.gait*Math.sin(T*p*4);
   break;
 }
 case 'mount':{
   let go=between(p,.27,.94), pull=Math.sin(Math.PI*between(p,.14,1)), approach=between(p,.10,.67);
   f.s=mix(rearS,nowS-.13,go);f.x=mix(rearX,nowX+.19*num(sim.lean,0),go)+sg*.20*pull;
   f.y=mix(.77,.89,go)+.44*pull;
   f.yaw=easeAngle(railYaw,num(sim.sledYaw,0),approach);f.pitch=.13*(1-go)+.25*pull;f.roll=-sg*.33*pull;
   f.seat=go;f.grip=between(p,.0,.18)*(1-between(p,.76,.99));
   break;
 }
 }
 return f;
}
const SUN=norm([-.49,.79,-.36]),eyeLit=[-.31,.84,-.44];
function setup(ctx,project,night=0){
 let sorted=[];
 return{
  put(mesh,m,clip=-Infinity){
   const V=mesh.v.map(p=>{let a=at(m,p);if(a[1]<clip)return null;let q=project(a[0],a[1],a[2]);return q&&q.visible!==false?q:null;});
   for(let f of mesh.f){const [ii,n,c]=f, a=V[ii[0]],b=V[ii[1]],d=V[ii[2]];
    if(!a||!b||!d||(b.x-a.x)*(d.y-a.y)-(b.y-a.y)*(d.x-a.x)<=.018)continue;
    let depth=0,ok=true;for(let j of ii){if(!V[j]){ok=false;break;}depth+=V[j].z;}if(!ok)continue;
    let nx=m[0]*n[0]+m[1]*n[1]+m[2]*n[2],ny=m[4]*n[0]+m[5]*n[1]+m[6]*n[2],nz=m[8]*n[0]+m[9]*n[1]+m[10]*n[2];
    let nd=nx*SUN[0]+ny*SUN[1]+nz*SUN[2];
    let lum=clamp(.30+.53*Math.max(-.28,nd)+.08*ny-.13*night,0,1);
    sorted.push({d:depth/ii.length,ink:ink(c,lum),v:V,ii});
   }
  },
  draw(){sorted.sort((a,b)=>b.d-a.d);let last=null;ctx.lineWidth=.52;ctx.lineJoin='round';
   for(const f of sorted){let p=f.v[f.ii[0]];if(f.ink!==last){ctx.fillStyle=ctx.strokeStyle=f.ink;last=f.ink;}ctx.beginPath();ctx.moveTo(p.x,p.y);for(let i=1;i<f.ii.length;i++){p=f.v[f.ii[i]];ctx.lineTo(p.x,p.y);}ctx.closePath();ctx.fill();
    // Tiny subpixel seams disappear with a half-pixel edge the same colour.
    if(f.ii.length>2)ctx.stroke();}
  }, get count(){return sorted.length;}};
}
function shadow(ctx,pr,m,rx,rz,alpha){
 let p=[];for(let i=0;i<16;i++){let t=T*i/16,a=at(m,[rx*Math.cos(t),.035,rz*Math.sin(t)]),q=pr(...a);if(!q||q.visible===false)return;p.push(q);}
 ctx.beginPath();ctx.moveTo(p[0].x,p[0].y);for(let i=1;i<p.length;i++)ctx.lineTo(p[i].x,p[i].y);ctx.closePath();ctx.fillStyle='rgba(15,27,52,'+alpha+')';ctx.fill();
}
function bentRein(m,a,b,sag,col,r,wiggle=0){
 let pts=[];for(let i=0;i<=6;i++){let t=i/6,ar=Math.sin(Math.PI*t);
  pts.push([a[0]+(b[0]-a[0])*t+wiggle*ar,a[1]+(b[1]-a[1])*t-sag*ar,a[2]+(b[2]-a[2])*t]);}
 pipe(m,pts,r,col,5);
}
function drawBellGlow(ctx,pr,world,radius){
 let p=pr(...world);if(!p||p.visible===false)return;let r=clamp((p.scale||40)*radius,1.5,18);
 // The lead animal's warm pinpoint is a visual anchor, not a screen flare.
 let g=ctx.createRadialGradient?.(p.x,p.y,.1,p.x,p.y,r);if(!g)return;g.addColorStop(0,'rgba(255,138,82,.34)');g.addColorStop(.3,'rgba(255,73,46,.18)');g.addColorStop(1,'rgba(255,56,43,0)');
 ctx.fillStyle=g;ctx.beginPath();ctx.arc(p.x,p.y,r,0,T);ctx.fill();
}

function recoveryLeg(m,sg,r){
 const a=T*r.progress*4+(sg>0?Math.PI:0),k=r.gait*Math.sin(a),lift=Math.max(k,0)*.21,
  seat=r.seat,up=r.subphase==='mount'?Math.sin(Math.PI*seat):0,
  hip=[sg*.151,.015,-.009],
  knee=[sg*mix(.175,.203,seat),mix(-.34,-.048,seat)+lift+.15*up,.11+.165*seat+k*.22],
  ankle=[sg*(.224+.19*r.flail),mix(-.70,-.35,seat)+lift+.13*up+.47*r.tuck+.28*r.flail,
   .035+.30*seat+k*.34+.25*r.tuck+sg*.36*r.flail];
 knee[0]+=sg*.14*r.flail;knee[1]+=.24*r.tuck+.15*r.flail;knee[2]+=.24*r.tuck+sg*.16*r.flail;
 tube(m,hip,knee,.126,.104,red,8);
 tube(m,knee,ankle,.104,.074,'#a61e36',8);
 const cuff=knee.map((v,j)=>mix(v,ankle[j],.62));tube(m,cuff,ankle,.099,.078,boot,8);
 const lip=knee.map((v,j)=>mix(v,ankle[j],.74));tube(m,cuff,lip,.104,.102,'#5b4b49',7);
 orb(m,ankle[0],ankle[1]-.014,ankle[2]+.057,.09,.077,.145,boot,8,5);
 box(m,ankle[0],ankle[1]-.071,ankle[2]+.066,.078,.012,.114,'#463b40');
}
export function drawTeam(ctx,project,sim,options={}){
 if(!ctx||!sim||!project)return;
 const phase=sim.phase==='paused'?sim.prevPhase:sim.phase,r=recoveryRiderPose(sim),
  s=num(sim.s,0),x=num(sim.x,0),cart=num(sim.sledX,x),lean=clamp(num(sim.lean,0),-1.38,1.38),
  speed=Math.max(0,sim.speed||0),raw=sim.elapsed||0,time=num(options.clock,raw),
  moving=phase==='race'||phase==='finish'||(phase==='result'&&!!sim.outro)||(r?.subphase==='fall'),
  gallop=(moving?Math.min(1,speed/12):0)*(options.reducedMotion?.55:1),
  yaw=clamp(sim.sledYaw||0,-.99,.99),scrape=num(sim.scrapeAge,99),
  bump=phase==='race'&&scrape>=0&&scrape<.65?(1-scrape/.65)*Math.sin(T*scrape/.75):0,
  side=Math.sign(r?.side||sim.side||lean)||1,
  look=r?r.subphase==='fall'?between(r.progress,.23,.96):r.subphase==='mount'?1-between(r.progress,.37,.97):1:0;
 const sledGround=spatial(s-4.4,cart), sledM=mul(spatial(s-4.4,cart,sim),mat(0,.02+.016*Math.sin(s*2.1)*gallop,0,yaw,-.022*bump,-.055*lean));
 const runner=setup(ctx,project,options.night||0),hitches=[],mouths=[],glows=[];ctx.save();shadow(ctx,project,mul(sledGround,mat(0,0,0,yaw)),.84,1.37,.18);
 for(let di=0;di<2;di++){
  let d=di===0?-1:1,sv=s+(di===0?.06:-.20),deerG=spatial(sv,x+d*.53),deerA=spatial(sv,x+d*.53,sim),f=s*1.30+di*1.4;
  shadow(ctx,project,deerG,.39,.96,.18);
  let lift=.07*Math.pow(.5+.5*Math.cos(f*2),1.5)*gallop;
  let deerM=mul(deerA,mat(0,lift,0,(sim.steer||0)*.07,-.046*Math.sin(f)*gallop,-(sim.steer||0)*.046*gallop,1));
  // Articulated neck + head let both reindeer look over their outside shoulder.
  const wag=look*.03*Math.sin(time*5+di*1.4),neckM=look?mul(deerM,pivot(0,1.12,.27,d*.55*look,-.03*look)):deerM;
  const deerHead=look?mul(neckM,pivot(0,1.55,.48,d*(1.19*look+wag),-.10*look,-d*.08*look)):deerM;
  runner.put(deer.body,deerM);runner.put(deer.neckMesh,neckM);runner.put(deer.headMesh,deerHead);runner.put(noses[di],deerHead);
  for(let end=0;end<2;end++)for(let sg of [-1,1]){
   let front=end===1,z=front?.37:-.44,e=f+(sg>0?.75:0)+(front?0:2.85),
     upperAng=(front?.89:.82)*Math.sin(e)*gallop,lowerAng=(front?.40:-.57)*gallop+(.43*Math.sin(e-1.07))*gallop;
   let upper=mul(deerM,mat(sg*.179,.97,z,0,upperAng)),lower=mul(upper,mat(0,-.39,front?.01:.11,0,lowerAng));
   runner.put(legs[end][0],upper);runner.put(legs[end][1],lower);
  }
  hitches.push(at(deerM,[d*.252,1.1,.23]));mouths.push(at(deerHead,[d*.128,1.62,.685]));glows.push(at(deerHead,[0,1.625,.958]));
 }
 runner.put(sleigh,sledM);runner.put(cargo,mul(sledM,mat(0,.025*Math.abs(lean),0,0,0,-.045*lean)));
 // Hips slide first; the upper body and hat swing still further outward.
 const seatedM=mul(sledM,mat(.19*lean+.06*side*bump,.86+.09*Math.abs(bump),-.13+.02*bump,0,-.065-.12*bump,-.22*lean-.13*side*bump));
 let santaM=seatedM,fallenGround;
 if(r){
  fallenGround=spatial(r.s,r.x);let groundM=mul(fallenGround,mat(0,r.y,0,r.yaw,r.pitch,r.roll));
  if(r.subphase==='fall'&&r.progress<.14){
   const rm=sim.recovery;
   const initial=mul(spatial(num(rm.originS,s-4.4),num(rm.originX,cart)),mat(.19*num(rm.originLean,lean),.88,-.13,num(rm.originYaw,yaw),-.065,-.275*num(rm.originLean,lean)));
   const own=between(r.progress,0,.14);
   santaM=initial.map((v,i)=>mix(v,groundM[i],own));
  }else if(r.subphase==='mount'&&r.progress>.74){
   let done=between(r.progress,.74,1);
   santaM=groundM.map((v,i)=>mix(v,seatedM[i],done));
  }else santaM=groundM;
  if(r.seat<.74)shadow(ctx,project,fallenGround,.35+.26*r.brace,.29+.24*r.brace,.17);
 }
 const bodyLean=r?lean*r.seat:lean;
 let torso=mul(santaM,mat(0,.015,0,-.26*bodyLean,-.08*bump,-.62*bodyLean));
 runner.put(coat,torso);
 if(r&&r.seat<.985){
  const free=mesh();for(let sg of [-1,1])recoveryLeg(free,sg,r);runner.put(free,santaM);
 }else for(let i=0;i<2;i++){
  const sg=i===0?-1:1,foot=mul(santaM,mat(0,0,0,sg*.12*Math.abs(bodyLean),-.26*Math.abs(bump)-.25*Math.max(0,-sg*bodyLean),-.17*bodyLean));runner.put(santaLegs[i],foot);
 }
 const headM=mul(torso,mat(0,.674-.10*(r?.tuck||0),.013,-.40*bodyLean-(Math.sin(time*.9)-.4)*.05+(r?.brace||0)*side*.34,.09*Math.sin(s*1.1)*gallop-.14*bump-.10*(r?.grip||0),-.16*bodyLean));
 runner.put(head,headM);
 const movingMesh=mesh(),lines=mesh();
 for(let i=0;i<2;i++){
  let sg=i===0?-1:1,flare=Math.min(1,Math.abs(bodyLean)),outer=sg*bodyLean>0,on=outer?flare:0,off=!outer?flare:0,
   shoulder=at(torso,[sg*.27,.443,.018]),
   elbow=at(santaM,[sg*(.36+.19*on)+.19*bodyLean,.38+.18*on-.14*off+.09*bump,.13+.16*off]),
   wrist=at(sledM,[sg*(.33+.28*on)+.10*bodyLean,1.16+.24*on-.12*off+.16*bump,.43+.11*off-.33*on]);
  if(r){
   let stride=Math.sin(T*r.progress*4+(sg>0?Math.PI:0))*r.gait,t=r.seat,
       wave=Math.sin(18*r.progress+(sg>0?1.4:0))*r.flail,
       looseElbow=at(santaM,[sg*(.32+.18*r.brace+.11*r.flail-.14*r.tuck),.27+.10*r.brace+.17*r.flail+.12*wave,.07+stride*.23+.14*r.tuck]),
       looseWrist=at(santaM,[sg*(.34+.31*r.brace+.26*r.flail-.24*r.tuck),.15+.24*r.brace+.37*r.flail+.15*wave,.20+stride*.37+.14*r.tuck-.22*wave]),
       grip=at(sledM,[side*.54+(sg===side?0:-side*.29),1.10,-.91+(sg===side?.09:-.11)]);
   looseWrist=looseWrist.map((v,k)=>mix(v,grip[k],r.grip));
   looseElbow=looseElbow.map((v,k)=>mix(v,mix(shoulder[k],looseWrist[k],.56)-.045*(k===1),r.grip));
   elbow=looseElbow.map((v,k)=>mix(v,elbow[k],t));wrist=looseWrist.map((v,k)=>mix(v,wrist[k],t));
  }
  tube(movingMesh,shoulder,elbow,.105,.085,red,7);orb(movingMesh,...elbow,.087,.081,.088,red,7,4);
  tube(movingMesh,elbow,wrist,.087,.059,red,7);const cuff=elbow.map((v,j)=>v*.19+wrist[j]*.81);
  tube(movingMesh,cuff,wrist,.076,.072,cream,7);orb(movingMesh,...wrist,.065,.066,.091,boot,8,4);
  const low=at(sledM,[sg*.48,.75,1.03]);bentRein(lines,hitches[i],low,.14+flare*.08,brass,.020,sg*.02);
  let loose=at(sledM,[sg*.42,.83,.69]),held=r?r.seat:1;
  bentRein(lines,mouths[i],loose.map((v,k)=>mix(v,wrist[k],held)),mix(.34,.21+.10*flare,held),leather,.019,sg*.04);
 }
 if(r&&r.dust>.04&&!options.reducedMotion){
  const powder=mesh(),ground=spatial(r.s-.20,r.x),d=r.dust;
  for(let k=0;k<11;k++){
   let ph=k*2.3999,z=Math.sin(ph)*(.15+.85*d),x=Math.cos(ph)*(.14+.76*d),y=.065+d*(.12+.37*(k%5)/4),sz=.038+.088*d*(k%3+1)/3;
   orb(powder,x,y,z,sz,sz*.79,sz,'#e2eef0',5,3);
  }
  runner.put(powder,ground);
 }
 runner.put(movingMesh,I);runner.put(lines,I);runner.draw();
 if(glows[0])drawBellGlow(ctx,project,glows[0],.15);
 ctx.restore();
 return runner.count;
}
export const modelStats=()=>({deerBodyFaces:deer.body.f.length+deer.neckMesh.f.length+deer.headMesh.f.length,sledFaces:sleigh.f.length,santaFaces:coat.f.length+head.f.length+santaLegs.reduce((n,m)=>n+m.f.length,0),staticVertices:deer.body.v.length+deer.neckMesh.v.length+deer.headMesh.v.length+sleigh.v.length+coat.v.length+head.v.length});
