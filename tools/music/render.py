#!/usr/bin/env python3
"""Redline Below Zero / 氷点下のレッドライン. Original music for サンタクロース峠.
Rebuild: python3 music/render.py (Python 3, NumPy, SciPy; FFmpeg with libmp3lame).
Every oscillator, drum transient and note is synthesized below. No samples or MIDI files.
"""
from pathlib import Path
import subprocess, tempfile
import numpy as np
from scipy.signal import butter, sosfilt
from scipy.io.wavfile import write

SR=44100; BPM=160; BEAT=60/BPM; BAR=4*BEAT; BARS=32; N=round(BAR*BARS*SR)
rng=np.random.default_rng(1891225)
rhythm=np.zeros((N,2),np.float32); synth=np.zeros_like(rhythm); lead=np.zeros_like(rhythm); space=np.zeros_like(rhythm)
T=2*np.pi
def hz(note):return 440*2**((note-69)/12)
def tim(dur):return np.arange(round(dur*SR))/SR
def filt(x,f,kind):
    return sosfilt(butter(2,f,fs=SR,btype=kind,output='sos'),x)
def noise(t):return rng.uniform(-1,1,len(t))
def env(t,a,d,r=0.035,sus=0.66):
    # Short attack plus key-release; tails are allowed to wrap across the loop.
    return np.minimum(t/max(a,.0001),1)*(sus+(1-sus)*np.exp(-t/max(d,.001)))*np.minimum((t[-1]-t)/r,1).clip(0,1)**1.5
def hit(bus,pos,x,pan=0):
    start=round(pos*SR)%N
    if x.ndim==1:x=x[:,None]*np.array([np.cos((pan+1)*np.pi/4),np.sin((pan+1)*np.pi/4)])
    a=min(len(x),N-start)
    bus[start:start+a]+=x[:a]
    if a<len(x):bus[:len(x)-a]+=x[a:]
def voice(t,f,harms,tilt,det=0,ph=0,vib=0):
    phase=T*f*(1+det)*t+ph
    if vib:phase=phase+vib*(.5-.5*np.cos(T*5.4*t))*np.minimum(1,t/.13)
    v=np.zeros_like(t)
    for k in range(1,harms+1):
        if f*k>min(16500,.46*SR):break
        v+=np.sin(phase*k)/(k**tilt)
    return v
# Kits: tuned punch, paper snare + stereo claps, tight open/closed hats, splash,
# and an inharmonic silver bell for a Christmas signature rather than a borrowed tune.
t=tim(.30);kick=.95*np.sin(T*(47*t+4.9*(1-np.exp(-41*t))))*np.exp(-15*t)+.105*filt(noise(t),2600,'high')*np.exp(-225*t)
kick=np.tanh(1.4*kick)*np.minimum(t/.0012,1)
t=tim(.25);sn=(.47*np.sin(T*(173*t+.93*(1-np.exp(-36*t))))*np.exp(-21*t)+.63*filt(noise(t),[950,10500],'band')*np.exp(-22*t))*np.minimum(t/.0015,1)
clap=filt(noise(t),[940,6400],'band')*sum(np.where(t>=d,np.exp(-np.maximum(0,t-d)*v),0) for d,v in [(0,295),(.009,250),(.019,310),(.028,30)])*.47
def cym(d,dec,bright):
    t=tim(d);steel=sum(np.sign(np.sin(T*f*t)) for f in [421,565,714,953,1163,1533])/6
    return filt(.68*noise(t)+.32*steel,bright,'high')*np.exp(-dec*t)*np.minimum(t/.001,1)*np.minimum((t[-1]-t)/.02,1)
hat=cym(.12,57,6700);openhat=cym(.28,16,5100);crash=cym(1.10,4,4700)
def bell(pos,pitch,amp,pan):
    t=tim(.34);f=hz(pitch)
    x=(.65*np.sin(T*f*t)*np.exp(-10*t)+.5*np.sin(T*2.71*f*t)*np.exp(-21*t)+.28*np.sin(T*3.87*f*t)*np.exp(-24*t))
    hit(lead,pos,x*np.minimum(t/.003,1)*np.minimum((t[-1]-t)/.05,1)*amp,pan)
