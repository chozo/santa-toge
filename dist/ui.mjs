import {Race} from './sim.mjs';
import {LENGTH,turnInfo} from './course.mjs';
import {createWorld} from './world.mjs';
import {TrailAudio} from './audio.mjs';
import {createTitleReplay} from './title-replay.mjs';
const $=id=>document.getElementById(id), race=new Race(), audio=new TrailAudio();
const store={get(k){try{return localStorage.getItem('tonakai-toge.v1.'+k);}catch{return null}},set(k,v){try{localStorage.setItem('tonakai-toge.v1.'+k,String(v));}catch{}}};
const motion=window.matchMedia?.('(prefers-reduced-motion: reduce)');race.reduceMotion=!!motion?.matches;motion?.addEventListener?.('change',e=>race.reduceMotion=e.matches);
const fmt=(seconds)=>{const n=Math.max(0,Math.round((Number(seconds)||0)*100));return Math.floor(n/6000)+':'+String(Math.floor(n/100)%60).padStart(2,'0')+'.'+String(n%100).padStart(2,'0');};
const nbest=Number(store.get('best'));let best=Number.isFinite(nbest)&&nbest>0?nbest:Infinity;const tshow=(id,value)=>{const o=$(id);value=String(value);if(o&&o.textContent!==value)o.textContent=value;},show=(id,on)=>{const o=$(id);if(o)o.hidden=!on;};
const focus=(id)=>{try{$(id)?.focus({preventScroll:true});}catch{}};
const canvas=$('view'),keySet=new Set(),touch=new Map(),held=new Map();let overlay='',helpOrigin='title',sc=null,frame=0,last=0,toastEnd=0,lastCount=-1,finished=false,thumb=null,ejectCause='swing';
const replay=createTitleReplay($('titleReplay'),$('replayShade'),$('replayToggle'),createWorld,{motion,isVisible:()=>overlay==='title'&&!document.hidden});
const ico=id=>'<svg aria-hidden="true"><use href="#i-'+id+'"></use></svg>';
function sounds(){for(const b of document.querySelectorAll('.sound')){b.innerHTML=ico(audio.muted?'mute':'sound');b.setAttribute('aria-label',audio.muted?'音をオンにする':'音をオフにする');b.setAttribute('aria-pressed',String(!audio.muted));}tshow('pauseSound','音：'+(audio.muted?'オフ':'オン'));}
audio.muted=store.get('muted')==='1';sounds();audio.setVisible(!document.hidden);function flipSound(){audio.setMuted(!audio.muted);store.set('muted',audio.muted?'1':'0');sounds();}for(const b of document.querySelectorAll('.sound,.soundText'))b.addEventListener('click',flipSound);
function bestTitle(){tshow('best',Number.isFinite(best)?fmt(best):'--:--.--');}bestTitle();tshow('courseKm',(LENGTH/1000).toFixed(2));
function controls(){let h=(keySet.has('right')?1:0)-(keySet.has('left')?1:0),q=0;for(let a of held.values())if(a==='right')q++;else if(a==='left')q--;let lr=q+h;let b=keySet.has('brake')||[...held.values()].includes('brake');return{steer:Math.max(-1,Math.min(1,lr+(touch.get(thumb)?.v||0))),brake:b?1:0};}
function pressVisual(){const a=controls();$('left').classList.toggle('isDown',a.steer<-.08);$('right').classList.toggle('isDown',a.steer>.08);$('brake').classList.toggle('isDown',!!a.brake);}
function clearInput(){keySet.clear();held.clear();touch.clear();thumb=null;pressVisual();}
const canDrive=()=>!overlay&&['race','countdown'].includes(race.phase);
const isOutro=()=>race.phase==='finish'||race.phase==='result';
function capture(el,id){try{el.setPointerCapture(id);}catch{}}
for(const k of ['left','right','brake']){const el=$(k);el.addEventListener('pointerdown',e=>{if(!canDrive()||e.button>0)return;e.preventDefault();audio.unlock();capture(el,e.pointerId);held.set(e.pointerId,k);pressVisual();});
 const end=e=>{if(held.delete(e.pointerId))pressVisual();};for(const name of ['pointerup','pointercancel','lostpointercapture'])el.addEventListener(name,end);el.addEventListener('contextmenu',e=>e.preventDefault());}
