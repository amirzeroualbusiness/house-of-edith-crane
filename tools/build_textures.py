"""Original procedural PBR textures. usage: python3 build_textures.py <outdir>"""
import sys,numpy as np
from PIL import Image,ImageDraw
from scipy.ndimage import gaussian_filter as gf, map_coordinates
OUT=sys.argv[1];S=1024
def N(s,seed,sz=(S,S)):
    n=gf(np.random.default_rng(seed).normal(size=sz),s,mode='wrap');return n/n.std()
def F(seed,b=90):return sum(N(b/2**i,seed+i)*.55**i for i in range(6))/2
def save(n,rgb,h=None,k=3,rough=None):
    Image.fromarray((np.clip(rgb,0,1)*255).astype('u1')).save(f'{OUT}/{n}.jpg',quality=86)
    if h is not None:
        gx=(np.roll(h,-1,1)-np.roll(h,1,1))*k;gy=(np.roll(h,-1,0)-np.roll(h,1,0))*k
        q=np.dstack([-gx,gy,np.ones_like(h)]);q/=np.linalg.norm(q,axis=2,keepdims=True)
        Image.fromarray(((q*.5+.5)*255).astype('u1')).save(f'{OUT}/{n}_n.jpg',quality=84)
C=lambda *c:np.array(c)/255
yy,xx=np.mgrid[0:S,0:S]/S
mix=lambda a,b,t:a*(1-t[...,None])+b*t[...,None]
def damask(n,base,ink,seed):
    u=xx*4;v=yy*4
    def motif(u,v):
        x=(u%1)-.5;y=(v%1)-.5;r=np.hypot(x,y*.8);a=np.arctan2(x,y)
        pet=.30+.10*np.cos(a*6)+.05*np.cos(a*12+1);m=(r<pet*.95)&~((r>pet*.62)&(r<pet*.72))
        m&=~(r<.06);m|=(np.abs(np.abs(x)-.36-.05*np.sin(y*12.566))<.018)|(np.hypot(np.abs(x)-.36,np.abs(y)-.25)<.045)
        return m
    m=(motif(u,v+.5*(np.floor(u)%2))).astype(float);m=gf(m,1.3,mode='wrap')
    f=F(seed);fade=np.clip(.75+f*.35,.15,1);h=m*.35+N(1.2,seed+9)*.06
    c=mix(np.ones((S,S,3))*base,np.ones((S,S,3))*ink,m*fade)
    str_=(.94+.06*np.sin(xx*S/4*np.pi*.5));c*=str_[...,None];c*=(1+f*.13)[...,None]*(1+N(1,seed+3)*.025)[...,None]
    # torn patches showing plaster
    t=F(seed+40,120);tear=np.clip((t-1.05)*22,0,1);edge=np.clip(1-np.abs(t-1.05)*22,0,1)
    pl=np.ones((S,S,3))*C(150,138,118)*(1+F(seed+50)*.18)[...,None];c=mix(c,pl,tear);c=mix(c,np.ones((S,S,3))*C(196,184,158),edge*.6)
    save(n,c,h-tear*1.6,2.2)