def bass(pos,n,d,vol):
    t=tim(d*BEAT);f=hz(n);osc=voice(t,f,12,1.36)+.34*voice(t,f*2,6,1.5,ph=.3)
    x=np.tanh(osc*1.25)*(.53+.47*np.exp(-t*27))+.37*np.sin(T*f*t)
    hit(synth,pos,x*env(t,.004,.05,.017,.75)*vol)
def pad(pos,notes,gain):
    t=tim(BAR+.08);mix=np.zeros((len(t),2))
    for n in notes:
        for ch,det in enumerate([-.0018,.0018]):
            mix[:,ch]+=voice(t,hz(n),6,1.65,det,.42*n)*.4
    hit(space,pos,mix*env(t,.064,.5,.095,.71)[:,None]*gain)
def stab(pos,notes,v,pan=0):
    t=tim(.23);w=sum(voice(t,hz(n),9,1.30,ph=.26*i) for i,n in enumerate(notes))/2.5
    hit(synth,pos,np.tanh(w)*env(t,.006,.057,.055,.2)*v,pan)
def riff(pos,n,d,vol,layer=False):
    t=tim(BEAT*d+.018);f=hz(n);e=env(t,.011,.14,.038,.83)
    mix=np.zeros((len(t),2))
    for ch,det in enumerate([-.0026,.0026]):
        # Bright, slightly spreading unison; the top edge fades after each attack.
        a=voice(t,f,12,1.25,det,.17+ch*.35,.075)
        b=voice(t,f,7,1.65,-det*.5,-.39,.075)
        edge=voice(t,f*2,6,1.4,det*.3,1.2)*(.14+.18*np.exp(-t*14))
        mix[:,ch]=np.tanh(.9*(.65*a+.48*b+edge))*e
    hit(lead,pos,mix*vol)
    if layer:
        high=np.sin(T*f*2*t+.45*np.sin(T*f*4*t))*e
        hit(lead,pos,high*vol*.14,-.32)
# Bass roots and compact harmonic inversions. F# minor; B major adds Dorian colour,
# C#7 makes the turnaround distinct.
chords={
 'F':(30,[57,61,66]),'D':(26,[57,62,66]),'A':(33,[57,61,64]),'E':(28,[56,59,64]),
 'b':(35,[59,62,66]),'B':(35,[59,63,66]),'C':(25,[56,59,61,65]),'s':(25,[56,59,61,66])}
progress=['F','D','A','E','b','D','s','C',
          'F','F','E','B','D','A','b','C',
          'D','E','F','A','b','D','s','C',
          'F','D','A','E','b','B','s','C']
# Authored call and answer: staggered sixteenths followed by a held high note;
# an eight-bar lower-register breakdown and a rising bridge keep the loop alive.
A=[
 [(0,73,.63),(.75,76,.25),(1,78,.48),(1.75,73,.22),(2,69,.71),(3,73,.45),(3.52,76,.36)],
 [(0,78,1.18),(1.5,76,.42),(2,74,.57),(2.75,73,.22),(3,69,.80)],
 [(.25,73,.46),(.86,76,.22),(1.25,81,.72),(2.28,80,.42),(3,76,.88)],
 [(0,71,.52),(.75,68,.22),(1,71,.62),(1.75,73,.23),(2,76,1.05),(3.48,71,.34)],
 [(0,74,.68),(.75,78,.25),(1,81,.62),(1.74,78,.20),(2,74,.63),(3,71,.44),(3.51,73,.39)],
 [(0,74,.85),(1,69,.43),(1.75,73,.24),(2,74,.77),(3,78,.67)],
 [(0,78,.63),(.75,76,.24),(1,73,.75),(2,71,.60),(2.75,73,.22),(3,78,.76)],
 [(0,77,.80),(1,73,.45),(1.6,71,.29),(2,68,.52),(3,73,.42),(3.5,77,.40)]]
