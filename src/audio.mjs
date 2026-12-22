// Local Web Audio mix: procedural SFX plus one optional original soundtrack.
import {RaceMusic} from './music.mjs';
export class TrailAudio {
 constructor(){this.music=new RaceMusic();this.raceAudio=false;this.muted=false;this.visible=true;this.ctx=null;this.master=null;this.noise=null;this.flow=null;this.wind=null;this.rasp=null;this.until=0;this.foot=0;this.at=null;}
 // at: 告知動画の書き出し（OfflineAudioContext）で使う、音を置く時刻。普段は null で、今の時刻に鳴らす。
 now(){return this.at??this.ctx.currentTime;}
 silent(){return !this.ctx||this.muted||(this.at===null&&this.ctx.state!=='running');}
 build(c){this.ctx=c;this.master=c.createGain();this.master.gain.value=.52;this.master.connect(c.destination);const length=c.sampleRate*2,thisBuf=this.noise=c.createBuffer(1,length,c.sampleRate);const data=thisBuf.getChannelData(0);let y=0,seed=762433;for(let n=0;n<length;n++){seed=(Math.imul(1664525,seed)+1013904223)>>>0;y=.58*y+.42*(seed/2147483648-1);data[n]=y;}this.flow=c.createBufferSource();this.flow.buffer=thisBuf;this.flow.loop=true;let filter=c.createBiquadFilter();filter.type='lowpass';filter.frequency.value=750;this.wind=c.createGain();this.wind.gain.value=0;this.flow.connect(filter);filter.connect(this.wind);this.wind.connect(this.master);let bright=c.createBiquadFilter();bright.type='highpass';bright.frequency.value=1450;this.rasp=c.createGain();this.rasp.gain.value=0;this.flow.connect(bright);bright.connect(this.rasp);this.rasp.connect(this.master);this.flow.start();}
 unlock(){if(this.muted||!this.visible)return;try{let A=globalThis.AudioContext||globalThis.webkitAudioContext;if(!A)return;if(!this.ctx)this.build(new A());
 if(this.ctx.state==='suspended'||this.ctx.state==='interrupted')this.ctx.resume().catch(()=>{});if(this.raceAudio)this.music.prepare(this.ctx,this.master);}catch{}}
 startRace(){this.music.reset();this.raceAudio=true;this.music.setEnabled(!this.muted&&this.visible);this.unlock();}
 endRace(){this.raceAudio=false;this.music.reset();this.quiet();}
 syncMaster(){this.music.setEnabled(!this.muted&&this.visible);if(this.ctx&&this.master){this.master.gain.setTargetAtTime(this.muted||!this.visible?0:.52,this.ctx.currentTime,.027);}}
 setVisible(v){this.visible=!!v;if(!v)this.quiet();this.syncMaster();}
 setMuted(m){this.muted=!!m;this.syncMaster();if(!m)this.unlock();}
 tone(f,d,a=.2,type='sine',delay=0,to=f){let c=this.ctx;if(this.silent())return;try{let t=this.now()+delay,o=c.createOscillator(),g=c.createGain();o.type=type;o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(Math.max(1,to),t+d);g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(a,t+.005);g.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(g);g.connect(this.master);o.start(t);o.stop(t+d+.012);o.onended=()=>{o.disconnect();g.disconnect();};}catch{}}
 burst(d,a,f,type='lowpass',delay=0){let c=this.ctx;if(!this.noise||this.silent())return;try{const t=this.now()+delay,n=c.createBufferSource(),q=c.createBiquadFilter(),g=c.createGain();n.buffer=this.noise;q.type=type;q.frequency.value=f;q.Q.value=.7;g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(a,t+.02);g.gain.exponentialRampToValueAtTime(.0001,t+d);n.connect(q);q.connect(g);g.connect(this.master);n.start(t);n.stop(t+d+.012);n.onended=()=>{n.disconnect();q.disconnect();g.disconnect();};}catch{}}
 quiet(){this.music.modeTo('off');if(this.ctx){const t=this.ctx.currentTime;this.wind?.gain.setTargetAtTime(0,t,.04);this.rasp?.gain.setTargetAtTime(0,t,.04);}this.until=0;}
 event(k){if(k==='scrape'){this.burst(.24,.28,1850,'bandpass');this.tone(850,.16,.07,'triangle',0,360);}
 else if(k==='eject'){this.tone(157,.31,.37,'triangle',0,45);this.burst(.21,.35,310,'lowpass',.16);}
 else if(k==='wait'){this.tone(1420,.24,.09,'sine');this.tone(2090,.18,.046,'sine',.048);}
 else if(k==='return'){this.until=0;}
 else if(k==='mount'){this.burst(.16,.19,380,'bandpass');this.tone(220,.17,.09,'triangle',.012,106);}
 else if(k==='recover'){this.tone(660,.19,.15,'sine');this.tone(990,.24,.10,'sine',.085);}
 else if(k==='catch'){this.tone(880,.22,.20);this.tone(1320,.30,.14,'sine',.075);this.tone(1760,.31,.10,'sine',.12);}
 else if(k==='finish'){[660,830,990,1320].forEach((f,i)=>this.tone(f,.38,.23,'triangle',i*.095));}
 else if(k==='near'){this.burst(.22,.2,2600,'bandpass');[1568,2093,2637].forEach((f,i)=>this.tone(f,.24,.11,'sine',.03+i*.05));}
 else if(k==='boost'){this.burst(.7,.34,900,'bandpass');this.tone(180,.6,.2,'sawtooth',0,720);for(let i=0;i<6;i++)this.tone(i%2?2349:1760,.16,.08,'sine',i*.07);}
 else if(k==='launch'){this.burst(.35,.26,700,'highpass');this.tone(260,.45,.14,'triangle',0,620);}
 else if(k==='land'){this.tone(120,.24,.4,'triangle',0,40);this.burst(.3,.4,420,'lowpass');}
 else if(k==='smash'){this.tone(140,.25,.34,'triangle',0,50);this.burst(.28,.36,700,'lowpass');}
 else if(k==='hazard'){this.tone(620,.12,.13,'square');this.tone(620,.12,.13,'square',.17);}
 else if(k==='count')this.tone(520,.12,.24,'sine');else if(k==='start')this.tone(930,.28,.26,'sine');}
 update(dt,r){this.music.modeTo(this.raceAudio&&['race','recovery','finish'].includes(r.phase)?r.phase:'off');const c=this.ctx;if(!c||!this.wind||this.muted)return;const active=r.phase==='race',walking=r.phase==='recovery'&&r.recovery?.subphase==='return',t=this.now(),v=Math.min(1,r.speed/32);this.wind.gain.setTargetAtTime(active?.1+v*.35+(r.air>0?.22:0)+(r.boostT>0?.18:0):0,t,.12);this.rasp.gain.setTargetAtTime(active&&!(r.air>0)?Math.min(.57,.03+Math.abs(r.slide||0)*.067+(r.brake||0)*.3):0,t,.09);if((!active||r.air>0)&&!walking){this.until=0;return;}this.until-=dt;if(this.until<=0){if(walking){this.until=.23;this.burst(.095,.11,460,'lowpass');return;}this.foot++;this.until=this.foot%2===0?.075+(1-v)*.04:.17+(1-v)*.12;this.tone(this.foot%2===0?117:142,.075,.15,'triangle',0,42);if(this.foot%4===1){this.tone(1480,.15,.030,'sine');this.tone(2015,.1,.012,'sine',.019);}}}
}
