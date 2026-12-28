"""Builds Edith (mesh, rig, expressions, hair, nightgown, skin) from MakeHuman CC0 data.
usage: python3 build_edith.py <makehuman/data> <skin_diffuse.png> <outdir>"""
import json,sys,os,base64
import numpy as np
from PIL import Image,ImageFilter
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter
MH,SKIN,OUT=sys.argv[1:4]
rng=np.random.default_rng(13)
V=[];VT=[];G={};cur=None
for l in open(f'{MH}/3dobjs/base.obj'):
    p=l.split()
    if not p:continue
    if p[0]=='v':V.append([float(x) for x in p[1:4]])
    elif p[0]=='vt':VT.append([float(x) for x in p[1:3]])
    elif p[0]=='g':cur=p[1]
    elif p[0]=='f':G.setdefault(cur,[]).append([tuple(int(x) if x else 1 for x in (q.split('/')+['1'])[:2]) for q in p[1:]])
V=np.array(V);VT=np.array(VT)
def target(path):
    d=np.zeros_like(V)
    for l in open(f'{MH}/targets/{path}.target'):
        if l[0]=='#' or not l.strip():continue
        p=l.split();d[int(p[0])]=[float(x) for x in p[1:4]]
    return d
T=[('macrodetails/caucasian-female-old',1),
('macrodetails/universal-female-old-minmuscle-minweight',.85),('macrodetails/universal-female-old-averagemuscle-minweight',.15),
('macrodetails/height/female-old-minmuscle-minweight-maxheight',.42),
('head/head-age-incr',1.0),('head/head-fat-decr',.75),('head/head-scale-vert-incr',.25),
('cheek/l-cheek-inner-decr',.9),('cheek/r-cheek-inner-decr',.9),('cheek/l-cheek-volume-decr',.9),('cheek/r-cheek-volume-decr',.9),
('cheek/l-cheek-bones-incr',.5),('cheek/r-cheek-bones-incr',.55),
('nose/nose-hump-incr',.45),('nose/nose-point-down',.5),('nose/nose-scale-vert-incr',.35),('nose/nose-point-width-decr',.3),
('mouth/mouth-scale-horiz-incr',.5),('mouth/mouth-upperlip-volume-decr',.9),('mouth/mouth-lowerlip-volume-decr',.8),('mouth/mouth-angles-down',.6),
('mouth/mouth-laugh-lines-in',.7),('neck/neck-scale-vert-incr',.4),('neck/neck-scale-horiz-decr',.4)]
for s in 'lr':
    for n,w in ((f'eyes/{s}-eye-bag-incr',.9),(f'eyes/{s}-eye-bag-in',.5),(f'eyes/{s}-eye-scale-incr',.25),(f'eyes/{s}-eye-push1-in',.3)):
        if os.path.exists(f'{MH}/targets/{n}.target'):T.append((n,w))
for n,w in T:V=V+w*target(n)
U='expression/units/caucasian/'
def mix(*a):
    d=0
    for n,w in a:d=d+w*target(U+n)/10
    return d
morphs={
'scream':mix(('mouth-open',1.6),('mouth-upward-retraction',.55),('mouth-retraction',.4),('eye-left-opened-up',1),('eye-right-opened-up',1),('eyebrows-left-down',.8),('eyebrows-right-down',.8),('nose-compression',.8),('neck-platysma',1)),
'grin':mix(('mouth-corner-puller',1.0),('mouth-parling',.5),('eye-left-opened-up',.7),('eye-right-opened-up',.7),('eyebrows-left-inner-up',.5),('eyebrows-right-inner-up',.5)),
'mouth':mix(('mouth-open',.6)),
'blink':mix(('eye-left-closure',1),('eye-right-closure',1)),
'brow':mix(('eyebrows-left-down',1),('eyebrows-right-down',1),('nose-compression',.4))}
body_v=np.unique([c[0]-1 for f in G['body'] for c in f])
ymin=V[body_v,1].min()
def tom(p):return (p-np.array([0,ymin,0]))/10
VM=tom(V)
# ---- rig
R=json.load(open(f'{MH}/rigs/default.mhskel'));W=json.load(open(f'{MH}/rigs/default_weights.mhw'))['weights']
B=R['bones'];J=R['joints']
def keep(b):
    if b in('root','head','jaw','eye.L','eye.R'):return True
    s=b.split('.')[0]
    return s in('spine05','spine04','spine03','spine02','spine01','neck01','neck02','neck03','clavicle','shoulder01','upperarm01','lowerarm01','wrist','upperleg01','lowerleg01','foot') or (s.startswith('finger'))
