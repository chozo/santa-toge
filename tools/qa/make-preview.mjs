import {fileURLToPath} from 'node:url';
import {readFile,writeFile,unlink} from 'node:fs/promises';
const file=new URL('../../qa-local-run.html',import.meta.url);
if(process.argv.includes('--clean')){await unlink(file).catch(()=>{});console.log('Preview-only driver removed.');}else{
const [index,entry]=await Promise.all(['index.html','src/ui.mjs'].map(n=>readFile(new URL(n,file),'utf8')));
const match='race.start();',scriptTag='<script type="module" src="./src/ui.mjs"></script>';
if(!entry.includes(match)||!index.includes(scriptTag))throw new Error('Preview seed needs updating to match the public entry');
// Copy the real page and controller into one temporary test document. Only the first
// start is seeded near the goal; production has no test switches or exported race state.
const quickEntry=entry.replaceAll("from './","from './src/").replace("PREFIX='tonakai-toge.'","PREFIX='tonakai-toge.local-test.'")
 .replace(match,match+`if(__seed){__seed=false;Object.assign(race,{phase:'race',s:LENGTH-42,speed:23,x:.12,sledX:-.44,rideTime:66.8,elapsed:66.8,peakSpeed:27.5});}`)
 +`\nlet __seed=true;window.__finishSample=()=>({renderS:race.outro?.s,dist:race.s,time:race.elapsed,phase:race.phase});`;
const quickPage=JSON.stringify(index.replace(scriptTag,`<script type="module">${quickEntry}</script>`)).replace(/</g,'\\u003c');
await writeFile(file,`<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>サンタクロース峠・端末幅の操作試走</title><style>body{margin:0;background:#101c26;color:white;font:14px system-ui;display:flex;gap:12px}iframe{width:min(390px,73vw);height:min(780px,93vh);border:0}button{display:block;padding:10px 15px;margin:9px 0}aside{max-width:230px}p{line-height:1.6}</style><iframe title="実際のレース入口" src="./index.html" id="f"></iframe><aside><h3>公開外の操作チェック</h3><button data-test="finish">結果演出：ゴール手前から</button><button data-test="free">手動レース</button><button data-test="safe">初見：0.9秒遅れの最初のS字</button><button data-test="drive">実操作：全コースの試走</button><button data-test="touch">軽い接触：左手綱を短く保持</button><button data-test="idle">無操作：何度落ちてもゴール</button><p id="status">実画面のステア・ブレーキに指で入力します。</p><p id="eventLog" style="white-space:pre-line;font-size:12px"></p></aside>
<script type=module>
import{Race}from'./src/sim.mjs';import{turnInfo}from'./src/course.mjs';
const f=document.querySelector('#f'),state=document.querySelector('#status'), log=document.querySelector('#eventLog');let frame=0,gen=0;
for(let b of document.querySelectorAll('[data-test]'))b.onclick=()=>restart(b.dataset.test);
const quickPage=${quickPage};
async function restart(mode){const id=++gen;cancelAnimationFrame(frame);state.textContent='読み込み中';log.textContent='';const loaded=new Promise(res=>f.onload=res);
 if(mode==='finish')f.srcdoc=quickPage.replace('<head>','<head><base href="'+new URL('./',location.href).href+'">');else{f.src='./index.html?q='+Date.now();f.removeAttribute('srcdoc');}
 await loaded;if(id!==gen)return;
 const w=f.contentWindow,d=f.contentDocument,ptr=['left','right','brake'],held=[false,false,false],set=(i,on)=>{if(held[i]===on)return;d.getElementById(ptr[i]).dispatchEvent(new w.PointerEvent(on?'pointerdown':'pointerup',{pointerId:8+i,button:0,pointerType:'touch',bubbles:true,cancelable:true,isPrimary:i===0}));held[i]=on;};
 w.focus();d.querySelector('#start').focus();d.querySelector('#start').click();let autoResumes=0;let pred=new Race();pred.start();while(pred.phase==='countdown')pred.tick(1/120);
 let action={steer:0,brake:0}, prev=0,armed=-1,armTime=0,done=false,updates=0,lastEvent="",events=[];
 const loop=()=>{if(id!==gen)return;const time=d.querySelector('#timer').textContent,v=time.split(':'),t=Number(v[0])*60+Number(v[1]),dist=parseInt(d.querySelector('#dist').textContent)||0, speed=+d.querySelector('#speed').textContent;
 if(!d.querySelector('#result').hidden){state.textContent='実画面：'+d.querySelector('#resultTitle').textContent+'／'+d.querySelector('#finalTime').textContent+'／キャッチ '+d.querySelector('#catchSum').textContent+'／接触 '+d.querySelector('#hitSum').textContent+'／落下 '+d.querySelector('#fallSum').textContent;
  if(mode==='finish'){const o=w.__finishSample?.();if(o?.renderS)log.textContent='記録距離 '+o.dist+' m ／ 背景の位置 '+o.renderS.toFixed(1)+' m';frame=requestAnimationFrame(loop);}return;}
 if(!d.querySelector('#pausePanel').hidden){state.textContent='一時停止／'+dist+' m';if(t===0 && autoResumes<2){autoResumes++;w.focus();d.querySelector('#resume').click();}frame=requestAnimationFrame(loop);return;}
 const visibleEvent=!d.querySelector('#recovery').hidden?d.querySelector('#recoveryMain').textContent:!d.querySelector('#feedback').hidden?d.querySelector('#feedbackMain').textContent:'';
 if(visibleEvent&&visibleEvent!==lastEvent){events.unshift(visibleEvent+' '+time+'／'+dist+'m／'+speed+'km/h');events.length=Math.min(events.length,12);log.textContent=events.join(String.fromCharCode(10));}
 lastEvent=visibleEvent;
 if(mode==='touch'){set(0,t<1.25);if(dist>=48){set(0,false);d.querySelector('#pause').click();state.textContent='軽接触後も継続：'+time+'／'+dist+' m／'+speed+' km/h';return;}}
 if(t>0&&mode==='safe'){const n=turnInfo(dist);if(n.index!==armed&&n.distance<=30){armed=n.index;armTime=t;}const a=armed===n.index?t-armTime:-999,st=a>=.9&&a<1.35?n.direction:0,br=a>=.9&&(!n.active||dist<n.end-12);set(0,st<0);set(1,st>0);set(2,br);if(dist>=274&&!done){done=true;set(0,false);set(1,false);set(2,false);d.querySelector('#pause').click();state.textContent='S字通過：実画面 '+time+'／'+dist+' m／'+speed+' km/h';return;}}
 if(t>0&&mode==='drive'){
 const delta=t-prev;if(delta>0&&delta<.3)pred.tick(delta,action);prev=t;
 // Input-replay prediction is a separate measurement clock and is never attached to the game model.
 const n=turnInfo(dist+12), goal=n.active?n.direction*1.45:0;
 const dir=Math.sign(goal-pred.x-pred.vx*.37),err=Math.abs(goal-pred.x-pred.vx*.37);
 const brake=n.active&&speed>(n.severity>=3?75:84),st=err>.35?dir:0;
 action={steer:st,brake:+brake};set(0,st<0);set(1,st>0);set(2,brake);
 }
 if(++updates%12===0)state.textContent='走行中：'+time+'／'+dist+' m／'+speed+' km/h';frame=requestAnimationFrame(loop);};frame=requestAnimationFrame(loop);
}</script></html>`);
console.log(fileURLToPath(file));}
