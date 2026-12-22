// Preview-only monitor observes the public player's native AudioBufferSource on a real
// gesture. Identical entry, assets and audio code, isolated test preferences and no
// hooks in shipped modules. Remove output before packaging: node tools/qa/make-audio-preview.mjs --clean
import {readFile,writeFile,unlink} from 'node:fs/promises';
const page=new URL('../../qa-local-audio.html',import.meta.url);
if(process.argv.includes('--clean')){await unlink(page).catch(()=>{});}else{
const main=await readFile(new URL('../../index.html',import.meta.url),'utf8');
const monitor=`<script>
const Native=window.AudioContext||window.webkitAudioContext;let ac,starts=0,stops=0,live=null,at=0,lastOffset=0,peak=0,total=0;
const contextFactory=Native.prototype.createBufferSource;
Native.prototype.createBufferSource=function(){let c=this,s=contextFactory.call(c),start=s.start.bind(s),stop=s.stop.bind(s),connect=s.connect.bind(s),target=null,mon=null;
s.connect=(dest,...a)=>{target=dest;return connect(dest,...a)};
s.start=(when=0,offset=0,...args)=>{if(s.loop&&s.buffer?.duration>45){ac=c;starts++;lastOffset=offset;at=c.currentTime;total=s.buffer.duration;live=s;mon=c.createAnalyser();target.connect(mon);s._qa=mon;}return start(when,offset,...args)};
s.stop=(...args)=>{if(s===live){stops++;live=null;peak=0;}return stop(...args)};return s;};
setInterval(()=>{let value=0;if(live){const d=new Float32Array(512);live._qa.getFloatTimeDomainData(d);value=Math.sqrt(d.reduce((s,x)=>s+x*x,0)/d.length);peak=Math.max(peak,value);}
const duration=total?total.toFixed(3):'--',position=live?((lastOffset+ac.currentTime-at)%48).toFixed(2):'--';
parent.postMessage({type:'bgm-qa',text:'音楽 '+(live?'再生中':'停止')+' ／ 長さ '+duration+' 秒 ／ 位置 '+position+' 秒 ／ 開始 '+starts+' ／ 停止 '+stops+' ／ 開始位置 '+lastOffset.toFixed(2)+' ／ RMS '+value.toFixed(3)+' ／ ピークRMS '+peak.toFixed(3)+' ／ mode '+window.__qaAudio?.music.mode+' ／ asset '+(window.__qaAudio?.music.buffer?.duration??'--')+' ／ context '+window.__qaAudio?.ctx?.state+' ／ load error '+window.__qaAudio?.music.error},new URL(document.baseURI).origin);
},100);
<\/script>`;
const ui=await readFile(new URL('../../src/ui.mjs',import.meta.url),'utf8');
const isolated=ui.replaceAll("from './","from './src/").replace("PREFIX='tonakai-toge.'","PREFIX='tonakai-toge.bgm-qa.'")+'\nwindow.__qaAudio=audio;';
const doc=main.replace('<head>','<head>'+monitor).replace('<script type="module" src="./src/ui.mjs"></script>','<script type="module">'+isolated+'<\/script>');
await writeFile(page,`<!doctype html><html lang="ja"><meta charset="utf-8"><title>音声試走</title><style>body{background:#142334;color:white;font:16px system-ui;display:flex;align-items:start;gap:16px;margin:0} iframe{width:min(390px,64vw);height:min(780px,98dvh);border:0}aside{max-width:225px}p{line-height:1.8}</style><iframe id="f" title="実際のゲーム"></iframe><aside><h2>音声試走</h2><p id="reading">音声待機中</p></aside><script>
window.addEventListener('message',e=>{if(e.origin===location.origin&&e.source===f.contentWindow&&e.data?.type==='bgm-qa')reading.textContent=e.data.text});
f.srcdoc=${JSON.stringify(doc).replaceAll('<','\\u003c')};<\/script></html>`);
}
