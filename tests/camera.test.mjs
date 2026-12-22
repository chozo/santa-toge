import test from 'node:test';import assert from 'node:assert/strict';
import{Race}from'../src/sim.mjs';import{makeCamera}from'../src/world.mjs';import{trackPose,TURNS,LENGTH}from'../src/course.mjs';import{lateBrake}from'../tools/qa/pilot.mjs';
import{recoveryRiderPose}from'../src/team.mjs';
import{readdir,readFile,access}from'node:fs/promises';import path from 'node:path';import{fileURLToPath}from'node:url';
test('both reindeer and swinging rider remain on screen throughout a fast clean line at phone and desktop sizes',()=>{
 const r=new Race();r.start();let n=0;
 while(r.phase!=='result'&&n++<5000){r.tick(1/30,lateBrake(r));if(r.phase!=='race')continue;
 for(let [w,h]of [[320,568],[390,780],[667,375],[1440,900]]){
  const c=makeCamera(r,w,h,true);
  for(const [ds,lat,y]of [[0,r.x+.55,1.1],[0,r.x-.55,1.1],[-4.4,r.sledX+.75*r.lean,1.4]]){
   const a=trackPose(r.s+ds),p=c.project(a.x+Math.cos(a.yaw)*lat,a.y+y,a.z-Math.sin(a.yaw)*lat);
   assert.ok(p.visible&&p.x>=0&&p.x<=w&&p.y>=0&&p.y<=h,'offscreen at '+r.s+' '+w+'x'+h);
  }}}
 assert.equal(r.outcome,'clear');assert.equal(r.impacts,0);
});
test('fall, getting up, walking back and remount stay clear of the edge and upper HUD on both sides of the pass',()=>{
 const views=[[320,490],[320,568],[390,844],[667,375],[844,390],[1440,900]],stages=new Set();
 for(const s of [25,...TURNS.flatMap(t=>[t.start,t.apex,t.end]),LENGTH-.001])for(const side of [-1,1])for(const part of ['sled','deer']){
  // Seed exaggerated but on-track collisions to exercise real recovery motion at every curve,
  // not just the easiest straight portion or the first deterministic no-input collision.
  const r=new Race();Object.assign(r,{phase:'race',s,x:side*(part==='sled'?.50:4.08),sledX:side*(part==='sled'?3.90:2.50),sledYaw:-side*.66,lean:side*.82,speed:28});
  r._eject('rail',part,side);
  for(let frame=0;r.phase==='recovery'&&frame<150;frame++,r.tick(1/30)){
   const a=recoveryRiderPose(r);stages.add(a.subphase);
   for(const [w,h] of views){
    const c=makeCamera(r,w,h,!!(frame%2));
    for(const [s,x,y] of [[a.s,a.x,a.y+.92],[a.s-.5,a.x-.57,.09],[a.s-.5,a.x+.57,.09],
     [r.s-5.6,r.sledX-.9,0],[r.s-5.6,r.sledX+.9,0],[r.s-.8,r.x-.98,2.46],[r.s-.8,r.x+.98,2.46]]){
     const p=trackPose(s),q=c.project(p.x+Math.cos(p.yaw)*x,p.y+y,p.z-Math.sin(p.yaw)*x);
     assert.ok(q.visible&&q.x>w*.023&&q.x<w*.978&&q.y>h*.34&&q.y<h*.87,`${a.subphase} @ ${s.toFixed(1)}m, ${w}×${h}: ${q.x},${q.y}`);
    }
   }
  }
  assert.equal(r.phase,'race');
 }
 assert.deepEqual([...stages],['fall','wait','return','mount']);
});
test('paused recovery retains its camera after resize instead of reframing as normal racing',()=>{
 const r=new Race();Object.assign(r,{phase:'race',s:355,x:.7,sledX:-3.8,lean:-.93,speed:29});r._eject('swing','sled',-1);
 while(r.recovery.subphase!=='return')r.tick(1/60);r.tick(.22);
 const look=(r,w,h)=>{const {pos,yaw,pitch,f,cY}=makeCamera(r,w,h);return{pos,yaw,pitch,f,cY};}, before=[[320,568],[667,375]].map(size=>look(r,...size));
 assert.equal(r.pause(),true);assert.equal(r.prevPhase,'recovery');
 assert.deepEqual([[320,568],[667,375]].map(size=>look(r,...size)),before);
});
test('the live runout camera clears the result card and tracks both riders on a continuous course',()=>{
 const poses=[[320,490],[320,568],[390,844],[520,320],[667,375],[844,390],[1440,900]];
 for(const speed of [11.8,29])for(const side of [-1,0,1]){
  const r=new Race();Object.assign(r,{phase:'race',s:LENGTH-.04,speed,x:side*3.75,sledX:side*3.3});
  r.tick(1/120);assert.equal(r.phase,'finish');assert.equal(r.s,LENGTH);
  const atLine=makeCamera(r,390,844,true),oldView=makeCamera({...r,outro:null},390,844,true);
  assert.deepEqual(atLine.pos,oldView.pos);assert.equal(atLine.cX,oldView.cX);assert.equal(atLine.cY,oldView.cY);
  while(r.phase==='finish')r.tick(1/60);
  for(let frame=0;frame<124;frame++,r.tick(.25)){
   const o=r.outro;
   for(const [w,h]of poses){
    const c=makeCamera(r,w,h,true),wide=w>h&&w>=520,
     maxX=wide?w-Math.max(248,Math.min(w*.37,360))-(h<=520?51:27):w-12,
     maxY=wide?h-14:h-(h>=680?165:152);
    for(const [ds,x,y] of [[-.8,o.x-1.15,2.44],[-.8,o.x+1.15,2.44],[-5.6,o.sledX-.91,0],[-5.6,o.sledX+.91,0],[-4.35,o.sledX,2.08]]){
     const a=trackPose(o.s+ds),p=c.project(a.x+Math.cos(a.yaw)*x,a.y+y,a.z-Math.sin(a.yaw)*x);
     assert.ok(p.visible&&p.x>12&&p.x<maxX&&p.y>54&&p.y<maxY,`${w}×${h}, ${o.s.toFixed(1)}m, ${p.x}, ${p.y}`);
    }
   }
  }
  assert.ok(r.outro.s>LENGTH+384);assert.equal(r.s,LENGTH);
  assert.ok(Math.hypot(...makeCamera(r,390,844,true).pos.map((v,i)=>v-atLine.pos[i]))>300);
 }
});
test('production scripts and art references are local assets including in CPU-only mode',async()=>{
 const root=fileURLToPath(new URL('../',import.meta.url));let files=['index.html',...(await readdir(path.join(root,'src'))).filter(f=>/\.(?:mjs|css)$/.test(f)).map(f=>'src/'+f)];
 let count=0;for(let file of files){let body=await readFile(path.join(root,file),'utf8');
 for(let m of body.matchAll(/(?:src=|href=|from\s*|url\(|loadAsset\()\s*['"]?(\.{1,2}\/[\w./-]+\.(?:mjs|webp|css|svg))['"]?/g)){count++;const at=path.join(root,path.dirname(file),m[1]);await access(at).catch(()=>access(path.join(root,'public',m[1])));}
 assert.ok(!/https?:\/\/(?:cdn|unpkg|jsdelivr)/.test(body),'network dependency '+file);
 }assert.ok(count>=10);
});