def anc(b):
    while not keep(b):b=B[b]['parent']
    return b
order=[]
def add(b):
    if b in order:return
    p=B[b]['parent']
    if p:add(anc(p))
    order.append(b)
for b in B:
    if keep(b):add(b)
jp=lambda n:VM[J[n]].mean(0)
bones=[dict(name=b.replace('.','_'),parent=(order.index(anc(B[b]['parent'])) if B[b]['parent'] else -1),pos=[round(float(x),5) for x in jp(B[b]['head'])],tail=[round(float(x),5) for x in jp(B[b]['tail'])]) for b in order]
WM=np.zeros((len(V),len(order)))
for b,l in W.items():
    if b in B:
        k=order.index(anc(b))
        for i,w in l:WM[i,k]+=w
# eyes & teeth rigid
def rigid(gr,b):
    ix=np.unique([c[0]-1 for f in G[gr] for c in f]);WM[ix]=0;WM[ix,order.index(b)]=1
rigid('helper-l-eye','eye.L');rigid('helper-r-eye','eye.R');rigid('helper-upper-teeth','head');rigid('helper-lower-teeth','jaw');rigid('helper-tongue','jaw')
bad=WM.sum(1)<1e-6
if bad.any():
    ok=np.where(~bad)[0];_,n=cKDTree(VM[ok]).query(VM[bad]);WM[bad]=WM[ok[n]]
def top4(w):
    i=np.argsort(-w,1)[:,:4];x=np.take_along_axis(w,i,1);x/=x.sum(1,keepdims=True);return i.astype(np.uint8),x
def vnorm(P,tris):
    n=np.zeros_like(P);t=np.asarray(tris);c=np.cross(P[t[:,1]]-P[t[:,0]],P[t[:,2]]-P[t[:,0]])
    for k in range(3):np.add.at(n,t[:,k],c)
    return n/np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-12)
