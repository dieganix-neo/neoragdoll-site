# draws art/leaves.png: a loose twig of oak leaves, used on every card of the tree
import math, random
from PIL import Image, ImageDraw, ImageFilter
random.seed(5); S=2048; im=Image.new("RGBA",(S,S),(70,120,48,0))
def leaf(cx,cy,a,L,c):
    p=[]; n=60
    for s in (1,-1):
        r=range(n+1) if s==1 else range(n,-1,-1)
        for i in r:
            t=i/n; w=math.sin(math.pi*min(1,t*1.02)**0.85)*0.27*(0.72+0.34*abs(math.sin(t*math.pi*3.6))**0.8)*(0.55+0.6*t)
            x,y=t*L,s*w*L; p.append((cx+x*math.cos(a)-y*math.sin(a),cy+x*math.sin(a)+y*math.cos(a)))
    l=Image.new("RGBA",(S,S),c+(0,)); d=ImageDraw.Draw(l); d.polygon(p,fill=c+(255,))
    v=tuple(min(255,int(k*1.13)) for k in c); d.line([(cx,cy),(cx+L*.93*math.cos(a),cy+L*.93*math.sin(a))],fill=v+(255,),width=9)
    im.alpha_composite(l)
C=[(88,142,58),(104,158,66),(122,172,74),(76,128,52),(134,180,82)]
for k in range(46):
    r=S*0.36*math.sqrt(random.random()); t=random.random()*6.283; a=t+random.uniform(-.9,.9)
    leaf(S/2+r*math.cos(t)*.85,S/2+r*math.sin(t)*.85,a,random.uniform(270,400),C[min(4,int(k/46*3)+random.randint(0,2))])
o=im.resize((512,512),Image.LANCZOS)
# colour under the see-through parts too, so no dark rims
bg=Image.new("RGB",(512,512),(98,150,62)); r=bg.copy(); r.paste(o.convert("RGB"),mask=o.split()[3]); r.putalpha(o.split()[3]); r.save("art/leaves.png")
