import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const path=(f)=>new URL('../src/'+f,import.meta.url).href;
const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
const original=await readFile(new URL(path('ui.mjs')),'utf8');
class Element{
 constructor(){this.handlers={};this.hidden=false;this.textContent='';this.attrs={};this.style={};const set=new Set();this.classList={contains:a=>set.has(a),toggle:(a,v)=>v?set.add(a):set.delete(a)};}
 addEventListener(k,f){(this.handlers[k]??=[]).push(f);}
 fire(k,init={}){for(const fn of this.handlers[k]||[])fn({type:k,preventDefault(){},...init});}
 setAttribute(k,v){this.attrs[k]=v;} focus(){} setPointerCapture(){} getBoundingClientRect(){return{width:390,height:780};}
}
test('real entry UI: driving, Santa recovery and the live course behind fixed results',async()=>{
 const nodes=Object.fromEntries([...html.matchAll(/\sid="([^"]+)"/g)].map(m=>[m[1],new Element()]));
 for(const a of ['result','help','pausePanel','stage','feedback','goSignal','recovery'])nodes[a].hidden=true;
 const sound=new Element(),doc=new Element(),win=new Element(),mem=new Map(),q=new Map();let seq=0,now=0,observed=null,drawCount=0,lastDrawS=null,bestWrites=0,titleDrawsNow=0,titleS=null;
 doc.getElementById=k=>nodes[k]||null;doc.querySelectorAll=k=>k==='.sound'?[sound]:[sound,nodes.pauseSound];win.matchMedia=()=>({matches:false,addEventListener(){}});doc.hidden=false;
 const keys=['window','document','localStorage','requestAnimationFrame','cancelAnimationFrame','__testSceneInject'];
 const before=Object.fromEntries(keys.map(k=>[k,globalThis[k]]));
 try{
 Object.assign(globalThis,{document:doc,window:win,localStorage:{getItem:k=>mem.get(k)||null,setItem:(k,v)=>{mem.set(k,v);if(k.endsWith('.best'))bestWrites++;}},requestAnimationFrame:f=>{q.set(++seq,f);return seq;},cancelAnimationFrame:id=>q.delete(id),__testSceneInject:canvas=>({draw:r=>{if(canvas===nodes.titleReplay){titleDrawsNow++;titleS=r.s;return;}observed=r;drawCount++;lastDrawS=r.outro?.s??r.s;},resize(){}})});
 const src=original.replace("import {createWorld} from './world.mjs';","const createWorld = globalThis.__testSceneInject;").replaceAll("'./sim.mjs'","'"+path('sim.mjs')+"'").replaceAll("'./course.mjs'","'"+path('course.mjs')+"'").replaceAll("'./audio.mjs'","'"+path('audio.mjs')+"'").replaceAll("'./title-replay.mjs'","'"+path('title-replay.mjs')+"'");
 await import('data:text/javascript;base64,'+Buffer.from(src).toString('base64'));
 function frames(n){for(let i=0;i<n;i++){now+=1000/60;let pending=[...q];q.clear();for(const [,f] of pending)f(now);}}
 const click=k=>nodes[k].fire('click'),down=(k,id)=>nodes[k].fire('pointerdown',{button:0,pointerId:id,clientX:9});
 assert.match(nodes.courseKm.textContent,/^1\./);
 const firstTitleS=titleS;frames(48);assert(titleS>firstTitleS);assert.equal(bestWrites,0);
 click('replayToggle');const frozenTitleS=titleS;assert.match(nodes.replayToggle.attrs['aria-label'],/映像を再生/);frames(48);assert.equal(titleS,frozenTitleS);
 click('replayToggle');frames(30);assert(titleS>frozenTitleS);
 click('how');assert.equal(nodes.help.hidden,false);assert.equal(q.size,0);click('closeHelp');assert.equal(nodes.help.hidden,true);assert.equal(q.size,1);
 sound.fire('click');assert.equal(mem.get('tonakai-toge.v1.muted'),'1');click('start');assert.equal(nodes.stage.hidden,false);assert.equal(observed.phase,'countdown');frames(195);assert.equal(observed.phase,'race');
 down('right',1);down('brake',2);frames(16);assert(observed.steer>.5);assert(observed.brake>.5);assert(nodes.right.classList.contains('isDown'));nodes.right.fire('pointercancel',{pointerId:1});assert(!nodes.right.classList.contains('isDown'));nodes.brake.fire('lostpointercapture',{pointerId:2});
 down('view',3);nodes.view.fire('pointermove',{pointerId:3,clientX:-70});frames(10);assert(observed.steer<0);nodes.view.fire('pointerup',{pointerId:3});
 win.fire('keydown',{key:'ArrowRight',code:'ArrowRight'});frames(10);assert(observed.steer>0);win.fire('keyup',{key:'ArrowRight',code:'ArrowRight'});
 click('pause');let t=nodes.timer.textContent;frames(120);assert.equal(nodes.timer.textContent,t);assert.equal(observed.phase,'paused');click('pauseHelp');assert(!nodes.help.hidden);click('closeHelp');assert(!nodes.pausePanel.hidden);click('resume');assert(nodes.pausePanel.hidden);frames(5);
 doc.hidden=true;doc.fire('visibilitychange');assert.equal(observed.phase,'paused');doc.hidden=false;click('resume');
 const restart=()=>{click('pause');click('exit');click('start');frames(195);};
 restart();down('left',8);down('brake',9);
 for(let i=0;i<130&&nodes.feedbackMain.textContent!=='ガリッ！';i++)frames(1);
 assert.equal(nodes.feedbackMain.textContent,'ガリッ！');assert.match(nodes.feedbackSub.textContent,/レールに接触・減速/);assert.equal(observed.phase,'race');assert.equal(observed.ejections,0);assert(nodes.recovery.hidden&&nodes.result.hidden);
 nodes.left.fire('pointerup',{pointerId:8});nodes.brake.fire('pointerup',{pointerId:9});
 restart();for(let i=0;i<1250&&observed.phase!=='recovery';i++)frames(1);
 assert.equal(observed.phase,'recovery');assert.equal(observed.recovery.subphase,'fall');assert.equal(observed.ejections,1);
 assert.equal(nodes.recoveryMain.textContent,'サンタ落下！');assert(!nodes.recovery.hidden);assert(nodes.result.hidden);assert(nodes.left.disabled&&nodes.right.disabled&&nodes.brake.disabled);assert(nodes.controls.classList.contains('recovering'));
 let fallClock=observed.elapsed,stages=new Set([nodes.recoveryMain.textContent]);
 win.fire('keydown',{key:'ArrowRight',code:'ArrowRight'});down('brake',10);frames(15);
 assert(!nodes.right.classList.contains('isDown'));assert(!nodes.brake.classList.contains('isDown'));
 for(let i=0;i<105&&observed.recovery?.subphase!=='wait';i++)frames(1);
 assert.equal(observed.recovery.subphase,'wait');assert.match(nodes.announcer.textContent,/トナカイが待っている/);
 const waitClock=observed.elapsed;stages.add(nodes.recoveryMain.textContent);click('pause');frames(180);assert.equal(observed.elapsed,waitClock);assert.equal(observed.phase,'paused');click('resume');
 for(let i=0;i<320&&observed.phase==='recovery';i++){frames(1);if(!nodes.recovery.hidden)stages.add(nodes.recoveryMain.textContent);}
 assert.deepEqual([...stages],['サンタ落下！','トナカイが待っている','サンタがソリへ','サンタが乗り直す']);
 assert.equal(observed.phase,'race');assert(observed.elapsed-fallClock>3.4);assert.equal(nodes.feedbackMain.textContent,'再発進！');assert(nodes.recovery.hidden&&nodes.result.hidden);assert(!nodes.left.disabled&&!nodes.right.disabled&&!nodes.brake.disabled);
 win.fire('keydown',{key:'ArrowRight',code:'ArrowRight',repeat:true});frames(5);assert.equal(observed.steer,0);
 win.fire('keyup',{key:'ArrowRight',code:'ArrowRight'});win.fire('keydown',{key:'ArrowRight',code:'ArrowRight'});frames(6);assert(observed.steer>0);win.fire('keyup',{key:'ArrowRight',code:'ArrowRight'});
 for(let i=0;i<14000&&observed.phase!=='finish';i++){frames(1);if(observed.phase==='recovery')assert(nodes.result.hidden);}
 assert.equal(observed.phase,'finish');assert(nodes.result.hidden);assert.equal(nodes.feedbackMain.textContent,'フィニッシュ！');assert(nodes.controls.hidden&&nodes.pause.hidden);assert.equal(nodes.dist.textContent,'1640 m');assert.equal(nodes.progress.style.transform,'scaleX(1)');assert.equal(nodes.courseLabel.textContent,'ノエルの街');
 const line=lastDrawS,goalMetrics=()=>[observed.s,observed.elapsed,observed.speed,observed.peakSpeed,observed.impacts,observed.ejections,observed.catches],goal=goalMetrics();
 frames(18);assert(nodes.result.hidden);assert(lastDrawS>line+1);assert.deepEqual(goalMetrics(),goal);
 frames(62);
 assert.equal(observed.outcome,'clear');assert(observed.ejections>=3);assert(!nodes.result.hidden);
 assert.match(html,/<section id="result" class="resultDock"/);assert(!nodes.stage.hidden);assert(nodes.chrono.hidden&&nodes.speedMeter.hidden&&nodes.paceNote.hidden);
 assert.equal(nodes.hitSum.textContent,String(observed.impacts));assert.equal(nodes.fallSum.textContent,String(observed.ejections));assert.equal(+mem.get('tonakai-toge.v2.best'),observed.elapsed);assert.equal(bestWrites,1);
 const resultText=()=>[nodes.finalTime.textContent,nodes.topSpeed.textContent,nodes.catchSum.textContent,nodes.hitSum.textContent,nodes.fallSum.textContent,nodes.dist.textContent],textAtResult=resultText(),resultS=lastDrawS,resultDraws=drawCount;
 frames(180);assert(lastDrawS>resultS+30);assert.equal(drawCount,resultDraws+180);assert.deepEqual(resultText(),textAtResult);assert.deepEqual(goalMetrics(),goal);
 const previousDraws=drawCount,pausedOutroS=lastDrawS;doc.hidden=true;doc.fire('visibilitychange');assert.equal(q.size,0);frames(2400);assert.equal(lastDrawS,pausedOutroS);assert.equal(drawCount,previousDraws);assert(nodes.pausePanel.hidden);
 doc.hidden=false;doc.fire('visibilitychange');assert.equal(q.size,1);frames(1);assert(lastDrawS>pausedOutroS&&lastDrawS<pausedOutroS+.8);assert.equal(drawCount,previousDraws+1);assert.deepEqual(resultText(),textAtResult);assert.equal(bestWrites,1);
 win.fire('blur');frames(1);assert(nodes.pausePanel.hidden);assert.equal(observed.phase,'result');
 click('again');assert(nodes.result.hidden&&nodes.recovery.hidden);assert.equal(observed.impacts,0);assert.equal(observed.ejections,0);assert.equal(nodes.timer.textContent,'0:00.00');
 assert.equal(q.size,1);assert.equal(observed.outro,null);assert(!nodes.controls.hidden&&!nodes.chrono.hidden);assert.equal(nodes.courseLabel.textContent,'雪上ダウンヒル');
 frames(185);observed.s=1639;frames(75);assert.equal(observed.phase,'result');assert.equal(q.size,1);
 click('back');assert(nodes.stage.hidden&&nodes.result.hidden&&!nodes.title.hidden);assert.equal(q.size,1);const raceDraws=drawCount,titleCount=titleDrawsNow;frames(120);assert.equal(drawCount,raceDraws);assert(titleDrawsNow>titleCount);doc.hidden=true;doc.fire('visibilitychange');assert.equal(q.size,0);
 }finally{for(const k of keys)before[k]===undefined?delete globalThis[k]:globalThis[k]=before[k];}
});
