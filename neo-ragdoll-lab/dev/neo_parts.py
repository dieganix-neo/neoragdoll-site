# What turns the white body into Neo. Metres, y up, z forward, x his left.
import numpy as np,json,struct
from scipy import ndimage as nd
def cone(p,a,b,ra,rb):
    a=np.array(a,float);b=np.array(b,float);d=b-a;t=np.clip((p-a)@d/(d@d),0,1);return np.linalg.norm(p-a-t[:,None]*d,axis=1)-(ra+(rb-ra)*t)
def ell(p,c,r):
    r=np.array(r,float);q=p-np.array(c,float);k0=np.linalg.norm(q/r,axis=1);k1=np.linalg.norm(q/(r*r),axis=1);return k0*(k0-1)/(k1+1e-9)
def su(a,b,k):
    h=np.maximum(k-abs(a-b),0)/k;return np.minimum(a,b)-h*h*k*.25
def extras(g,P,J,TE):
    p=P.copy();p[:,0]=abs(p[:,0])
    def near(lo,hi): return np.nonzero(((p>=np.array(lo))&(p<=np.array(hi))).all(1))[0]
    # snout: a soft muzzle with two cheeks and a chin
    i=near((0,1.05,.08),(.16,1.32,.36));q=p[i];m=su(ell(q,(.030,1.188,.226),(.050,.040,.062)),ell(q,(0,1.215,.232),(.034,.034,.060)),.03);m=su(m,ell(q,(0,1.150,.206),(.036,.026,.050)),.03)
    m=su(m,ell(q,(0,1.226,.286),(.021,.014,.013)),.010);g[i]=su(g[i],m,.035)
    # ears: rounded triangles, hollow in front
    i=near((.0,1.33,-.09),(.26,1.66,.14));q=p[i];b=J['Ear1_L'];ang=-.20;u=(q[:,0]-.104)*np.cos(ang)+(q[:,1]-1.375)*np.sin(ang);v=-(q[:,0]-.104)*np.sin(ang)+(q[:,1]-1.375)*np.cos(ang)
    t=np.clip(v/.225,0,1);half=.071*np.sqrt(np.clip(1-t**1.35,0,1))+.004;zc=.036-.030*t-.35*u*0;w=q[:,2]-zc
    flat=np.maximum(abs(u)-half,np.maximum(v-.215,-v-.03))*.80;thick=abs(w)-.017;e=np.hypot(np.maximum(flat+.014,0),np.maximum(thick+.012,0))+np.minimum(np.maximum(flat+.014,thick+.012),0)-.014
    bowl=ell(np.stack([u,v,w],1),(0,.085,.030),(.047,.098,.024));e=-su(-e,bowl,.012);g[i]=su(g[i],e,.030)
    # cheek fur: tufts that point out and down, and a few on the crown
    for a,b_,r in (((.135,1.215,.02),(.232,1.175,.0),.046),((.125,1.165,.02),(.212,1.108,.0),.044),((.095,1.120,.03),(.160,1.050,.02),.040),((.145,1.270,.00),(.232,1.245,-.02),.040),
                   ((.115,1.190,-.08),(.200,1.130,-.12),.044),((.080,1.130,-.08),(.130,1.050,-.12),.042),((.0,1.130,-.10),(.0,1.050,-.155),.044),
                   ((.000,1.440,.06),(.012,1.500,.075),.026),((.030,1.435,.04),(.058,1.485,.045),.022)):
        i=near(np.minimum(a,b_)-np.array(.09),np.maximum(a,b_)+np.array(.09));g[i]=su(g[i],cone(p[i],a,b_,r,.006),.028)
    # tail
    pts=[J['Tail%d'%k] for k in range(1,6)]+[TE];pts=np.array(pts);n=60;s=np.linspace(0,5,n);c=np.stack([nd.map_coordinates(pts[:,k],[s],order=3,mode='nearest') for k in range(3)],1)
    rad=np.interp(s,[0,.6,2,3.4,4.4,5],[.042,.050,.078,.088,.068,.030]);i=near((0,.25,-.70),(.12,1.12,-.02));q=p[i];d=np.full(len(i),9.)
    for k in range(n-1): d=np.minimum(d,cone(q,c[k],c[k+1],rad[k],rad[k+1]))
    g[i]=su(g[i],d,.030)
    return g
