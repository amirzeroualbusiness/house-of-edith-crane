"""Builds Edith (mesh, rig, expressions, hair, nightgown, skin) from MakeHuman CC0 mesh data; all textures are generated here.
usage: python3 build_edith.py <makehuman/data> <outdir>"""
import json,sys,os,base64
import numpy as np
from PIL import Image,ImageFilter
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter
MH,OUT=sys.argv[1:3]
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
# her cheeks are so hollow that the mouth lining would poke through them: narrow it, leaving the rim at the lips alone
_in=lambda t:.750<VT[t][0]<.935 and .003<VT[t][1]<.145
_hd=lambda f:VM[f[0][0]-1,1]>jp(B['neck02']['head'])[1]  # the left fingertips share this corner of the sheet
lin={q[0]-1 for f in G['body'] if _hd(f) and all(_in(q[1]-1) for q in f) for q in f};out_={q[0]-1 for f in G['body'] if not(_hd(f) and all(_in(q[1]-1) for q in f)) for q in f}
ring=lin&out_;dep={i:0 for i in ring};fr=set(ring);adj={}
for f in G['body']:
    for q in f:adj.setdefault(q[0]-1,set()).update(r[0]-1 for r in f)
for k in range(1,5):
    fr={j for i in fr for j in adj[i] if j in lin and j not in dep}
    for i in fr:dep[i]=k
for i in lin:
    k=min(dep.get(i,4),4)/4;VM[i,0]*=1-.42*k**.7
    for m_ in morphs.values():m_[i,0]*=1-.6*k
for g in('helper-upper-teeth','helper-lower-teeth'):
    for i in {q[0]-1 for f in G[g] for q in f}:
        a_=abs(VM[i,0]);VM[i,0]=np.sign(VM[i,0])*(a_ if a_<.012 else .012+(a_-.012)*.4)
print('mouth lining',len(lin),'rim',len(ring))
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
# ---- skin: painted entirely from her own geometry (no photo source). Every texel knows its 3D point, so nothing breaks at UV seams.
H=2048
def raster(att):
    out=np.zeros((H,H,att.shape[1]),np.float32);mask=np.zeros((H,H),bool)
    for f in G['body']:
        for k in range(1,len(f)-1):
            c=(f[0],f[k],f[k+1]);u=VT[[q[1]-1 for q in c]]*[H,-H]+[0,H];v=att[[q[0]-1 for q in c]]
            x0,y0=np.maximum(np.floor(u.min(0)).astype(int)-1,0);x1,y1=np.minimum(np.ceil(u.max(0)).astype(int)+1,H-1)
            if x1<=x0 or y1<=y0:continue
            X,Y=np.meshgrid(np.arange(x0,x1+1)+.5,np.arange(y0,y1+1)+.5);d=(u[1,1]-u[2,1])*(u[0,0]-u[2,0])+(u[2,0]-u[1,0])*(u[0,1]-u[2,1])
            if abs(d)<1e-9:continue
            a=((u[1,1]-u[2,1])*(X-u[2,0])+(u[2,0]-u[1,0])*(Y-u[2,1]))/d;b=((u[2,1]-u[0,1])*(X-u[2,0])+(u[0,0]-u[2,0])*(Y-u[2,1]))/d;g=1-a-b
            m=(a>-.02)&(b>-.02)&(g>-.02);out[y0:y1+1,x0:x1+1][m]=(a[...,None]*v[0]+b[...,None]*v[1]+g[...,None]*v[2])[m];mask[y0:y1+1,x0:x1+1]|=m
    return out,mask
