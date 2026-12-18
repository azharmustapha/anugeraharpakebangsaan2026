# Jana video latar kilauan bergelung untuk tayangan skrin penuh.
# Guna: python3 scripts/jana-latar-kilauan.py public/arpa-latar-tayangan.webp public/arpa-latar-tayangan.mp4 (perlu numpy, scipy, Pillow, ffmpeg)
import numpy as np, subprocess, sys
from PIL import Image, ImageFilter
W,H=1920,1080; FPS=24; T=30; N=FPS*T
src=Image.open(sys.argv[1]).convert('RGB').resize((W,H),Image.LANCZOS)
base=np.asarray(src,dtype=np.float32)/255
# --- buih biru: kesan, buang dari latar, simpan sebagai sprite ---
from scipy import ndimage as nd
R_,G_,B_=base[...,0],base[...,1],base[...,2]
lab,_=nd.label((G_>0.45)&(B_>0.75)&(R_<0.45))
bub=[]
for i,sl in enumerate(nd.find_objects(lab)):
    y0,y1,x0,x1=sl[0].start,sl[0].stop,sl[1].start,sl[1].stop
    h,w=y1-y0,x1-x0
    if y0<500 or h<15 or w>3*h or (lab[sl]==i+1).sum()<200: continue
    cy=(y0+y1)/2; r=h/2
    cx=(x0+x1)/2 if w>h*0.8 else (x1-r if x0==0 else x0+r)
    bub.append([cx,cy,r,w>h*0.8])
yy,xx=np.mgrid[0:H,0:W].astype(np.float32)
hole=np.zeros((H,W),np.float32)
for cx,cy,r,_f in bub: hole=np.maximum(hole,((np.hypot(xx-cx,yy-cy)<r*2.0)).astype(np.float32))
keep=1-hole
num=nd.gaussian_filter(base*keep[...,None],(40,40,0)); den=nd.gaussian_filter(keep,40)[...,None]
fill=num/np.maximum(den,1e-4)
soft=nd.gaussian_filter(hole,4)[...,None]
orig=base.copy()
base=base*(1-soft)+fill*soft
blur=nd.gaussian_filter(base,(6,6,0))
def cut(cx,cy,r):
    R2=int(r*2.2); a,b,c,d=int(cy)-R2,int(cy)+R2+1,int(cx)-R2,int(cx)+R2+1
    spr=np.clip(orig[a:b,c:d]-base[a:b,c:d],0,1)
    yy2,xx2=np.mgrid[a:b,c:d]; fall=np.clip((r*2.1-np.hypot(xx2-cx,yy2-cy))/(r*0.6),0,1)
    return spr*fall[...,None]
full=[b for b in bub if b[3]]
ref=max(full,key=lambda b:b[2])
refspr=cut(*ref[:3])
def scaled(r):
    s=refspr.shape[0]*r/ref[2]; n=max(9,int(s)|1)
    return np.stack([np.asarray(Image.fromarray((refspr[...,k]*255).astype(np.uint8)).resize((n,n),Image.LANCZOS),np.float32)/255 for k in range(3)],-1)
rng0=np.random.default_rng(11)
sprites_b=[]
for cx,cy,r,f in bub:
    sp=cut(cx,cy,r) if f else scaled(r)
    sprites_b.append((cx,cy,r,sp))
for _ in range(8):   # buih tambahan supaya skrin kekal hidup
    r=float(rng0.uniform(6,22)); sprites_b.append((float(rng0.uniform(40,W-40)),float(rng0.uniform(0,H)),r,scaled(r)))
bphase=rng0.uniform(0,2*np.pi,len(sprites_b)); bsway=rng0.uniform(10,28,len(sprites_b))
def paste(dst,sp,x,y,g):
    h,w=sp.shape[:2]; x0,y0=int(round(x))-w//2,int(round(y))-h//2
    a0,b0=max(0,y0),max(0,x0); a1,b1=min(H,y0+h),min(W,x0+w)
    if a0>=a1 or b0>=b1: return
    dst[a0:a1,b0:b1]+=sp[a0-y0:a1-y0,b0-x0:b1-x0]*g