canvas.addEventListener('pointerdown',e=>{if(!canDrive()||e.button>0||thumb!==null)return;e.preventDefault();audio.unlock();capture(canvas,e.pointerId);thumb=e.pointerId;touch.set(thumb,{start:e.clientX,v:0});pressVisual();});canvas.addEventListener('pointermove',e=>{let a=touch.get(e.pointerId);if(!a)return;let range=Math.min(95,Math.max(48,canvas.getBoundingClientRect().width*.14));a.v=Math.min(1,Math.max(-1,(e.clientX-a.start)/range));pressVisual();});
for(const event of ['pointerup','lostpointercapture','pointercancel'])canvas.addEventListener(event,e=>{if(touch.delete(e.pointerId)){thumb=null;pressVisual();}});
function keyDir(e){switch(e.code||e.key){case 'ArrowLeft':case 'KeyA':case 'a':return 'left';case 'ArrowRight':case 'KeyD':case 'd':return 'right';case 'Space':case 'ArrowDown':case 'KeyS':case ' ':return 'brake';default:return '';}}
window.addEventListener('keydown',e=>{if(e.altKey||e.metaKey||e.ctrlKey)return;if(e.key==='Escape'){if(e.repeat)return;if(overlay==='help')closeHelp();else if(overlay==='paused')resume();else if(!overlay)pause();return;}
 let k=keyDir(e);if(!k)return;if(!canDrive()){if(!overlay&&race.phase==='recovery')e.preventDefault();return;}e.preventDefault();if(e.repeat&&!keySet.has(k))return;keySet.add(k);pressVisual();});
window.addEventListener('keyup',e=>{let k=keyDir(e);if(k&&keySet.delete(k)){e.preventDefault();pressVisual();}});
function tell(k,sub='',bad=false,life=1.2){show('feedback',true);tshow('feedbackMain',k);tshow('feedbackSub',sub);$('feedback').classList.toggle('bad',bad);toastEnd=race.clock+life;tshow('announcer',k+' '+sub);}
function dismissFeedback(){show('feedback',false);toastEnd=0;}
function stopLoop(){if(frame)cancelAnimationFrame(frame);frame=0;last=0;}
function start(){replay.stop();stopLoop();clearInput();overlay='';show('title',false);show('result',false);show('help',false);show('pausePanel',false);show('stage',true);dismissFeedback();finished=false;lastCount=-1;ejectCause='swing';audio.startRace();race.start();if(!sc)sc=createWorld(canvas);sc.resize?.();focus('view');paintUI();sc.draw(race,0);next();}
function title(){stopLoop();race.reset?.();overlay='title';clearInput();audio.endRace();show('title',true);show('stage',false);show('help',false);show('result',false);show('pausePanel',false);bestTitle();focus('start');replay.sync();}
function openHelp(origin){replay.stop();helpOrigin=origin;overlay='help';show('pausePanel',false);show('help',true);focus('closeHelp');}function closeHelp(){show('help',false);if(helpOrigin==='paused'){overlay='paused';show('pausePanel',true);focus('pauseHelp');}else{overlay='title';focus('how');replay.sync();}}
function pause(){if(overlay||isOutro()||!race.pause())return;stopLoop();overlay='paused';clearInput();audio.quiet();show('pausePanel',true);focus('resume');}
function resume(){if(!race.resume())return;audio.unlock();clearInput();overlay='';show('pausePanel',false);last=0;focus('view');next();}
function result(){if(finished)return;finished=true;overlay='result';clearInput();audio.endRace();const pb=race.elapsed<best;if(pb){best=race.elapsed;store.set('best',best);}bestTitle();tshow('finalTime',fmt(race.elapsed));tshow('endHint',pb?'自己ベスト更新！':'自己ベスト '+fmt(best));tshow('topSpeed',Math.round(race.peakSpeed*3.6));tshow('catchSum',race.catches);tshow('hitSum',race.impacts);tshow('fallSum',race.ejections);dismissFeedback();paintUI();show('result',true);focus('resultTitle');}
function recoveryCopy(subphase){switch(subphase){case 'wait':return ['トナカイが待っている','ソリが止まった'];case 'return':return ['サンタがソリへ','雪を払って戻ってくる'];case 'mount':return ['サンタが乗り直す','まもなく発進'];default:return ['サンタ落下！',ejectCause==='rail'?'ガードレールに当たった':'ソリの横振れで飛ばされた'];}}
function announceRecovery(subphase){tshow('announcer',recoveryCopy(subphase).join('。'));}
function evt(e){audio.event(e.type);switch(e.type){case 'start':tshow('announcer','スタート');break;case 'scrape':if(race.phase==='race')tell('ガリッ！',e.part==='sled'?'ソリがレールに接触・減速':'トナカイがレールに接触・減速',true,1.05);break;case 'eject':ejectCause=e.cause;clearInput();dismissFeedback();announceRecovery('fall');break;case 'wait':case 'return':case 'mount':announceRecovery(e.type);break;case 'recover':tell('再発進！','サンタがソリに戻った',false,.95);break;case 'catch':tell('スイングキャッチ！','ソリの振れを収めた　×'+race.catches,false,1.3);break;case 'finish':clearInput();tell('フィニッシュ！','計測タイム　'+fmt(race.elapsed),false,1.5);break;case 'result':result();break;}}
function paintUI(){tshow('timer',fmt(race.elapsed));tshow('speed',Math.round(race.speed*3.6));tshow('dist',Math.floor(race.s)+' m');$('progress').style.transform='scaleX('+Math.min(1,race.s/LENGTH)+')';let q=turnInfo(race.s),look=q.distance<150||q.active;const dir=q.direction||0;const name=dir>0?'右':dir<0?'左':'';const danger=q.severity>=3?'急':'';
 tshow('paceArrow',look?(dir>0?'↱':dir<0?'↰':'↑'):'↑');tshow('paceTitle',look&&dir?(q.severity>=3?name+'ヘアピン':name+'カーブ'):'ストレート');tshow('paceSub',look&&dir?(q.active?'旋回中':Math.ceil(q.distance/5)*5+' m先'):(dir?'次のカーブまで '+Math.ceil(q.distance/10)*10+' m':'麓の街へ'));$('paceNote').classList.toggle('danger',!!danger&&look);$('sway').style.left=(50+Math.max(-1,Math.min(1,race.slide/4))*47)+'%';
 const count=race.phase==='countdown'?Math.max(1,Math.ceil(race.countdown)):0,go=race.phase==='race'&&race.rideTime<.62;
 if(count!==lastCount){if(count)audio.event('count');lastCount=count;}show('goSignal',!!count||go);if(count||go)tshow('goSignal',go?'GO':count);$('goSignal').classList.toggle('go',go);
 const recovering=race.phase==='recovery',done=isOutro();show('recovery',recovering);$('controls').classList.toggle('recovering',recovering);$('stage').classList.toggle('recovering',recovering);$('stage').classList.toggle('hasFinished',done);for(const k of ['left','right','brake'])$(k).disabled=recovering||done;for(const k of ['chrono','speedMeter','pause','paceNote','sideMeter','controls','driveKeys'])show(k,!done);tshow('courseLabel',done?'ノエルの街':'雪上ダウンヒル');
 if(recovering){const [main,sub]=recoveryCopy(race.recovery?.subphase);tshow('recoveryMain',main);tshow('recoverySub',sub);}
 if(toastEnd&&race.clock>=toastEnd)dismissFeedback();show('tutorial',!toastEnd&&(race.phase==='countdown'||race.phase==='race'&&race.rideTime<5.3));}