from scipy.ndimage import map_coordinates,distance_transform_edt
tv0=np.array([[f[a][0]-1 for a in t] for f in G['body'] for t in((0,1,2),(0,2,3))]);VN=vnorm(VM,tv0)
E_=np.unique(np.sort(np.concatenate([tv0[:,[0,1]],tv0[:,[1,2]],tv0[:,[2,0]]]),1),axis=0)
lap=np.zeros_like(VM);cnt=np.zeros(len(VM))
for a,b in((0,1),(1,0)):np.add.at(lap,E_[:,a],VM[E_[:,b]]-VM[E_[:,a]]);np.add.at(cnt,E_[:,a],1)
lap/=np.maximum(cnt,1)[:,None];el=np.zeros(len(VM));np.add.at(el,E_[:,0],np.linalg.norm(VM[E_[:,0]]-VM[E_[:,1]],axis=1));np.add.at(el,E_[:,1],np.linalg.norm(VM[E_[:,0]]-VM[E_[:,1]],axis=1));el/=np.maximum(cnt,1)
cur_=np.clip((lap*VN).sum(1)/np.maximum(el,1e-6),-.6,.6)
MP,mask=raster(np.concatenate([VM,VN,cur_[:,None]],1));_,ii=distance_transform_edt(~mask,return_indices=True);MP=MP[ii[0],ii[1]]
P=MP[...,:3].astype(np.float64);NN=MP[...,3:6];cav=gaussian_filter(MP[...,6],2)
_g=np.random.default_rng(77).normal(size=(64,64,64)).astype(np.float32)
def n3(p,f,o=0):return map_coordinates(_g,[(p[...,i]*f+o*7.3+i*11.1)%64 for i in range(3)],order=1,mode='grid-wrap')
def fb(p,f,o=0,k=4):return sum(n3(p,f*2**i,o+i)*.55**i for i in range(k))
def ss(a,b,x):t=np.clip((x-a)/(b-a),0,1);return t*t*(3-2*t)
EL,ER=eyeL,hj['eye_R'];ey=(EL[1]+ER[1])/2;half=abs(EL[0]-ER[0])/2
mouthv=[i for i in body_v if abs(VM[i][0])<.004 and VM[i][2]>EL[2] and ey-.09<VM[i][1]<ey-.045]
mdv=morphs['mouth'];lipv=[i for i in body_v if np.linalg.norm(mdv[i])>0];lo=np.array([np.linalg.norm(mdv[i]) for i in mouthv])
nose=VM[max((i for i in body_v if abs(VM[i][0])<.01 and ey-.07<VM[i][1]<ey),key=lambda i:VM[i][2])]
srt=sorted(mouthv,key=lambda i:-VM[i][1]);ma=[i for i in srt if np.linalg.norm(mdv[i])<lo.max()*.5];mb=[i for i in srt if np.linalg.norm(mdv[i])>=lo.max()*.5]
my=(min(VM[i][1] for i in ma)+max(VM[i][1] for i in mb))/2;print('eye',ey,'half',half,'nose',nose,'mouth y',my)
w=np.stack([fb(P,90,s,3) for s in(1,5,9)],-1)*.0016;Q=P+w;x=Q[...,0];y=Q[...,1]-ey;ax=np.abs(x);side=np.where(x>0,1,-1)
front=ss(.05,.45,NN[...,2])*ss(-.16,-.13,y)*ss(EL[2]-.075,EL[2]-.045,P[...,2]);m_y=my-ey;n_y=nose[1]-ey
crease=np.zeros((H,H));fold=np.zeros((H,H))
def line(pts,wd,amt,soft=2.6):
    global crease,fold
    d=np.full((H,H),9.);t=np.zeros((H,H));L=len(pts)-1
    for i in range(L):
        a=np.array(pts[i]);b=np.array(pts[i+1])-a;q=np.clip(((ax-a[0])*b[0]+(y-a[1])*b[1])/(b@b),0,1);dd=np.hypot(ax-a[0]-q*b[0],y-a[1]-q*b[1]);m=dd<d;d=np.where(m,dd,d);t=np.where(m,(i+q)/L,t)
    tp=np.clip(np.sin(np.pi*np.clip(t*.9+.08,0,1)),0,1)**.6*amt*front;crease=np.maximum(crease,np.exp(-(d/wd)**2)*tp);fold=np.maximum(fold,np.exp(-(d/(wd*soft))**2)*tp)
def rep(s,p=7):return (.5+.5*np.cos(2*np.pi*s))**p
def addc(c,k=.5):
    global crease,fold
    crease=np.maximum(crease,c);fold=np.maximum(fold,c*k)