B=[[(0,0,.50),(.75,7,.24),(1.25,12,.42),(2.5,10,.33),(3,7,.68)],[(.5,12,.47),(1.5,7,.32),(2.25,0,.68),(3.5,4,.32)]]
bridge=[[(0,0,.72),(1,4,.47),(1.75,7,.22),(2,12,1.38)],[(0,7,.63),(.75,9,.25),(1,12,.82),(2.5,7,.46),(3.25,4,.58)]]
for i,name in enumerate(progress):
    p=i*BAR;root,notes=chords[name];section=i//8
    pad(p,notes,.075 if section!=1 else .048)
    for beat in range(4):
        off=p+beat*BEAT
        hit(rhythm,off,kick*(.76 if beat==0 else .70))
        if beat%2:
            hit(rhythm,off+.001,sn*.49);hit(rhythm,off+.008,clap*.52,-.15);hit(rhythm,off+.017,clap*.23,.43)
        hit(rhythm,off+.50*BEAT,openhat*(.27 if section!=1 else .21),.35)
        for q in [0,.25,.75]:
            if q==.25 and (beat+i)%3:continue
            hit(rhythm,off+q*BEAT,hat*(.21 if q==0 else .13),-.32)
        # Galloping offbeat octave alternation, plus fifth pickups into cadences.
        for q,n,d,v in [(.0,root,.26,.38),(.50,root+12,.23,.35),(.76,root+(7 if beat==3 else 0),.19,.25)]:
            bass(off+q*BEAT,n,d,v)
    if i%8 in [0,4]:hit(rhythm,p,crash*(.35 if i%8==0 else .22),-.23)
    if i%4==3:
        for j in range(2 if i%8!=7 else 4):
            tap=p+(3.25+j*.1875)*BEAT
            hit(rhythm,tap,sn*(.13+j*.045),-.16+j*.10)
    for at in ([.5,1.5,2.5,3.5] if section==1 else [.5,1.54,2.5]):
        stab(p+at*BEAT,notes,.19 if section==1 else .14,(-1 if int(at)%2 else 1)*.24)
    if section in (0,3):
        for at,n,d in A[i%8]:
            riff(p+at*BEAT,n,d,.29,section==3)
            if section==3 and d>=.6:
                # Countervoice chosen from the current chord, not a parallel copy.
                h=max([x+12 for x in notes if x+12<n-2] or [notes[0]])
                riff(p+(at+.045)*BEAT,h,d*.84,.10)
        if i in [1,5,25,29]:
            for k,z in enumerate([81,85,86]):bell(p+(2.75+k*.38)*BEAT,z,.080,(-1)**k*.53)
    elif section==1:
        # A dry lower lead and offbeat chords trade short phrases.
        scale=[0,2,3 if name in ('F','b') else 4,7,9,10,12]
        for at,dg,d in B[i%2]:
            riff(p+at*BEAT,root+36+(scale[2] if dg==4 else dg),d,.20)
    else:
        base=notes[0]+12
        for at,j,d in bridge[i%2]:
            note=(notes[[0,1,2][(0 if j==0 else 1 if j==4 else 2)]]+12) if j<9 else (base+12)
            riff(p+at*BEAT,note,d,.245)
        for k in range(8):bell(p+(.25+k*.5)*BEAT,notes[k%3]+24,.026+(i%8)*.002,(-1)**k*.53)
# Short tempo-synced stereo throws and room reflections wrap into bar 1.
for beats,v in [(.75,.12),(1.5,.05),(2.25,.025)]:
    space+=np.roll(lead[:,::-1],round(BEAT*beats*SR),axis=0)*v
for delay,v in [(.029,.065),(.043,.044),(.072,.027)]:
    space+=np.roll(lead,round(delay*SR),axis=0)*v
# Gentle kick-linked pumping, no hard silence between beats.
duck=(1-.20*np.exp(-(np.arange(N)%round(BEAT*SR))/(SR*.063)))[:,None]
mix=rhythm*.92+(synth+lead+space)*duck
mix=np.tanh(mix*1.29);mix*=.89/np.max(np.abs(mix))
root=Path(__file__).resolve().parents[2];dest=root/'assets'/'redline-below-zero.mp3'
with tempfile.TemporaryDirectory() as tmp:
    wav=Path(tmp)/'mix.wav';write(wav,SR,(mix*32767).astype(np.int16))
    subprocess.run(['ffmpeg','-v','error','-y','-i',str(wav),'-c:a','libmp3lame','-b:a','160k','-map_metadata','-1','-metadata','title=Redline Below Zero','-metadata','album=Tonakai Toge',str(dest)],check=True)
print(f'{dest.name}: {BPM} BPM, {BARS} bars, {N/SR:.3f} s, stereo, {dest.stat().st_size} bytes')
