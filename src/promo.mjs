// 告知動画の撮影用の入口（window.__game）。?promo のときだけ ui.mjs が読み込む。遊び方と見た目は変えない。
// 使い方は tools/promo/scenario.js を参照。
import {TrailAudio} from './audio.mjs';

export function install(ui){
 const {race,audio}=ui,events=[],calls=[],THUMB='promo',HANDS={brake:'promo-brake',boost:'promo-boost'};
 let recording=false,offline=null;
 ui.listen(e=>events.push({...e}));
 // 録音中は鳴らさず、呼び出しだけを記録する。風や蹄の音は状態で決まるので、必要な値を写しておく。
 const live={event:audio.event.bind(audio),update:audio.update.bind(audio),unlock:audio.unlock.bind(audio)};
 const heard=r=>({phase:r.phase,speed:r.speed,air:r.air,boostT:r.boostT,slide:r.slide,brake:r.brake,recovery:r.recovery&&{subphase:r.recovery.subphase}});
 audio.event=k=>recording?calls.push({name:'event',args:[k]}):live.event(k);
 audio.update=(dt,r)=>recording?calls.push({name:'update',args:[dt,heard(r)]}):live.update(dt,r);
 audio.unlock=()=>{if(!recording)live.unlock();};
 const api={
  manual:ui.setManual,
  step:ui.advance,
  start:ui.start,
  // 計算済みのレースの途中から始める（待ち時間なしで狙った場面を撮るため）
  restore(snapshot){ui.start();Object.assign(race,snapshot,{_buf:[]});events.length=calls.length=0;ui.advance(0);},
  // 指でなぞる・ボタンを押すのと同じ関数を通す
  drive({steer=0,brake=0,boost=false}={}){
   if(!ui.canDrive())return;
   ui.dragStart(THUMB,0);ui.dragMove(THUMB,steer*ui.dragRange());
   for(const [name,on] of [['brake',brake>.5],['boost',boost]])on?ui.held.set(HANDS[name],name):ui.held.delete(HANDS[name]);
   ui.pressVisual();
  },
  state:()=>({phase:race.phase,s:race.s,x:race.x,vx:race.vx,speed:race.speed,slide:race.slide,bells:race.bells,boostT:race.boostT,air:race.air,endAge:race.endAge,catches:race.catches,ejections:race.ejections,recovery:race.recovery&&{subphase:race.recovery.subphase},hazards:race.hazards.map(h=>({...h}))}),
  drainEvents:()=>events.splice(0),
  audio:{
   capture(on){recording=!!on;},
   drain:()=>calls.splice(0),
   // 風の音などの鳴り続ける音を止める（止め絵やエンドカードの前に呼ぶ）
   quiet(){calls.push({name:'update',args:[0,{phase:'ready',speed:0}]});},
   render(ctx,name,args,when){if(offline?.ctx!==ctx){offline=new TrailAudio();offline.build(ctx);}offline.at=when;offline[name](...args);}
  }
 };
 // 画像がそろってから入口を公開する
 let ready=0;ui.world(()=>{if(++ready===3)window.__game=api;});
}