vary=np.clip(.62+.55*n3(P,60,20),.05,1)
addc(rep((y-.35*ax**2/.05+.0016*n3(P,45,3))/.0088)*ss(.022,.034,y)*(1-ss(.066,.082,y))*(1-ss(.045,.062,ax))*front*vary*.95)             # forehead
line([(.0065,.012),(.0085,.026),(.0075,.036)],.0011,.9);line([(.0,.004),(.004,.007),(.009,.006)],.001,.7)                          # frown, bridge
cx=ax-(half+.0165);r=np.hypot(cx,y+.001);a=np.arctan2(y+.001,cx);addc(rep(a*2.3+.25+n3(P,50,6)*.09,6)*ss(.001,.007,r)*(1-ss(.022,.042,r))*(1-ss(.75,1.25,np.abs(a)))*np.sqrt(front)*vary) # crow's feet
rx=np.hypot((ax-half)*.86,y);dn=ss(.1,.75,-y/np.maximum(rx,1e-5))
for rr,k in((.0185,.95),(.0235,.75),(.0290,.5)):addc(np.exp(-((rx-rr)/.0010)**2)*dn*front*k*vary)                                     # bags
addc(np.exp(-((rx-.0175)/.0011)**2)*ss(.1,.7,y/np.maximum(rx,1e-5))*front*.8)                                                          # lid fold
line([(.0165,n_y+.010),(.0225,n_y+.002),(.031,m_y+.012),(.0365,m_y-.004),(.037,m_y-.018)],.0015,1.15,3.4)                               # nasolabial
line([(.0275,m_y+.001),(.0300,m_y-.012),(.0285,m_y-.028)],.0012,1.);line([(.041,m_y+.008),(.0455,m_y-.012),(.043,m_y-.032)],.0011,.65);line([(.050,m_y+.016),(.0555,m_y-.008),(.052,m_y-.034)],.0010,.5)
line([(0,m_y-.0165),(.009,m_y-.0175),(.017,m_y-.0215)],.0014,.8)                                                                        # chin crease
mx=ax*.62;my_=y-m_y;rm=np.hypot(mx,my_);am=np.arctan2(my_,ax);addc(rep(am*5.2+n3(P,70,8)*.10,5)*ss(.002,.006,rm)*(1-ss(.012,.019,rm))*front*.8*vary) # lip lines
addc(rep((ax*.9+y*.42+n3(P,38,4)*.0016)/.0062,8)*ss(.036,.05,ax)*(1-ss(.0,.02,y))*ss(-.12,-.09,y)*ss(EL[2]-.09,EL[2]-.06,P[...,2])*.42*np.clip(n3(P,40,14)*.9+.3,0,1))     # cheeks
nk=ss(-.125,-.145,y)*ss(-.30,-.25,y)*ss(EL[2]-.17,EL[2]-.10,P[...,2]);addc(rep((y+ax*.30+n3(P,22,2)*.007+n3(P,60,7)*.002)/.021,16)*nk*.6*np.clip(n3(P,28,12)*.9+.35,0,1));cordx=ax-.012-(-.13-y)*.12;addc(np.exp(-(cordx/.006)**2)*nk*.22,1)
# hands: creases over the finger joints, tendons
hand=np.zeros((H,H));kn=np.zeros((H,H))
for b in bones:
    if b['name'].startswith('finger'):
        p0=np.array(b['pos']);ax_=np.array(b['tail'])-p0;L=np.linalg.norm(ax_);ax_/=L;d=P-p0;s=d@ax_;rad=np.linalg.norm(d-s[...,None]*ax_,axis=-1);m=(rad<.0125)&(np.abs(s)<.012);kn=np.maximum(kn,np.where(m,np.exp(-(s/.007)**2),0))
        crease=np.maximum(crease,np.where(m,rep((s+n3(P,150,3)*.0004)/.0030,3)*np.exp(-(s/.0052)**2)*.9,0));hand=np.maximum(hand,np.exp(-(np.linalg.norm(d,axis=-1)/.05)**2))
