// Gapless Web Audio transport for our locally rendered 32-bar stereo instrumental.
// A single cached decode and an audio-clock source: no per-note work in the render loop.
export const MUSIC_URL=new URL('../assets/redline-below-zero.mp3',import.meta.url);
export const LOOP_SECONDS=48;
const levels={race:.61,recovery:.26,finish:.37};
export class RaceMusic {
 constructor(url=MUSIC_URL){this.url=url;this.mode='off';this.context=null;this.output=null;this.buffer=null;this.load=null;this.source=null;this.volume=null;this.offset=0;this.started=0;this.error=false;this.enabled=true;}
 prepare(ctx,output){
  if(!ctx||!output)return;
  this.context=ctx;this.output=output;
  if(this.buffer||this.load||this.error||!this.enabled)return;
  // Starting a race is user-initiated, but decode may resolve after pause, exit, or even another run.
  // Only current desired state, never a captured "playing" flag, is used on completion.
  this.load=Promise.resolve().then(async()=>{
   const res=await fetch(this.url);if(!res.ok)throw new Error('track download');
   const bytes=await res.arrayBuffer();
   const buf=await new Promise((ok,no)=>{const p=ctx.decodeAudioData(bytes,ok,no);p?.then(ok,no);});
   if(!(buf.duration>0))throw new Error('empty track');
   this.buffer=buf;this.apply();
  }).catch(()=>{this.error=true;}).finally(()=>{this.load=null;});
 }
 setEnabled(enabled){this.enabled=!!enabled;this.apply();}
 modeTo(mode){if(this.mode===mode)return;this.mode=mode;this.apply();}
 reset(){this.stop(false);this.offset=0;this.mode='off';this.error=false;}
 stop(hold){
  if(!this.source)return;
  const c=this.context,src=this.source,g=this.volume,end=this.loopLength();
  if(hold&&end)this.offset=(this.offset+Math.max(0,c.currentTime-this.started))%end;
  this.source=this.volume=null;
  // Each retiring voice owns its gain; a fast retry cannot fade the new source by mistake.
  try{g.gain.cancelScheduledValues(c.currentTime);g.gain.setTargetAtTime(0,c.currentTime,.006);src.stop(c.currentTime+.03);}catch{}
 }
 loopLength(){return this.buffer?Math.min(LOOP_SECONDS,this.buffer.duration):0;}
 apply(){
  const c=this.context,level=levels[this.mode];
  if(!this.enabled||!level){this.stop(true);return;}
  if(!c||!this.buffer)return;
  if(this.source){this.volume.gain.setTargetAtTime(level,c.currentTime,.10);return;}
  const src=c.createBufferSource(),g=c.createGain();
  src.buffer=this.buffer;src.loop=true;src.loopStart=0;src.loopEnd=this.loopLength();src.connect(g);g.connect(this.output);
  g.gain.setValueAtTime(0,c.currentTime);g.gain.setTargetAtTime(level,c.currentTime,.025);
  this.source=src;this.volume=g;this.started=c.currentTime;
  src.onended=()=>{src.disconnect();g.disconnect();};
  try{src.start(0,this.offset%src.loopEnd);}catch{src.disconnect();g.disconnect();this.source=this.volume=null;}
 }
}
