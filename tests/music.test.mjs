import assert from 'node:assert/strict';
import test from 'node:test';
import {stat,readFile} from 'node:fs/promises';
import {RaceMusic,LOOP_SECONDS,MUSIC_URL} from '../dist/music.mjs';
import {TrailAudio} from '../dist/audio.mjs';
function rig(){
 const starts=[],stops=[],gains=[],sources=[];
 const ctx={currentTime:2,state:'running',createGain(){
   const values=[],g={connect(){},disconnect(){},values,gain:{cancelScheduledValues(){},setValueAtTime(v){values.push(v)},setTargetAtTime(v){values.push(v)}}};gains.push(g);return g;
 },createBufferSource(){
    const s={connect(){},disconnect(){},start(t,p){starts.push({s,t,p});},stop(t){stops.push({s,t});}};sources.push(s);return s;
 },decodeAudioData(bytes,ok){assert.ok(bytes.byteLength);queueMicrotask(()=>ok({duration:48.006}));}};
 return {ctx,dest:{},starts,stops,gains,sources};
}
test('the bundled original music exists locally as MP3 and no remote URL is required',async()=>{
 assert.equal(MUSIC_URL.protocol,'file:');assert.equal(LOOP_SECONDS,48);
 const size=(await stat(MUSIC_URL)).size;assert.ok(size>200000&&size<1300000);
 const b=await readFile(MUSIC_URL);assert.ok(b.includes(Buffer.from('Redline Below Zero')));assert.ok(b.subarray(0,4).toString().startsWith('ID3'));
});
test('late single decode obeys pause, true gapless repeat uses musical length, retry reuses buffer',async()=>{
 const fetchOld=globalThis.fetch,{ctx,dest,starts,stops,gains}=rig(),t=new RaceMusic();
 let n=0,resolve;globalThis.fetch=()=>{n++;return new Promise(ok=>resolve=ok)};
 try{
  t.prepare(ctx,dest);t.prepare(ctx,dest);t.modeTo('race');await Promise.resolve();assert.equal(n,1);
  t.modeTo('off');resolve({ok:true,arrayBuffer:async()=>new ArrayBuffer(256)});await t.load;assert.equal(starts.length,0);
  t.modeTo('race');assert.equal(starts.length,1);assert.equal(starts[0].p,0);assert.equal(starts[0].s.loop,true);assert.equal(starts[0].s.loopEnd,48);
  ctx.currentTime+=50.25;t.modeTo('off');assert.equal(stops.length,1);ctx.currentTime+=12;t.modeTo('race');assert.equal(starts[1].p,2.25);
  t.modeTo('recovery');assert.equal(starts.length,2);assert.ok(gains.at(-1).values.at(-1)<gains.at(-1).values.at(-2));
  ctx.currentTime+=3;t.modeTo('race');assert.equal(starts.length,2);t.setEnabled(false);assert.equal(stops.length,2);
  t.setEnabled(true);assert.equal(starts.length,3);assert.equal(starts.at(-1).p,5.25);
  t.reset();t.prepare(ctx,dest);t.modeTo('race');assert.equal(n,1);assert.equal(starts.at(-1).p,0);
 }finally{globalThis.fetch=fetchOld;}
});
test('an unavailable track is silent, is not fetched each frame and can be retried next race',async()=>{
 const old=globalThis.fetch,{ctx,dest,starts}=rig(),t=new RaceMusic();let n=0;
 globalThis.fetch=async()=>{n++;return{ok:false}};
 try{t.prepare(ctx,dest);await t.load;t.modeTo('race');for(let i=0;i<100;i++)t.prepare(ctx,dest);
  assert.equal(n,1);assert.equal(starts.length,0);t.reset();t.prepare(ctx,dest);await t.load;assert.equal(n,2);
 }finally{globalThis.fetch=old;}
});
test('race audio transport starts on GO, ducks on ejection, stops on result, retry and background',()=>{
 const a=new TrailAudio(),{ctx,dest,starts,stops,gains}=rig();a.music.context=ctx;a.music.output=dest;a.music.buffer={duration:48};a.startRace();
 const tick=phase=>a.update(1/60,{phase,speed:20});
 tick('countdown');assert.equal(starts.length,0);
 tick('race');tick('race');assert.equal(starts.length,1);
 tick('recovery');const quiet=gains.at(-1).values.at(-1);tick('race');assert.ok(gains.at(-1).values.at(-1)>quiet);
 a.quiet();ctx.currentTime+=8;assert.equal(stops.length,1);tick('race');assert.equal(starts.length,2);
 a.setVisible(false);tick('race');assert.equal(stops.length,2);assert.equal(starts.length,2);
 a.setVisible(true);tick('finish');tick('result');assert.equal(a.music.source,null);a.endRace();
 a.startRace();tick('countdown');tick('race');assert.equal(starts.at(-1).p,0);a.endRace();assert.equal(a.music.source,null);
});