# crepe and pores everywhere
r1=np.clip(1-np.abs(n3(w*2+P*[1,.45,1],420,1))*2.4,0,1)**2;r2=np.clip(1-np.abs(n3(w*2+P,950,2))*2.2,0,1)**2;r3=np.clip(1-np.abs(n3(w*3+P*[.6,1,1],190,4))*4.5,0,1)**2
pore=np.clip(n3(P,1500,5)-.9,0,1);crepe=r1*.50+r2*.34+r3*.34
f1=fb(P,14,30);f2=fb(P,55,31);flush=np.zeros((H,H))
for c,rd,k in((nose,.016,1.1),((half+.016,ey-.035,nose[2]-.03),.026,.8),((-half-.016,ey-.035,nose[2]-.03),.026,.8)):flush+=np.exp(-(np.linalg.norm(P-np.array(c),axis=-1)/rd)**2)*k
ears=np.exp(-((np.abs(P[...,0])-.075)/.014)**2)*ss(-.075,-.05,y)*(1-ss(.02,.04,y));flush+=ears*.35+kn*.75
o=np.ones((H,H,3))*np.array([.735,.672,.600]);T_=lambda a,k:np.array(a)*k
o+=f1[...,None]*np.array([.022,.034,.034])+f2[...,None]*np.array([.014,.024,.024]);o-=np.clip(flush,0,1.2)[...,None]*np.array([.04,.125,.13])
vn=np.clip(1-np.abs(fb(P+w,26,40,2))*13,0,1)**1.5*np.clip(n3(P,9,41)*.8+.25+hand*.9,0,1);vn=gaussian_filter(vn,1.4);o-=vn[...,None]*np.array([.17,.085,.03])             # veins
thr=np.clip(n3(P,17,45),0,1)*np.clip(1-np.abs(n3(P+w,170,46))*7,0,1)*np.clip(flush+.1,0,1);o-=thr[...,None]*np.array([.03,.24,.22])                                          # broken capillaries
cell=fb(P+w*1.5,95,50,2);sp=ss(1.45,1.75,cell)*np.clip(.7+.5*n3(P,30,51),.2,1);s2=ss(1.95,2.15,fb(P,240,52,2));o-=(sp*.75+s2*.8)[...,None]*np.array([.19,.24,.25])            # age spots
o*=(1-crease*.50-fold*.16-crepe*.12-pore*.10)[...,None]*np.array([1,.985,.97])**(crease*3)[...,None];o*=(1-np.clip(cav,0,.35)*1.9)[...,None]*(1+np.clip(-cav,0,.3)*.35)[...,None]
sock=np.maximum(np.exp(-(np.linalg.norm((P-EL)*[1,1.12,.6],axis=-1)/.0215)**4),np.exp(-(np.linalg.norm((P-ER)*[1,1.12,.6],axis=-1)/.0215)**4))[...,None]*.74;o=o*(1-sock)+np.array([.21,.115,.12])*sock
lip=np.exp(-((ax/.026)**2+(my_/.0052)**2)**1.6)*front;o=o*(1-lip[...,None]*.62)+np.array([.36,.21,.20])*lip[...,None]*.62
tip=np.zeros((H,H))
for b in bones:
    if b['name'].startswith('finger') and '-3' in b['name']:tip=np.maximum(tip,np.exp(-(np.linalg.norm(P-np.array(b['tail']),axis=-1)/.0125)**3))
o=o*(1-tip[...,None]*.78)+np.array([.10,.07,.06])*tip[...,None]*.78
hl=ss(.060,.100,y+.35*np.clip(nose[2]-.02-P[...,2],0,.09)+f2*.009)*ss(-.10,-.07,y);strand=np.clip(.55+.5*n3(P*[1,.35,1],520,60),0,1);o=o*(1-hl[...,None]*.72)+np.array([.30,.28,.27])*(strand*hl)[...,None]*.72
u_=np.arange(H)/H;U_,V_=np.meshgrid(u_,u_)
for a,b,c,d in((.0,.355,.160,.462),(.750,.855,.935,.997)):m=(U_>a)&(U_<c)&(V_>b)&(V_<d)&(y>-.2);o[m]=np.array([.40,.13,.13])*(1+f2[m][...,None]*.12)                       # mouth and eye-socket linings
Image.fromarray((np.clip(o,0,1)*255).astype('u1')).save(f'{OUT}/skin.jpg',quality=88)
hgt=-(crease*.50+fold*.55+crepe*.17+pore*.16)+f2*.02+vn*.10*np.clip(hand*1.5,0,1)+sp*.04;hgt=gaussian_filter(hgt,.9)
gx=np.gradient(hgt,axis=1);gy=np.gradient(hgt,axis=0);k=4.2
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
