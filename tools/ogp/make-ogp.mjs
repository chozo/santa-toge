// OGP画像（public/ogp.png、1200×630）と、ホーム画面用アイコン（public/favicon.png、180×180）を作る。
// 背景はゲーム本体の描画（src/）をそのまま使う。自動操縦で決まった場面まで進めるので、毎回同じ絵になる。
// インストール済みの Google Chrome と、macOS のヒラギノ書体を使う。
// 使い方: npm run ogp   （場面を変えて試す: OGP_S=700 OGP_OUT=/tmp/a.png node tools/ogp/make-ogp.mjs）
import {readFile} from 'node:fs/promises';
import {extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright-core';
import {Race} from '../../src/sim.mjs';
import {drive} from '../qa/pilot.mjs';

const root=new URL('../../',import.meta.url),at=p=>fileURLToPath(new URL(p,root)),origin='http://ogp.local/';
const target=Number(process.env.OGP_S)||215,out=process.env.OGP_OUT||at('public/ogp.png');
const types={'.mjs':'text/javascript','.webp':'image/webp','.svg':'image/svg+xml'};

const race=new Race();race.start();
while(race.s<target&&race.phase!=='result')race.tick(1/120,drive(race,process.env.OGP_BOOST?'boost':'pace'));
const scene={...race,titleReplay:true};

const html=`<!doctype html><html lang="ja"><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0}body{width:1200px;height:630px;overflow:hidden;position:relative;color:#fff;font-family:"Hiragino Sans","Hiragino Kaku Gothic ProN",sans-serif}
canvas{position:absolute;left:-150px;top:-42px;width:1400px;height:735px}
.shade{position:absolute;inset:0;background:linear-gradient(90deg,rgba(5,16,36,.80),rgba(6,20,44,.52) 36%,rgba(6,20,44,0) 60%)}
.copy{position:absolute;left:58px;top:0;height:630px;display:flex;flex-direction:column;justify-content:center;align-items:flex-start}
.copy img{width:112px;height:112px;border-radius:25px;box-shadow:0 8px 26px #0008}
h1{font-weight:900;font-size:92px;line-height:1.06;letter-spacing:-.05em;margin:18px 0 18px -4px;text-shadow:0 5px 0 #0a1c33aa,0 10px 30px #000a}
h1 b{color:#ffd185;font-size:142px;font-weight:900;line-height:.95;letter-spacing:0;margin-left:.06em}
p{font-weight:800;font-size:33px;line-height:1.45;text-shadow:0 2px 10px #000c}
.url{margin-top:22px;font-weight:700;font-size:24px;letter-spacing:.02em;background:#dd4934;padding:9px 20px;border-radius:7px}
</style><canvas id="c"></canvas><div class="shade"></div><div class="copy"><img src="/public/favicon.svg" alt=""><h1>サンタ<br>クロース<b>峠</b></h1><p>雪の峠を、ソリで攻めろ。<br>かわして、跳んで、駆け下りる！</p><div class="url">game.chozo.net/santa-toge</div></div></html>`;

const browser=await chromium.launch({channel:'chrome'});
try{
 const page=await browser.newPage({viewport:{width:1200,height:630}});
 page.on('pageerror',e=>{throw e;});
 await page.route(origin+'**',async r=>{
  const {pathname}=new URL(r.request().url());
  if(pathname==='/')return r.fulfill({contentType:'text/html; charset=utf-8',body:html});
  if(!/^\/(src|assets|public)\/[\w.-]+$/.test(pathname))return r.fulfill({status:404});
  return r.fulfill({contentType:types[extname(pathname)]||'application/octet-stream',body:await readFile(new URL('.'+pathname,root))});
 });
 await page.goto(origin);
 await page.evaluate(async scene=>{
  const {createWorld}=await import('/src/world.mjs');let ready=0;
  const world=createWorld(document.getElementById('c'),{onAssetReady:()=>ready++});
  for(let i=0;ready<3;i++){if(i>200)throw new Error('画像を読み込めない');await new Promise(r=>setTimeout(r,50));}
  await document.fonts.ready;world.draw(scene,0);
 },scene);
 await page.screenshot({path:out});
 if(!process.env.OGP_OUT){
  const icon=await browser.newPage({viewport:{width:180,height:180}}),svg=await readFile(at('public/favicon.svg'),'utf8');
  // iOS が角を丸めるので、背景は四角いまま塗りつぶす。
  await icon.setContent(`<body style="margin:0;background:#12395a">${svg.replace('<svg ','<svg width="180" height="180" style="display:block" ')}`);
  await icon.screenshot({path:at('public/favicon.png')});
 }
}finally{await browser.close();}
console.log(out+' を作りました');
