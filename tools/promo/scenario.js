// 告知動画の台本。つかみの大ジャンプ → 題名 → ソリの振れ → 転落 → 障害物 → ジャンプ → 振れを収める → 街へゴール。
// ゲームは乱数を使わない。各場面の直前までを計算だけで進め（at）、その状態から撮り始めるので、毎回同じ走りになる。
import {Race} from '../../src/sim.mjs';
import {drive} from '../qa/pilot.mjs';

export const config={
 slug:'santa-toge',url:'https://game.chozo.net/santa-toge/',
 game:{width:390,height:693},
 serveDir:'dist',gamePath:'/santa-toge/',
 music:{file:'tools/promo/bgm.wav',volume:.086} // 効果音より約13 dB 小さくする
};
const GOLD='#ffd185',RED='#ff8f7a',ICE='#c9f2ff',FRAME=1/30;
// 実際のボタンと同じく、ブレーキは押すか離すかの2択にする
const pilot=mode=>r=>{const c=drive(r,mode);return{...c,brake:c.brake>.5?1:0};};
const steady=pilot('pace'),fast=pilot('boost');
function at(s,mode=steady){
 const r=new Race();r.start();
 while(r.s<s&&r.phase!=='result')r.tick(FRAME,mode(r));
 r.events();return JSON.parse(JSON.stringify(r));
}

export default async function scenario(p){
 await p.seed(7);
 const slow=x=>p.speed(x,{badge:false}),log=label=>console.log(`\n  ${label}: ${p.time.toFixed(2)}秒`);
 // cond を満たすまで mode の操縦で走る
 const ride=async(cond,mode=steady,max=8)=>{
  for(let i=0;i<max/FRAME;i++){const g=await p.state();if(cond(g))return g;await p.call('drive',mode(g));await p.wait(FRAME);}
  throw Error(`ride: 条件を満たしませんでした（${p.time.toFixed(2)}秒）`);
 };
 const hold=(sec,mode)=>{const end=p.time+sec-1e-6;return ride(()=>p.time>=end,mode);};
 // 字幕と重なるので、ゲーム内の通知は notice を付けた場面だけ見せる（動画の中だけの調整）
 const scene=async(label,s,mode,{notice=false}={})=>{log(label);await p.eval((v,w)=>{w.document.getElementById('feedback').style.visibility=v;},notice?'':'hidden');await p.call('restore',at(s,mode));p.flash({dur:.2,strength:.65});slow(1);p.zoom(1,.01);};
 const top={y:.255};

 // つかみ: 街の灯りへ向かって、最後の雪だまりで跳ぶ
 await scene('つかみ',1577,fast);p.zoom(1.12,.5,{x:.5,y:.6});
 await ride(g=>g.air>0,fast);
 p.fx('ドーン！',{y:.33,dur:1.2,size:96,color:GOLD,rot:-7});p.shake(14,.4);slow(.36);p.zoom(1.26,.8,{x:.5,y:.6});
 await hold(1.35,fast);

 log('題名');p.flash({strength:1,dur:.3});slow(.06);
 p.title({title:'サンタクロース\n峠',sub:'雪の峠を、ソリで攻めろ。',dur:2.3});
 await hold(2.3,fast);

 await scene('ソリの振れ',62);
 p.caption('トナカイが曲がると…',{...top,dur:1.45,size:39});
 await hold(1.55);
 p.caption('ソリは外へ振れる！',{...top,dur:1.7,size:42,color:GOLD});p.zoom(1.14,.6,{x:.5,y:.62});
 await hold(1.85);

 // 失敗: ブレーキなしでヘアピンへ
 await scene('転落',300);
 const reckless=g=>({...drive(g,'coast'),brake:0,boost:true});
 p.caption('スピードの出しすぎは…',{...top,dur:1.35,size:37});
 await ride(g=>g.phase==='recovery',reckless);
 p.fx('ドガッ！',{y:.33,dur:1,size:96,color:RED,rot:-8});p.shake(24,.5);p.flash({dur:.2,strength:.8});slow(.6);p.zoom(1.2,.5,{x:.5,y:.6});
 await hold(1.4,reckless);

 await scene('雪玉',489,fast,{notice:true});
 p.caption('大雪玉をかわせ！',{...top,dur:1.5,size:46});
 await ride(g=>g.s>=512,fast);slow(.6);
 await ride(g=>g.hazards[0].done,fast);slow(1);
 await hold(.45,fast);

 await scene('倒木',926,fast,{notice:true});
 p.caption('倒木はすき間へ！',{...top,dur:1.5,size:46});
 await ride(g=>g.s>=952,fast);slow(.65);
 await ride(g=>g.hazards[1].done,fast);slow(1);
 await hold(.45,fast);

 await scene('ジャンプ',725,fast);
 p.caption('雪だまりで大ジャンプ！',{...top,dur:1.7,size:36,color:ICE});
 await ride(g=>g.air>0,fast);slow(.5);p.zoom(1.14,.4,{x:.5,y:.6});
 await ride(g=>g.air<=0,fast);slow(1);p.shake(12,.3);p.zoom(1,.3);
 await hold(.4,fast);

 // ヘアピンを抜けて、振れをぴたりと収める
 await scene('スイングキャッチ',1046);
 p.caption('ヘアピンを攻めて…',{...top,dur:1.3,size:44});
 const before=(await p.state()).catches;
 await ride(g=>g.catches>before,steady);
 p.fx('ピタッ！',{y:.33,dur:.95,size:92,color:GOLD,rot:6});p.flash({dur:.2,strength:.5});
 await hold(1);

 await scene('ゴール',1577,fast);
 p.caption('街まで駆け下りろ！',{...top,dur:1.6,size:42,color:GOLD});
 await ride(g=>g.phase==='finish',fast);
 p.flash({strength:1,dur:.35});p.fx('ゴール！',{y:.33,dur:1.5,size:96,color:GOLD,rot:-5});slow(.48);
 await ride(g=>g.endAge>=.86,fast); // このあとの結果画面は映さない

 // エンドカード（最後のコマが表紙になる）
 log('エンドカード');await p.call('audio.quiet');p.flash({strength:.8,dur:.3});slow(0);
 p.endCard({logo:'/santa-toge/favicon.svg',title:'サンタクロース\n峠',sub:'かわして、跳んで、駆け下りる！',cta:'今すぐ遊べる！',dur:3.6});
 await p.wait(3.6);log('終わり');
}