def b64(a):return base64.b64encode(np.ascontiguousarray(a).tobytes()).decode()
parts={}
def emit(name,P,N,UV,I,WW,col=None,mor=None):
    bi,bw=top4(WW)
    d=dict(n=len(P),p=b64(P.astype('<f4')),nr=b64((np.clip(N,-1,1)*127).astype('i1')),uv=b64(UV.astype('<f4')),i=b64(I.astype('<u2' if len(P)<65536 else '<u4')),wide=len(P)>=65536,bi=b64(bi),bw=b64((bw*255+.5).astype('u1')))
    if col is not None:d['c']=b64((np.clip(col,0,1)*255).astype('u1'))
    if mor:d['m']={k:dict(d=b64((a[0]*20000).round().astype('<i2')),n=b64((np.clip(a[1],-1,1)*127).astype('i1'))) for k,a in mor.items()}
    parts[name]=d;print(name,len(P),len(I)//3)
def geom(groups,name,mor=False,filt=None,xform=None,col=None):
    F=[f for g in groups for f in G[g]]
    if filt:F=[f for f in F if filt(np.array([c[0]-1 for c in f]))]
    tri=[]
    for f in F:
        for k in range(1,len(f)-1):tri.append((f[0],f[k],f[k+1]))
    tv=np.array([[c[0]-1 for c in t] for t in tri]);N=vnorm(VM,tv)
    m={};ix=[]
    for t in tri:
        for c in t:ix.append(m.setdefault(c,len(m)))
    ks=list(m);vi=np.array([k[0]-1 for k in ks]);ti=np.array([k[1]-1 for k in ks])
    mm=None
    if mor:
        mm={}
        for k,d in morphs.items():mm[k]=(d[vi],(vnorm(VM+d,tv)-N)[vi])
    emit(name,VM[vi],N[vi],VT[ti],np.array(ix),WM[vi],None,mm);return tv,N
def shown(ix):
    p=VM[ix].mean(0);a=WM[ix][:,[i for i,b in enumerate(order) if b.split('.')[0] in('shoulder01','upperarm01','lowerarm01','wrist') or b.startswith('finger')]].sum(1).mean()
    return a>.5 or p[1]>jp(B['neck01']['head'])[1]-.075 or p[1]<jp(B['upperleg01.L']['head'])[1]-.3
BN=vnorm(VM,np.array([[f[a][0]-1 for a in t] for f in G['body'] for t in((0,1,2),(0,2,3))]));btv=np.array([[f[a][0]-1 for a in t] for f in G['body'] for t in((0,1,2),(0,2,3))])
geom(['body'],'body',True,shown)
geom(['helper-l-eye','helper-r-eye'],'eyes')
mt=np.unique([c[0]-1 for g in('helper-upper-teeth','helper-lower-teeth','helper-tongue') for f in G[g] for c in f])
geom(['helper-upper-teeth','helper-lower-teeth'],'teeth',True);geom(['helper-tongue'],'tongue',True)
# ---- nightgown
hj={b['name']:np.array(b['pos']) for b in bones}
hip=hj['upperleg01_L'][1];waist=hj['spine04'][1];neckY=hj['neck01'][1]
el=hj['lowerarm01_L'];wr=hj['wrist_L'];sh=hj['upperarm01_L']
axis=(wr-sh)/np.linalg.norm(wr-sh);armlen=np.linalg.norm(wr-sh)
def armt(p):q=p*np.array([np.sign(p[...,0:1])[...,0],1,1]) if p.ndim==1 else np.c_[np.abs(p[:,0]),p[:,1:]];return (q-sh)@axis
sk=[f for g in ['helper-skirt'] for f in G[g]];ti=[f for f in G['helper-tights']]
skv=np.unique([c[0]-1 for f in sk for c in f]);print('skirt y',VM[skv,1].min(),VM[skv,1].max(),'hip',hip,'neck',neckY,'waist',waist)
armw=WM[:,[i for i,b in enumerate(order) if b.split('.')[0] in('upperarm01','lowerarm01','wrist') or b.startswith('finger')]].sum(1)
def keepc(ix):
    p=VM[ix].mean(0);a=armw[ix].mean()
    if a>.5:return armt(p)<armlen*.93
    return hip-.06<p[1]<neckY-.004
F=[f for f in ti if keepc(np.array([c[0]-1 for c in f]))]+sk
tv=np.array([[f[a][0]-1 for a in t] for f in F for t in ((0,1,2),(0,2,3))])
CN=vnorm(VM,tv)
used=np.unique(tv);P=VM.copy()
isarm=(armw>.5)
off=np.where(isarm,.017,.009);at=armt(VM);off=np.where(isarm,off+.02*np.clip(at/armlen,0,1)**2,off)
P=P+CN*off[:,None]
issk=np.zeros(len(V),bool);issk[skv]=1
top=VM[skv,1].max();dp=np.clip((top-VM[:,1])/(top-VM[skv,1].min()),0,1)
ang=np.arctan2(VM[:,0],VM[:,2])
fold=np.sin(ang*11+1)*.6+np.sin(ang*17+2.3)*.4
rad=np.c_[np.sin(ang),0*ang,np.cos(ang)]
P=np.where(issk[:,None],P+rad*(fold*.022*dp**.8+.010-.033*dp)[:,None],P)
# subdivide once for smoother folds
def subdiv(P,W,t):
    e={};P=list(P);W=list(W);o=[]
    def mid(a,b):
        k=(min(a,b),max(a,b))
        if k not in e:e[k]=len(P);P.append((P[a]+P[b])/2);W.append((W[a]+W[b])/2)
        return e[k]
    for a,b,c in t:
        x,y,z=mid(a,b),mid(b,c),mid(c,a);o+=[(a,x,z),(x,b,y),(z,y,c),(x,y,z)]
    return np.array(P),np.array(W),np.array(o)
mp={int(u):i for i,u in enumerate(used)};t2=np.vectorize(mp.get)(tv)
A=np.c_[isarm[used],issk[used]].astype(float)
P2,WA,t3=subdiv(P[used],np.c_[WM[used],A],t2);W2=WA[:,:-2];arm2=WA[:,-2]>.5
n0=vnorm(P2,t3)
for _ in range(2): # smooth cloth
    s=np.zeros_like(P2);c=np.zeros(len(P2))
    for a,b in((0,1),(1,2),(2,0)):
        np.add.at(s,t3[:,a],P2[t3[:,b]]);np.add.at(s,t3[:,b],P2[t3[:,a]]);np.add.at(c,t3[:,a],1);np.add.at(c,t3[:,b],1)
    P2=P2*.6+.4*s/c[:,None]
# loose, gathered bodice: relax the torso until no anatomy reads through, then add pleats
sk2=WA[:,-1]>.99;tm=np.clip(1-WA[:,-2],0,1)*(~sk2);ys=P2[:,1];tm=tm*np.clip((neckY+.02-ys)/.07,0,1)
O=P2.copy()
for _ in range(60):
    s=np.zeros_like(P2);c=np.zeros(len(P2))
    for a,b in((0,1),(1,2),(2,0)):
        np.add.at(s,t3[:,a],P2[t3[:,b]]);np.add.at(s,t3[:,b],P2[t3[:,a]]);np.add.at(c,t3[:,a],1);np.add.at(c,t3[:,b],1)
    P2=P2+(s/c[:,None]-P2)*(tm*.5)[:,None]
aa=np.arctan2(P2[:,0],P2[:,2]);rr=np.c_[np.sin(aa),0*aa,np.cos(aa)]
drop=np.clip((neckY-.06-ys)/.3,0,1);waistin=np.clip((ys-waist)/.1,0,1)
front=np.clip(np.cos(aa),0,1)
pl=np.sin(aa*19+np.sin(ys*9)*.8)*.0075+np.sin(aa*31+1)*.003
P2+=rr*(tm*(.022+.012*front+pl*(.4+drop))*(.35+.65*waistin))[:,None]
bt=cKDTree(VM[body_v]);dd_,ix=bt.query(P2);nn_=BN[body_v][ix];dp_=((P2-VM[body_v][ix])*nn_).sum(1);P2+=nn_*(np.clip(.008-dp_,0,.03)*(~sk2))[:,None]
P2+=n0*.003
n0=vnorm(P2,t3)
an=np.arctan2(P2[:,0],P2[:,2])
uv=np.where(arm2[:,None],np.c_[armt(P2),np.arctan2(P2[:,2]-sh[2],P2[:,1]-(sh[1]+axis[1]*armt(P2)))*.12],np.c_[an/(2*np.pi)*2,P2[:,1]])
ex=[];nv=len(P2);tt=t3.copy();mpx={}
for i,t in enumerate(tt):
    if arm2[t].any():continue
    u=uv[t,0]
    if u.max()-u.min()>1:
        for k in range(3):
            if uv[t[k],0]<0:
                if t[k] not in mpx:mpx[t[k]]=nv+len(ex);ex.append(t[k])
                tt[i,k]=mpx[t[k]]
ex=np.array(ex,int);uv2=uv[ex].copy();uv2[:,0]+=2
PP=np.r_[P2,P2[ex]];NN=np.r_[n0,n0[ex]];UU=np.r_[uv,uv2];WW=np.r_[W2,W2[ex]]
h=PP[:,1];dirt=np.clip((.55-h)/.5,0,1)[:,None]
nz=(np.sin(PP[:,0]*31+PP[:,1]*17)+np.sin(PP[:,2]*27-PP[:,1]*23)+np.sin(PP[:,0]*13+PP[:,2]*41))[:,None]/3
col=np.array([[.62,.58,.5]])*(1-.12*nz)*(1-dirt*.72)+dirt*np.array([[.05,.035,.02]])
# trims: rolled collar and a rope belt that follow the garment's open edges
def trim(tris,ylo,yhi,r,name_scale,seg=72,k=8):
    from collections import Counter
    c=Counter(tuple(sorted(e)) for t in tris for e in((t[0],t[1]),(t[1],t[2]),(t[2],t[0])))
    b=np.array(sorted({v for e,n in c.items() if n==1 for v in e}));b=b[(P2[b,1]>ylo)&(P2[b,1]<yhi)&~arm2[b]]
    ctr=P2[b].mean(0);a=np.arctan2(P2[b,0]-ctr[0],P2[b,2]-ctr[2]);o=np.argsort(a);th=np.linspace(-np.pi,np.pi,seg,endpoint=False)
    rad_=np.interp(th,a[o],np.hypot(P2[b,0]-ctr[0],P2[b,2]-ctr[2])[o],period=2*np.pi);y=np.interp(th,a[o],P2[b,1][o],period=2*np.pi)
    for _ in range(5):rad_=(np.roll(rad_,1)+rad_*2+np.roll(rad_,-1))/4;y=(np.roll(y,1)+y*2+np.roll(y,-1))/4
    return ctr,th,rad_,y
def addtrim(tr,rx,ry,dr,dy,tone,tile):
    global PP,NN,UU,tt,WW,col
    ctr,th,ra,y=tr;n=len(th);k=10;pts=[];nn=[];uu=[]
    for i in range(n+1):
        j=i%n;d=np.array([np.sin(th[j]),0,np.cos(th[j])])
        for q in range(k+1):
            f=q/k*2*np.pi;tw=1+.10*np.sin(f*2+i*1.1);pts.append(np.array([ctr[0],y[j]+dy,ctr[2]])+d*(ra[j]+dr)+d*np.cos(f)*rx*tw+np.array([0,np.sin(f)*ry*tw,0]));nn.append(d*np.cos(f)+np.array([0,np.sin(f),0]));uu.append([i/n*tile,1.2+q/k*.08])
    pts=np.array(pts);_,ix=cKDTree(P2).query(pts,k=6);b0=len(PP);T=[]
    for i in range(n):
        for q in range(k):a=b0+i*(k+1)+q;T+=[(a,a+k+1,a+1),(a+1,a+k+1,a+k+2)]
    PP=np.r_[PP,pts];NN=np.r_[NN,nn];UU=np.r_[UU,uu];WW=np.r_[WW,W2[ix].mean(1)];tt=np.r_[tt,T];col=np.r_[col,np.tile(tone,(len(pts),1))]
sf=np.array([WA[t,-1].min()>.99 for t in t3])
col=np.c_[col]
addtrim(trim(t3[~sf],neckY-.12,neckY+.1,0,0),.010,.014,.004,-.002,[.5,.46,.38],2)
addtrim(trim(t3[sf],top-.05,top+.05,0,0),.012,.026,.006,0,[.30,.24,.17],6)
emit('gown',PP,NN,UU,tt.reshape(-1),WW,np.c_[col,np.ones(len(col))])
# ---- hair: strips combed from the scalp with collision against body+gown
hw=WM[:,order.index('head')];hv=body_v[hw[body_v]>.6]
eyeL=hj['eye_L'];c=np.array([0,eyeL[1]+.035,eyeL[2]-.075]);print('eye',eyeL,'head c',c)
q=VM[hv]-c
scalp=hv[(q[:,1]>.046+q[:,2]*.40)|((q[:,2]<-.035)&(q[:,1]>-.075))]
scalp=scalp[(BN[scalp]*(VM[scalp]-c)).sum(1)>0]
ear=(np.abs(VM[scalp,0])>.066)&(VM[scalp,1]<c[1]-.0)&(VM[scalp,2]>c[2]-.03);scalp=scalp[~ear]
cp=np.r_[VM[body_v],P2];cn=np.r_[BN[body_v],n0];kd=cKDTree(cp)
hp=[];hn=[];hu=[];hi=[];hc=[];ho=[]
st=set(scalp.tolist());stri=np.array([t for t in btv if all(int(x) in st for x in t)])
ar=np.linalg.norm(np.cross(VM[stri[:,1]]-VM[stri[:,0]],VM[stri[:,2]]-VM[stri[:,0]]),axis=1)
NS=760;SEG=13
for s in range(NS):
    t=stri[rng.choice(len(stri),p=ar/ar.sum())];r=rng.dirichlet([1,1,1]);p=r@VM[t];n=r@BN[t];n/=np.linalg.norm(n)
    front=p[2]>c[2]+.03
    L=rng.uniform(.3,.6)*(.75 if front else 1);w0=rng.uniform(.007,.017)
    side=np.sign(p[0]+rng.normal()*.012) or 1
    over=rng.random()<.035 and front;d=n*.12+np.array([side*(.25 if over else .55),-.45,.1 if over else (-.75 if front else -.25)]);d/=np.linalg.norm(d)
    curl=rng.normal(size=3)*.16;base=len(hp);tile=rng.integers(0,4);cc=rng.uniform(.62,1.05)
    lay=rng.uniform(.002,.011)
    pts=[p.copy()]
    for k in range(SEG):
        g=min(1,.5+k*.2)
        d=d*(1-.42*g)+np.array([0,-1,0])*.42*g+curl*.35*np.sin(k*.9+s);d/=np.linalg.norm(d)
        p=p+d*L/SEG
        dist,ix=kd.query(p,k=4);nn=cn[ix].mean(0);nn/=np.linalg.norm(nn)
        dep=((p-cp[ix])*cn[ix]).sum(1).mean()
        if dep<lay+.002 and dist.min()<.06:p=p+nn*min(lay+.002-dep,.02)
        # part the hair off the middle of the face
        if not over and p[2]>c[2]+.04 and abs(p[0])<.058 and p[1]<c[1]+.03:p[0]+=(np.sign(p[0]) or side)*(.058-abs(p[0]))*.7
        pts.append(p.copy())
    pts=np.array(pts)
    for k in range(SEG+1):
        dd=pts[min(k+1,SEG)]-pts[max(k-1,0)];dd/=np.linalg.norm(dd)+1e-9
        _,ix=kd.query(pts[k]);out=pts[k]-c;out[1]*=.3;out=out/np.linalg.norm(out)+cn[ix]*.8;out/=np.linalg.norm(out)
        wv=np.cross(dd,out);wv/=np.linalg.norm(wv)+1e-9
        w=w0*(1-.55*(k/SEG)**2)
        for e in(-1,1):
            hp.append(pts[k]+wv*e*w);hn.append(out+wv*e*.35);hu.append([(tile+.5+e*.5)/4,1-k/SEG]);a=cc*(.55+.45*min(1,k/4));hc.append([a*.80,a*.79,a*.76,1])
            f=np.clip((c[1]-.13-pts[k][1])/.14,0,1);ww=np.zeros(len(order));ww[order.index('head')]=1-f*.75;ww[order.index('spine01')]=f*.75;ho.append(ww)
        if k<SEG:
            b=base+k*2;hi+=[b,b+1,b+2,b+1,b+3,b+2]
hn=np.array(hn);hn/=np.linalg.norm(hn,axis=1,keepdims=True)
emit('hair',np.array(hp),hn,np.array(hu),np.array(hi),np.array(ho),np.array(hc))
json.dump(dict(bones=bones,parts=parts,morphs=list(morphs)),open(f'{OUT}/edith.json','w'))
print('MB',os.path.getsize(f'{OUT}/edith.json')/1e6,'bones',len(bones),'height',VM[body_v,1].max())
# ---- skin
im=np.asarray(Image.open(SKIN).convert('RGB')).astype(float)/255
H=im.shape[0];lum=im.mean(2);hf=lum-gaussian_filter(lum,14);mf=lum-gaussian_filter(lum,50)
def noise(s,seed):
    r=np.random.default_rng(seed);n=gaussian_filter(r.normal(size=(H,H)),s,mode='wrap');return n/n.std()
g=lum[...,None]
o=g+(im-g)*.5; o=o*np.array([.86,.87,.83]); o=o+hf[...,None]*1.5+mf[...,None]*.35
mott=noise(28,1)*.025+noise(9,2)*.014
o+=mott[...,None]*np.array([.6,1.2,1.0])
spots=np.clip(noise(5,3)-2.0,0,1)[...,None];o-=spots*np.array([.16,.21,.22])
v=np.exp(-(noise(22,5)/.035)**2)*np.clip(noise(60,6),0,1);v=gaussian_filter(v,1.6)[...,None];o-=v*np.array([.16,.10,.045])
# darken eye sockets, lips, fingertips by UV position of the vertices
uvv={}
for f in G['body']:
    for a,b in f:uvv.setdefault(a-1,set()).add(b-1)
yy,xx=np.mgrid[0:H,0:H]
def stain(points,rad,amt,tint):
    m=np.zeros((H,H))
    for q in points:
        for tix in uvv.get(int(q),()):
            u,w=VT[tix];X=int(u*H);Y=int((1-w)*H)
            if 0<=X<H and 0<=Y<H:m[Y,X]=1
    m=gaussian_filter(m,rad);m=np.clip(m/m.max()*1.6,0,1)[...,None]*amt
    return m,np.array(tint)
def near(p,r):return [i for i in body_v if np.linalg.norm(VM[i]-p)<r]
eyes=near(eyeL+np.array([0,0,.012]),.030)+near(hj['eye_R']+np.array([0,0,.012]),.030)
m,t=stain(eyes,16,.72,[.20,.10,.11]);o=o*(1-m)+t*m
tips=[i for i in body_v if any(np.linalg.norm(VM[i]-np.array(b['tail']))<.017 for b in bones if b['name'].startswith('finger') and '-3' in b['name'])]
m,t=stain(tips,9,.75,[.10,.07,.06]);o=o*(1-m)+t*m
lp=hj['head']; 
Image.fromarray((np.clip(o,0,1)*255).astype('u1')).save(f'{OUT}/skin.jpg',quality=88)
hgt=hf*1.0+(lum-gaussian_filter(lum,4))*1.2+noise(1.6,9)*.006;hgt=gaussian_filter(hgt,.8)
gx=np.gradient(hgt,axis=1);gy=np.gradient(hgt,axis=0);k=9
n=np.dstack([-gx*k,gy*k,np.ones_like(gx)]);n/=np.linalg.norm(n,axis=2,keepdims=True)
Image.fromarray(((n*.5+.5)*255).astype('u1')).save(f'{OUT}/skin_n.jpg',quality=86)
# ---- hair strands texture (4 tiles)
S=1024;a=np.zeros((S,S));l=np.zeros((S,S));y=np.arange(S)/S
for tl in range(4):
    for k in range(46):
        x0=rng.uniform(.10,.90);x1=np.clip(x0+rng.normal()*.10,.04,.96);am=rng.uniform(0,.03);ph=rng.uniform(0,6);en=rng.uniform(.55,1);b=rng.uniform(.45,1)
        x=(tl+x0+(x1-x0)*y+am*np.sin(y*6+ph))/4*S;w=rng.uniform(.8,2.2)
        for dx in range(-4,5):
            xi=np.clip((x+dx).astype(int),0,S-1);c_=np.clip(w+.5-np.abs(xi-x),0,1)*(y<en)*np.clip((en-y)*8,0,1)
            r=np.arange(S);u=c_>a[r,xi];a[r,xi]=np.where(u,c_,a[r,xi]);l[r,xi]=np.where(u,b,l[r,xi])
lb=np.where(a>.05,l,.6)
Image.fromarray((np.dstack([lb,lb,lb,a])*255).astype('u1')).save(f'{OUT}/hair.png',optimize=True)
# ---- eye texture: painted milky eye. uv taken from helper eye
ev=np.array([[*VT[c_[1]-1],c_[0]-1] for f in G['helper-l-eye'] for c_ in f]);z=VM[ev[:,2].astype(int),2];fr=ev[z>z.max()-.0008]
print('eye uv front',fr[:4],'range',ev[:,:2].min(0),ev[:,:2].max(0))
