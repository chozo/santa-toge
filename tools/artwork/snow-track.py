import numpy as np
from PIL import Image,ImageDraw,ImageFilter
from pathlib import Path
W,H=512,768
rng=np.random.default_rng(703)
def fnoise(xw,yh):
 a=rng.integers(0,255,(yh+1,xw+1),dtype="uint8")
 a[-1,:]=a[0,:]
 return (np.asarray(Image.fromarray(a).resize((W,H),Image.Resampling.BICUBIC),dtype=float)/255-.5)
y,x=np.mgrid[0:H,0:W];u=x/W;d=np.abs(u-.5)*2
# Compacted road with powder from the verges. A pair of deeply cut sets of tracks curves slightly.
v=176+28*d**4+fnoise(9,7)*26+fnoise(45,24)*15+fnoise(135,170)*12+rng.normal(0,4,(H,W))
v+=2.8*np.sin(u*350+y*.001)+1.5*np.sin(u*740-y*.0012)
for z in [.13,.24,.32,.405,.587,.68,.77,.884]:
 wave=.007*np.sin((y/H+z)*np.pi*2)+.003*np.cos((y/H-z)*np.pi*4)
 off=u-z-wave
 v-=24*np.exp(-(off/.028)**2);v+=6*np.exp(-((off-.031)/.008)**2)
for z in [.085,.28,.433,.553,.71,.808,.948]:
 off=u-z-.0015*np.sin(y/H*2*np.pi+z*37)
 v-=9*np.exp(-(off/.0016)**2)
v+=8*np.exp(-((d-.985)/.012)**2)
# Cold blue bounce, sandy neutral rim lit by sunset.
a=np.stack([v*.92-3,v*1.01+2,v*1.025+10],axis=2)
im=Image.fromarray(np.uint8(a.clip(0,255)));im.save(Path(__file__).resolve().parents[2]/'assets'/'snowtrack.webp',quality=85,method=6)
