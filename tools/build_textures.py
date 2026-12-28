"""Original procedural PBR textures. usage: python3 build_textures.py <three/examples/textures> <outdir>"""
import sys,numpy as np
from PIL import Image,ImageDraw
from scipy.ndimage import gaussian_filter as gf, map_coordinates
SRC,OUT=sys.argv[1:3];S=1024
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
# three.js example floor boards + bricks, graded down
def grade(src,n,t,sat,h=None,k=3):
    im=np.asarray(Image.open(f'{SRC}/{src}').convert('RGB').resize((S,S))).astype(float)/255;l=im.mean(2,keepdims=True);c=(l+(im-l)*sat)*t*(1+F(701)[...,None]*.12)
    hh=np.asarray(Image.open(f'{SRC}/{h}').convert('L').resize((S,S))).astype(float)/255 if h else im.mean(2);save(n,c,hh,k)
grade('hardwood2_diffuse.jpg','floor',np.array([.62,.55,.48]),.75,'hardwood2_bump.jpg',5);grade('brick_diffuse.jpg','brick',np.array([.62,.58,.54]),.5,'brick_bump.jpg',4)
# grandmotherly quilt
qx=(xx*6).astype(int);qy=(yy*6).astype(int);pal=np.array([C(108,92,78),C(92,44,40),C(62,72,80),C(126,112,86),C(74,62,58)]);id_=np.random.default_rng(3).integers(0,5,(6,6))[qy,qx]
fx_=xx*6%1;fy_=yy*6%1;tri=(fx_>fy_);c=pal[id_]*np.where(tri,1,.72)[...,None];e=np.minimum(np.minimum(fx_,1-fx_),np.minimum(fy_,1-fy_));st=np.clip((.03-e)*50,0,1);c*=(1-st*.5)[...,None]*(1+N(1,801)*.07+F(802)*.16)[...,None];save('quilt',c,gf(np.minimum(e*8,1),3)*2+N(14,803)*.25,2.2)