def details(grid):
    g,lo,h=grid;val=lambda p:nd.map_coordinates(g,((np.atleast_2d(p)-lo)/h).T,order=1)
    def front(x,y):
        z=np.arange(.35,.0,-.001);v=val(np.stack([np.full(len(z),x),np.full(len(z),y),z],1));return z[np.argmax(v<0)]
    out=[]
    def tube(path,r0,r1,kind,m=8):
        path=np.array(path,float);n=len(path);tg=np.gradient(path,axis=0);tg/=np.linalg.norm(tg,axis=1)[:,None];V=[];N=[]
        for i in range(n):
            b=np.cross(tg[i],[0,1.,.01]);b/=np.linalg.norm(b);c=np.cross(b,tg[i]);r=r0+(r1-r0)*i/(n-1)
            for k in range(m): d=b*np.cos(k/m*2*np.pi)+c*np.sin(k/m*2*np.pi);N.append(d);V.append(path[i]+d*r)
        T=[t for i in range(n-1) for k in range(m) for t in ((i*m+k,(i+1)*m+k,i*m+(k+1)%m),(i*m+(k+1)%m,(i+1)*m+k,(i+1)*m+(k+1)%m))]
        V.append(path[-1]+tg[-1]*r1);N.append(tg[-1]);T+=[((n-1)*m+k,n*m,(n-1)*m+(k+1)%m) for k in range(m)]
        V=np.array(V);N=np.array(N);T=np.array(T);f=np.einsum('ij,ij->i',np.cross(V[T[:,1]]-V[T[:,0]],V[T[:,2]]-V[T[:,0]]),N[T[:,0]])
        T[f<0]=T[f<0][:,::-1];out.append((V,N,T,kind))
    for sg in (1,-1):
        for x,y,e,L in ((.052,1.198,.14,.150),(.056,1.186,-.08,.160),(.050,1.174,-.32,.145)):
            a=np.array([x,y,front(x,y)-.004]);d=np.array([np.cos(e),np.sin(e),.35]);d/=np.linalg.norm(d);s=np.linspace(0,1,10)[:,None];p=a+d*L*s+np.array([0,-.018,-.075])*s*s;tube(p*[sg,1,1],.0030,.0012,2.)
        for x,y,z,d,L in ((.075,1.418,.062,(-.35,.75,.55),.075),(.095,1.418,.066,(-.05,.85,.55),.085),(.118,1.420,.062,(.25,.8,.5),.080)):
            d=np.array(d)/np.linalg.norm(d);s=np.linspace(0,1,9)[:,None];p=np.array([x,y,z])+d*L*s+np.array([0,-.030,.020])*s*s;tube(p*[sg,1,1],.0080,.0015,3.)
    # his pixel glasses, from the earlier model, sized to this head
    b=open('dev/neo_v3.glb','rb').read();n=struct.unpack('<I',b[12:16])[0];G=json.loads(b[20:20+n]);bn=b[28+n:]
    def acc(i):
        a=G['accessors'][i];v=G['bufferViews'][a['bufferView']];ty={5126:np.float32,5125:np.uint32,5123:np.uint16}[a['componentType']];k={'SCALAR':1,'VEC3':3}[a['type']]
        return np.frombuffer(bn,ty,a['count']*k,v.get('byteOffset',0)+a.get('byteOffset',0)).reshape(-1,k)
    m=[m for m in G['meshes'] if m['name']=='Neo_Glasses'][0];ey=1.290;zf=max(front(x,y) for x in (0,.04,.08) for y in (1.25,1.29,1.32))
    for p,k in zip(m['primitives'],(4.,5.)):
        v=acc(p['attributes']['POSITION']).astype(float).copy();nn=acc(p['attributes']['NORMAL']).astype(float);f=.71
        v=np.stack([v[:,0]*f,(v[:,1]-1.3035)*f*1.08+ey,(v[:,2]-.3163)*f+zf+.030],1);out.append((v,nn,acc(p['indices']).reshape(-1,3).astype(int),k))
    print('face front at glasses',zf)
    return out