damask('wall_green',C(84,92,70),C(47,58,44),10);damask('wall_red',C(104,58,48),C(66,30,27),30)
damask('wall_blue',C(108,118,122),C(74,86,96),60);damask('wall_ochre',C(132,108,68),C(92,70,42),80)
f=F(100);cr=np.abs(F(120,60));crack=np.clip(1-cr*26,0,1)*np.clip(F(130,150)+.2,0,1)
pl=np.ones((S,S,3))*C(148,140,124)*(1+f*.13)[...,None]*(1+N(1,111)*.03)[...,None];pl=mix(pl,pl*.35,crack);save('plaster',pl,f*.4+N(2,112)*.08-crack*1.2,2)
f=F(200,70);co=np.ones((S,S,3))*C(104,102,97)*(1+f*.22)[...,None]*(1+N(.8,201)*.07)[...,None];pit=np.clip(N(3,203)-2.1,0,1);co*=(1-pit*.6)[...,None];save('concrete',co,f*.5+N(1.5,204)*.12-pit*1.4,2)
# tiles 8x8 chequer
g=np.minimum(xx*8%1,yy*8%1);g=np.minimum(g,np.minimum(1-xx*8%1,1-yy*8%1));gr=np.clip((.035-g)*60,0,1);ch=((np.floor(xx*8)+np.floor(yy*8))%2)
rng=np.random.default_rng(5);tv=rng.uniform(.82,1.05,(8,8))[(yy*8).astype(int),(xx*8).astype(int)]
f=F(300);c=mix(np.ones((S,S,3))*C(168,160,140),np.ones((S,S,3))*C(44,42,40),ch)*(tv*(1+f*.1))[...,None];ck=np.clip(1-np.abs(F(310,70))*34,0,1)*np.clip(F(320,120),0,1);c=mix(c,np.ones((S,S,3))*C(40,34,26),np.maximum(gr,ck));save('tile',c,-gr*1.2-ck+tv*.8+N(3,303)*.03,2.4)
c=np.ones((S,S,3))*C(158,166,156)*(tv*(1+f*.08))[...,None];c=mix(c,np.ones((S,S,3))*C(58,50,38),gr);save('walltile',c,-gr*1.4+tv*.7,2.4)
# dark furniture wood
wx=xx*S+N(40,401)*10;gr=N(1,402,(S,S));gr=gf(gr,(60,.9),mode='wrap');gr/=gr.std();ring=np.sin(wx/22+N(80,403)*2.2+yy*3*0)
w=np.ones((S,S,3))*C(82,52,32)*(1+gr*.16+ring*.10+F(405)*.1)[...,None];sc=np.clip(gf(np.random.default_rng(7).normal(size=(S,S)),(1,14))*9-1.5,0,1);w=mix(w,np.ones((S,S,3))*C(140,104,72),sc*.35);save('wood',w,gr*.12+ring*.05-sc*.3,2.5)
# cloth
wv=np.sin(xx*S*np.pi/3)*np.sin(yy*S*np.pi/3);f=F(500);wr=N(26,510);c=np.ones((S,S,3))*C(214,206,188)*(1+wv*.06+f*.07+N(1,501)*.04)[...,None];save('cloth',c,wv*.12+wr*.9+f*.3,3)
# rug
r=np.ones((S,S,3))*C(86,24,22);d=np.minimum(np.minimum(xx,1-xx),np.minimum(yy,1-yy))
def ring_(a,b,col):
    global r;m=((d>a)&(d<b)).astype(float);r=mix(r,np.ones((S,S,3))*col,m)
ring_(0,.025,C(28,20,22));ring_(.05,.06,C(170,140,86));ring_(.06,.15,C(26,34,48));ring_(.15,.16,C(170,140,86))
bz=((d>.075)&(d<.135)&((np.sin(xx*88)*np.sin(yy*88))>.35)).astype(float);r=mix(r,np.ones((S,S,3))*C(160,124,72),bz)
R=np.hypot(xx-.5,yy-.5);A=np.arctan2(yy-.5,xx-.5)
for q,col in((.27,C(26,34,48)),(.24,C(166,134,82)),(.21,C(104,34,28)),(.13,C(26,34,48)),(.08,C(166,134,82))):
    m=(R<q*(1+.14*np.cos(A*8))).astype(float);r=mix(r,np.ones((S,S,3))*col,m)
fl=((np.sin(xx*60)*np.sin(yy*60)>.72)&(R>.33)&(d>.18)).astype(float);r=mix(r,np.ones((S,S,3))*C(150,112,66),fl)
r*=(1+N(1,601)*.12+F(602)*.22)[...,None];save('rug',r,N(1.2,603)*.4,2)
# floorboards: six boards across, staggered joints, own grain, gaps, nails and wear
B_=6;R_=np.random.default_rng(41);bi=(xx*B_).astype(int);fx0=xx*B_%1;off=R_.uniform(0,1,B_)[bi];vv=(yy+off)*1.0;seg=np.floor(vv*2).astype(int)%2;vy=vv*2%1
bid=bi*2+seg;tone=R_.uniform(.74,1.12,B_*2)[bid];hue=R_.uniform(-.04,.04,B_*2)[bid];sh=R_.integers(0,S,B_*2)[bid]
def look(a):return a[((yy*S).astype(int)+sh*3)%S,((xx*S).astype(int)+sh)%S]
gr=gf(np.random.default_rng(42).normal(size=(S,S)),(46,.8),mode='wrap');gr/=gr.std();g2=gf(np.random.default_rng(43).normal(size=(S,S)),(150,5),mode='wrap');g2/=g2.std()
ring=look(np.sin(xx*2*np.pi*22+N(70,44)*2.6+N(24,45)*.5));gr=look(gr);g2=look(g2)
kn=np.zeros((S,S))
for _ in range(9):
    cx,cy=R_.uniform(0,1,2);dx=(xx-cx+.5)%1-.5;dy=((yy-cy+.5)%1-.5)*.55;q=np.hypot(dx,dy);kn=np.maximum(kn,np.exp(-(q/.0085)**2)+.45*np.exp(-(q/.022)**2)*(.5+.5*np.sin(q*1500)))
