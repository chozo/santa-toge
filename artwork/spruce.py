"""Optional procedural fir atlas study (not the shipped photographic atlas); requires Pillow."""
import math,random,os
from PIL import Image,ImageDraw,ImageFilter
from pathlib import Path
W,H,N=224,400,6
im=Image.new("RGBA",(W*N,H))
for vi in range(N):
 r=random.Random(729+vi); S=2; out=Image.new("RGBA",(W*S,H*S)); d=ImageDraw.Draw(out)
 def px(p):
  x,y,z=p; return ((W/2+x*W*.88)*S,(H*.977-y*H*.95+z*5)*S)
 def col(c,q): return tuple(max(0,min(255,int(v*q))) for v in c)
 d.polygon([px((-.019,0,0)),px((.016,0,0)),px((.015,.31,0)),px((.00,.98,0)),px((-.014,.3,0))],fill=(73,70,69))
 d.line([px((-.005,.0,0)),px((-.001,.85,0))], fill=(115,114,108),width=2)
 faces=[]
 for j in range(17):
  t=j/17; h=.108+t*.82; L=(.505*(1-t)**.69+.025)*r.uniform(.89,1.12); nb=max(6,15-int(7*t))
  for k in range(nb):
   a=(k+r.random()*.52)*math.tau/nb+j*1.22; le=L*r.uniform(.83,1.15); rx,rz=math.cos(a),math.sin(a); sx,sz=-rz,rx; side=le*math.pi/nb*1.04
   def v(u,lat,off=0):
    q=le*u; return (rx*q+sx*lat,h+.092*(1-u)-.018*math.sin(u*math.pi)-.017*u+off,rz*q+sz*lat)
   # Alternating irregular needles at underside of each branch; denser on the lower layers.
   z=v(.68,0)[2]; shade=.80-.16*rx+.10*rz+r.uniform(-.06,.06)
   top=[v(0,0,.025),v(.42,-side*.57,.015),v(.82,-side*.65),v(1.02,0,.003),v(.80,side*.8),v(.47,side*.68,.017)]
   edge=[]
   for l in range(11):
    vv=-1+2*l/10; edge.append(v(.77+.22*(1-abs(vv))+r.uniform(-.025,.019),vv*side*.68,-r.uniform(.012,.037)*(1-t*.6)))
   faces.append((h*.42+z,top[:2]+edge+top[-1:],col((28,61,62),shade)))
   # Distinct overlapping tufts of snow on the windward crown, not a uniform cone.
   for m in range(3):
    sgn=(-1 if m<1 else 1)
    c=(m-1)*side*.37
    poly=[v(.20,c,.024),v(.44,c-side*.29,.020),v(.76,c-side*.31,.015),v(.91+r.random()*.10,c,.009),v(.72,c+side*.28,.016),v(.42,c+side*.32,.022)]
    if r.random()<.92: faces.append((h*.42+z+.004+m*.0001,poly,col((163,191,207),shade*r.uniform(.88,1.08))))
    if r.random()<.47: faces.append((h*.42+z+.007+m*.0001,[v(.36,c,.025),v(.55,c+side*.12,.023),v(.90,c,.013),v(.58,c-side*.09,.024)],col((218,225,224),shade)))
 for z,poly,c in sorted(faces,key=lambda a:a[0]):d.polygon([px(v) for v in poly],fill=c)
 out=out.resize((W,H),Image.Resampling.LANCZOS);im.alpha_composite(out,(W*vi,0))
im.save(Path(__file__).resolve().parent.parent/'artwork'/'spruce-study.webp',quality=90,method=6)