hi=np.clip(base-blur,0,1)              # titik kilauan dalam gambar
lum=hi.max(axis=2)
rng=np.random.default_rng(7)
# medan fasa per sel 6px supaya setiap titik berkelip pada masa berbeza
cell=6; ph=rng.uniform(0,2*np.pi,(H//cell+1,W//cell+1)).astype(np.float32)
ph=np.repeat(np.repeat(ph,cell,0),cell,1)[:H,:W]
spd=rng.choice([1,2],size=ph.shape).astype(np.float32)  # kelajuan (kitaran per gelung)
# bintang kerlip: pilih titik paling terang
ys,xs=np.where(lum>np.percentile(lum,99.93))
idx=rng.choice(len(ys),size=min(45,len(ys)),replace=False)
stars=[(xs[i],ys[i],rng.uniform(0,1),rng.uniform(14,34)) for i in idx]
def star_sprite(r):
    s=int(r*2+1); y,x=np.mgrid[-r:r+1,-r:r+1].astype(np.float32)
    d=np.hypot(x,y)/r
    a=np.exp(-(np.abs(y)*6/r)**2)*np.clip(1-np.abs(x)/r,0,1)**2+np.exp(-(np.abs(x)*6/r)**2)*np.clip(1-np.abs(y)/r,0,1)**2
    a+=np.exp(-(d*4)**2)*1.2
    return np.clip(a,0,1.6)
sprites={}
# zarah emas naik perlahan
P=70; px=rng.uniform(0,W,P); py0=rng.uniform(0,H,P); pr=rng.uniform(1.2,3.2,P); pk=rng.integers(1,3,P)
pcol=np.array([1.0,0.85,0.55],np.float32)
line_y=int(H*0.825)
cmd=['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','-',
     '-c:v','libx264','-preset','slow','-crf','27','-pix_fmt','yuv420p','-movflags','+faststart','-an',sys.argv[2]]
ff=subprocess.Popen(cmd,stdin=subprocess.PIPE)
for f in range(N):
    t=f/N
    g=0.5+0.5*np.sin(2*np.pi*spd*t+ph)          # 0..1
    frame=base+hi*(g[...,None]*1.6-0.5)        # titik berkelip
    add=np.zeros_like(base)
    for (x,y,o,r) in stars:
        k=np.sin(np.pi*((t+o)%1.0)*2)           # muncul & hilang sekali setiap gelung
        if k<=0: continue
        r=int(r); spr=sprites.setdefault(r,star_sprite(r))
        x0,y0=x-r,y-r; x1,y1=x+r+1,y+r+1
        sx0,sy0=max(0,-x0),max(0,-y0); x0,y0=max(0,x0),max(0,y0); x1,y1=min(W,x1),min(H,y1)
        add[y0:y1,x0:x1]+=spr[sy0:sy0+(y1-y0),sx0:sx0+(x1-x0),None]*np.array([0.85,0.92,1.0],np.float32)*(k**2)*0.9
    # sapuan cahaya pada garis ufuk
    cx=(t*1.0)%1.0*(W*1.6)-W*0.3
    band=np.exp(-((xx[line_y-40:line_y+40]-cx)/220)**2)*np.exp(-((yy[line_y-40:line_y+40]-line_y)/5)**2)
    add[line_y-40:line_y+40]+=band[...,None]*np.array([0.6,0.8,1.0],np.float32)*0.9
    # zarah emas
    for i in range(P):
        y=(py0[i]-t*pk[i]*H*0.35)%H; x=px[i]+12*np.sin(2*np.pi*(t*pk[i])+i)
        r=pr[i]; xi,yi=int(x),int(y); R=int(r*4)
        a0,a1,b0,b1=max(0,yi-R),min(H,yi+R+1),max(0,xi-R),min(W,xi+R+1)
        if a0>=a1 or b0>=b1: continue
        d2=(yy[a0:a1,b0:b1]-y)**2+(xx[a0:a1,b0:b1]-x)**2
        tw=0.55+0.45*np.sin(2*np.pi*(t*3)+i*1.7)
        add[a0:a1,b0:b1]+=np.exp(-d2/(2*r*r))[...,None]*pcol*0.75*tw
    # buih terapung naik (satu pusingan penuh setiap gelung) sambil berayun
    for j,(cx,cy,r,sp) in enumerate(sprites_b):
        span=H+sp.shape[0]
        y=(cy-t*span+sp.shape[0]/2)%span-sp.shape[0]/2
        x=cx+bsway[j]*np.sin(2*np.pi*3*t+bphase[j])
        paste(add,sp,x,y,0.9+0.15*np.sin(2*np.pi*5*t+bphase[j]))
    out=np.clip(frame+add,0,1)
    ff.stdin.write((out*255+0.5).astype(np.uint8).tobytes())
ff.stdin.close(); ff.wait()
