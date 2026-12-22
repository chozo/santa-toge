// An isolated replay of a timed run, rendered with the same course, models and
// physics as the playable race. It never touches the player's clock or audio.
import {Race} from './sim.mjs';
import {curveAt,turnInfo} from './course.mjs';

export const REPLAY_FPS=30;
export function recordTitleReplay(){
 const run=new Race(),frames=[];
 run.start();
 for(let i=0;i<600;i++){
  const v=run.speed, t=turnInfo(run.s+v*.65), curve=curveAt(run.s+v*.18);
  const line=(t.active?t.direction:0)*1.95;
  const steer=((line-run.x)*1.65-run.vx*.17+curve*v*v*.34)/(4.9+v*.105);
  const brake=t.active?Math.max(0,Math.min(1,(v-(t.severity>=3?21.7:25.8))*.64)):0;
  run.tick(1/REPLAY_FPS,{steer,brake});
  run.events();
  if(run.s>=64&&run.phase==='race')frames.push({...run,titleReplay:true});
  if(run.s>=294)break;
 }
 return frames;
}

export function createTitleReplay(canvas,shade,button,drawWorld,{motion,isVisible}){
 let world,frames,index=0,frame=0,last=null,allowed=!motion?.matches,stopped=false,looped=false;
 const icon=playing=>'<svg aria-hidden="true"><use href="#i-'+(playing?'pause':'play')+'"/></svg>';
 function paint(){
  if(!isVisible()||stopped)return;
  if(!frames)frames=recordTitleReplay();
  try{
   if(!world)world=drawWorld(canvas,{onAssetReady:()=>{if(!allowed)paint();}});
   const sample=frames[index],length=frames.length,fade=allowed?Math.min(1,Math.min(looped?index:length,length-index)/12):1;
   if(sample)world.draw({...sample,reduceMotion:!allowed},0);
   if(shade)shade.style.opacity=String((1-fade)*.82);
  }catch{stopped=true;button.hidden=true;}
 }
 function stop(){if(frame)cancelAnimationFrame(frame);frame=0;last=null;}
 function update(t){
  frame=0;if(!isVisible()||!allowed||stopped)return;
  if(last===null)last=t;
  const steps=Math.max(0,Math.min(4,Math.floor((t-last)*REPLAY_FPS/1000)));
  if(steps&&frames?.length){last+=steps*1000/REPLAY_FPS;if(t-last>180)last=t;if(index+steps>=frames.length)looped=true;index=(index+steps)%frames.length;paint();}
  if(!stopped)frame=requestAnimationFrame(update);
 }
 function sync(){
  stop();
  button.innerHTML=icon(allowed);
  button.setAttribute('aria-label',allowed?'プレイ映像を一時停止':'プレイ映像を再生');
  if(!isVisible()||stopped)return;
  paint();
  if(allowed&&!stopped)frame=requestAnimationFrame(update);
 }
 button.addEventListener('click',()=>{allowed=!allowed;sync();});
 motion?.addEventListener?.('change',e=>{allowed=!e.matches;sync();});
 return {sync,stop,paint};
}