gap=np.clip((.020-np.minimum(fx0,1-fx0))*110,0,1);end=np.clip((.0035-np.minimum(vy,1-vy))*420,0,1);cut=np.maximum(gap,end)
nail=np.zeros((S,S))
for a_ in(.2,.8):nail=np.maximum(nail,np.exp(-(np.hypot((fx0-a_)/B_,(np.minimum(vy,1-vy)-.022)/2)/.0030)**4))
wear=np.clip(F(46,130)*.6+.2,0,1);c=np.ones((S,S,3))*C(98,70,47)*(tone*(1+gr*.13+ring*.10+g2*.10+F(47)*.10))[...,None];c[...,0]*=1+hue;c[...,2]*=1-hue
c=mix(c,np.ones((S,S,3))*C(128,108,84)*(1+gr*.1)[...,None],wear*.42);c=mix(c,np.ones((S,S,3))*C(36,22,14),np.clip(kn,0,1)*.8);c=mix(c,np.ones((S,S,3))*C(14,10,8),np.maximum(cut*.93,nail*.8))
save('floor',c,gr*.10+ring*.06-kn*.25-cut*1.5-nail*.7+tone*.5,2.6)
# bricks: running bond, 4 x 12, each with its own colour, chips and soot
NX,NY=4,12;ry=(yy*NY).astype(int);ox=(xx*NX+(ry%2)*.5);cxi=np.floor(ox).astype(int)%NX;fx0=ox%1;fy0=yy*NY%1;R_=np.random.default_rng(51)
wob=N(5,52)*.012+N(16,53)*.012;ex=np.minimum(fx0,1-fx0)*(NY/NX)+wob;ey_=np.minimum(fy0,1-fy0)+wob;d=np.where((ex<.16)&(ey_<.16),.16-np.hypot(.16-ex,.16-ey_),np.minimum(ex,ey_))
br=np.clip((d-.075)*16,0,1);pal=np.array([C(112,62,48),C(96,50,40),C(124,76,58),C(84,52,46),C(104,72,60),C(72,46,42)]);id_=R_.integers(0,6,(NY,NX))[ry,cxi];tn=R_.uniform(.8,1.12,(NY,NX))[ry,cxi]
f=F(54);c=pal[id_]*(tn*(1+f*.12+N(2,55)*.09+N(.8,56)*.06))[...,None];chip=np.clip(N(6,57)-1.7,0,1);c=mix(c,c*.6+.07,chip)
mo=np.ones((S,S,3))*C(108,102,92)*(1+N(1.2,58)*.11+f*.12)[...,None];c=mix(mo,c,br);so=np.clip(F(59,120)*.6-.1,0,1);c=mix(c,c*.42,so*.8);ef=np.clip(F(60,60)-.95,0,1);c=mix(c,np.ones((S,S,3))*C(168,164,152),ef*.5)
l=c.mean(2,keepdims=True);c=(l+(c-l)*.62)*np.array([.72,.70,.67]);save('brick',c,np.clip((d-.05)*9,0,1)*1.5+N(2,55)*.10+tn*.5-chip*.9+f*.1,2.6)
# grandmotherly quilt
qx=(xx*6).astype(int);qy=(yy*6).astype(int);pal=np.array([C(108,92,78),C(92,44,40),C(62,72,80),C(126,112,86),C(74,62,58)]);id_=np.random.default_rng(3).integers(0,5,(6,6))[qy,qx]
fx_=xx*6%1;fy_=yy*6%1;tri=(fx_>fy_);c=pal[id_]*np.where(tri,1,.72)[...,None];e=np.minimum(np.minimum(fx_,1-fx_),np.minimum(fy_,1-fy_));st=np.clip((.03-e)*50,0,1);c*=(1-st*.5)[...,None]*(1+N(1,801)*.07+F(802)*.16)[...,None];save('quilt',c,gf(np.minimum(e*8,1),3)*2+N(14,803)*.25,2.2)