const canAnimate=()=>!document.hidden&&(!overlay||overlay==='result')&&race.phase!=='ready';
function loop(t){frame=0;if(!canAnimate())return;const dt=last?Math.min(.12,Math.max(0,(t-last)/1000)):1/60;last=t;race.tick(dt,canDrive()?controls():{});for(let e of race.events())evt(e);audio.update(dt,race);if(sc)sc.draw(race,dt);if(!finished)paintUI();next();}
function next(){if(!frame&&canAnimate())frame=requestAnimationFrame(loop);}
function layout(){if(sc&&!$('stage').hidden&&!document.hidden){sc.resize?.();if(canAnimate())next();else sc.draw(race,0);}}
window.addEventListener('resize',()=>{layout();replay.paint();});window.addEventListener('blur',()=>{if(!overlay&&!isOutro())pause();clearInput();});document.addEventListener('visibilitychange',()=>{audio.setVisible(!document.hidden);if(document.hidden){replay.stop();if(!overlay&&!isOutro())pause();else stopLoop();}else{layout();replay.sync();}});
$('start').addEventListener('click',start);$('again').addEventListener('click',start);$('back').addEventListener('click',title);$('exit').addEventListener('click',title);$('how').addEventListener('click',()=>openHelp('title'));$('pauseHelp').addEventListener('click',()=>openHelp('paused'));$('closeHelp').addEventListener('click',closeHelp);$('pause').addEventListener('click',pause);$('resume').addEventListener('click',resume);overlay='title';replay.sync();
