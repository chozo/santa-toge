// 公開用ファイル（dist/）を /santa-toge/ のパスで配信し、インストール済みの Chrome で通しプレイを確認する。
// 環境変数 E2E_URL を指定すると、公開済みの URL に対して同じ確認をする。
// 時計を早送りするので、無操作の完走（約2分）も短時間で終わる。
// スクリーンショットは引数のフォルダに保存する（省略時は保存しない）。
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {mkdirSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {extname,join} from 'node:path';
import {chromium} from 'playwright-core';

const base='/santa-toge/',dist=new URL('../dist/',import.meta.url),shots=process.argv[2];
if(shots)mkdirSync(shots,{recursive:true});
const types={'.html':'text/html; charset=utf-8','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.mp3':'audio/mpeg'};
const server=createServer(async(req,res)=>{
 try{
  let {pathname}=new URL(req.url,'http://localhost');
  if(!/^\/[\w./-]*$/.test(pathname))throw new Error('bad path');
  if(pathname===base)pathname+='index.html';
  const body=await readFile(new URL(pathname.slice(1),dist));
  res.writeHead(200,{'content-type':types[extname(pathname)]||'application/octet-stream'});res.end(body);
 }catch{res.writeHead(404);res.end();}
});
await new Promise(done=>server.listen(0,'127.0.0.1',done));
const url=process.env.E2E_URL||`http://127.0.0.1:${server.address().port}${base}`;
const sizes=[['phone',390,844],['small',360,640],['pc',1280,800],['landscape',844,390]];

async function check(browser,[name,width,height]){
 const page=await browser.newPage({viewport:{width,height}}),errors=[],loaded=new Set();
 page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
 page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());else loaded.add(r.url().slice(url.length));});
 const shot=label=>shots&&page.screenshot({path:join(shots,`${name}-${label}.png`)});
 const text=id=>page.locator('#'+id).textContent(),visible=id=>page.locator('#'+id).isVisible();
 const fits=async(...ids)=>{for(const id of ids){
  const b=await page.locator('#'+id).boundingBox();
  assert.ok(b&&b.x>=0&&b.y>=0&&b.x+b.width<=width+1&&b.y+b.height<=height+1,`${name}: #${id} が画面外 ${JSON.stringify(b)}`);
 }};
 const metres=async()=>parseInt(await text('dist'));

 await page.clock.install();await page.goto(url);await page.clock.runFor(500);
 await fits('start','how','replayToggle');await shot('title');
 await page.click('#how');await fits('closeHelp');await page.click('#closeHelp');

 // カウントダウン後に走り出し、一時停止で距離と時計が止まる。
 await page.click('#start');await page.clock.runFor(5000);
 await fits('left','right','brake','boost','pause','timer','speed');await shot('race');
 assert.ok(await metres()>5,'走り出していない');
 await page.click('#pause');const held=[await text('dist'),await text('timer')];
 await page.clock.runFor(1000);assert.deepEqual([await text('dist'),await text('timer')],held,'一時停止中に進んだ');
 await page.click('#resume');

 // 最初の鈴を使うとブースト中の表示になり、鈴が1つ減る。
 const bell=()=>page.locator('#bell0').evaluate(e=>e.style.transform);
 assert.equal(await bell(),'scaleX(1)');await page.keyboard.down('ArrowUp');await page.clock.runFor(100);await page.keyboard.up('ArrowUp');
 assert.match(await page.locator('#stage').getAttribute('class'),/boosting/);assert.equal(await bell(),'scaleX(0)');

 // 無操作では最初の右カーブで落下し、そのまま再乗車して完走できる。
 let fell=false,jumped=false;
 for(let i=0;i<340&&!await visible('result');i++){
  await page.clock.runFor(500);
  if(!fell&&await visible('recovery')){fell=true;await shot('fall');}
  if(!jumped&&/雪だまり/.test(await text('paceTitle'))){jumped=true;await shot('drift');}
 }
 assert.ok(fell,'落下の演出が出ていない');assert.ok(jumped,'雪だまりの案内が出ない');assert.ok(await visible('result'),'完走しない');
 await fits('again','back','finalTime');await shot('result');
 assert.equal(await metres(),1640);assert.ok(+await text('fallSum')>0);
 const time=await text('finalTime');

 // 再挑戦: 右ボタンの押下が操作に反映される。
 await page.click('#again');await page.clock.runFor(3300);
 await page.locator('#right').hover();await page.mouse.down();await page.clock.runFor(200);
 assert.match(await page.locator('#right').getAttribute('class'),/isDown/);await page.mouse.up();
 await page.click('#pause');await page.click('#exit');assert.equal(await text('best'),time);
 await page.reload();assert.equal(await text('best'),time,'自己ベストが保存されていない');

 for(const f of ['assets/ridge.webp','assets/snowtrack.webp','assets/spruce.webp','assets/redline-below-zero.mp3'])assert.ok(loaded.has(f),f+' を読み込んでいない');
 for(const f of ['favicon.svg','favicon.png','ogp.png'])assert.equal((await page.request.get(url+f)).status(),200,f);
 assert.deepEqual(errors,[],name);
 await page.close();console.log(`OK ${name} ${width}x${height} 無操作の完走 ${time}`);
}

// 画面サイズごとに Chrome を分けて並行で確認する（1つを共有すると描画の処理が詰まって遅い）。
const run=async size=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{await check(browser,size);}finally{await browser.close();}
};
const failed=(await Promise.allSettled(sizes.map(run))).filter(r=>r.status==='rejected');
for(const f of failed)console.error(f.reason);
server.close();
if(failed.length)process.exitCode=1;
