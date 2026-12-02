"""מייצר 'צילומי אור': אור חלון וצללי עלים על קיר טיח חם. python3 light.py <out-dir>"""
import sys, math, random
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

def hexrgb(h): h=h.lstrip('#'); return np.array([int(h[i:i+2],16) for i in (0,2,4)],float)

def leaves(draw, rnd, W, H, n_branches, scale, fill):
    for _ in range(n_branches):
        x,y=rnd.uniform(-.1,1.1)*W, rnd.uniform(-.1,1.1)*H
        ang=rnd.uniform(0,2*math.pi); L=rnd.uniform(.35,.8)*W
        steps=int(L/(14*scale))
        for i in range(steps):
            ang+=rnd.uniform(-.08,.08)
            x+=math.cos(ang)*14*scale; y+=math.sin(ang)*14*scale
            draw.line([(x,y),(x-math.cos(ang)*14*scale,y-math.sin(ang)*14*scale)],fill=fill,width=max(2,int(3*scale)))
            if i%2==0:
                for side in (-1,1):
                    a=ang+side*rnd.uniform(.5,1.1); l=rnd.uniform(34,62)*scale; w=l*.34
                    cx,cy=x+math.cos(a)*l*.55,y+math.sin(a)*l*.55
                    pts=[]
                    for t in np.linspace(0,2*math.pi,24):
                        px,py=math.cos(t)*l*.5, math.sin(t)*w*.5*(1-.35*math.cos(t))
                        pts.append((cx+px*math.cos(a)-py*math.sin(a), cy+px*math.sin(a)+py*math.cos(a)))
                    draw.polygon(pts,fill=fill)

def make(path, W=1600, H=2000, seed=1, window=True, skew=.35, panes=(2,3), win_box=(.12,.05,.95,.9),
         n_leaf=5, leaf_scale=1.6, shadow='#CBB2A0', light='#F7E9DA', tint=None, blur=26, glow=.0):
    rnd=random.Random(seed)
    m=Image.new('L',(W,H),0); d=ImageDraw.Draw(m)
    if window:
        x0,y0,x1,y1=[v*s for v,s in zip(win_box,(W,H,W,H))]
        cols,rows=panes; gap=W*.022
        pw=(x1-x0-gap*(cols-1))/cols; ph=(y1-y0-gap*(rows-1))/rows
        for c in range(cols):
            for r in range(rows):
                ax=x0+c*(pw+gap); ay=y0+r*(ph+gap)
                sh=lambda yy: (yy-y0)*skew
                d.polygon([(ax+sh(ay),ay),(ax+pw+sh(ay),ay),(ax+pw+sh(ay+ph),ay+ph),(ax+sh(ay+ph),ay+ph)],fill=255)
    else:
        d.rectangle([0,0,W,H],fill=255)
    m=m.filter(ImageFilter.GaussianBlur(blur))
    # צללי עלים בשתי רמות חדות
    for sc,bl,amt in ((leaf_scale,14,190),(leaf_scale*1.4,34,120)):
        lm=Image.new('L',(W,H),0); leaves(ImageDraw.Draw(lm),rnd,W,H,n_leaf,sc,amt)
        lm=lm.filter(ImageFilter.GaussianBlur(bl))
        m=Image.fromarray(np.clip(np.asarray(m,float)-np.asarray(lm,float),0,255).astype(np.uint8))
    a=np.asarray(m,float)[...,None]/255.
    a=a**.85
    S,Lc=hexrgb(shadow),hexrgb(light)
    img=S*(1-a)+Lc*a
    # גרדיאנט אור כללי + ויניֶט עדין
    yy,xx=np.mgrid[0:H,0:W]
    g=1-.10*((xx/W-.3)**2+(yy/H-.25)**2)
    img*=g[...,None]
    if tint is not None: img=img*.85+hexrgb(tint)*.15
    img+=np.random.default_rng(seed).normal(0,3.2,(H,W,1))
    Image.fromarray(np.clip(img,0,255).astype(np.uint8)).save(path,quality=92)

out=sys.argv[1]
make(f'{out}/light-1.jpg',seed=3)                                                    # חלון + עלים, אנכי
make(f'{out}/light-2.jpg',seed=11,window=False,n_leaf=7,leaf_scale=2.4,blur=0)        # עלים מקרוב
make(f'{out}/light-3.jpg',seed=5,panes=(1,2),win_box=(.38,.0,.86,1.05),skew=.5,n_leaf=2,leaf_scale=1.2) # קרן אור אחת
make(f'{out}/light-4.jpg',seed=8,shadow='#6E4A3A',light='#D9A989',panes=(2,2),win_box=(.2,.15,.9,.8),n_leaf=4) # טרקוטה, לעמודים כהים
make(f'{out}/light-wide.jpg',W=2000,H=1300,seed=21,panes=(3,2),win_box=(.05,.08,.92,.92),skew=.25,n_leaf=4)

# גרסת "שעת זהב": ניגוד חזק, צללים חדים יותר
make(f'{out}/gold-1.jpg',W=1800,H=1500,seed=31,panes=(2,2),win_box=(.18,-.05,.98,.95),skew=.42,
     n_leaf=5,leaf_scale=2.0,shadow='#A9826C',light='#F6D7B6',blur=9)
make(f'{out}/gold-2.jpg',W=1800,H=1500,seed=44,window=False,n_leaf=8,leaf_scale=2.8,
     shadow='#B08A73',light='#F5DCC0',blur=0)
