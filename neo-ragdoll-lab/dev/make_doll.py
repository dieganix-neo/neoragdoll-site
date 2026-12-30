# python3 dev/make_doll.py neo   builds Neo: the very same body with ears, snout, glasses, tail and fur added on top.
# Builds models/doll.glb + doll_ragdoll.json: the plain white character. The shape (doll_shape.json) was fitted to 8 pictures.
import json,struct,numpy as np
from skimage.measure import marching_cubes
import torch,sys;sys.path.insert(0,'dev')
from doll_shape import sdf
from scipy import ndimage as nd
NEO='neo' in sys.argv;NAME='neo' if NEO else 'doll'
PR={k:torch.tensor(v) for k,v in json.load(open('dev/doll_shape.json')).items()}
S=1.47;ZO=.018                                     # shape units to metres, belly line over the hips
w=lambda x,y,z=0.:[x*S,y*S-.006,(z+ZO)*S if z else 0.]
src=json.load(open('dev/neo_v3_ragdoll.json'))
keep=[n for n in src['bones'] if not n.startswith('Belly') and (NEO or not n.startswith(('Ear','Tail')))]
J={};COL={}
def put(n,j,a,b,r):J[n]=np.array(w(*j));COL[n]=(np.array(w(*a)),np.array(w(*b)),r*S)
put('Hips',(0,.29),(-.055,.315),(.055,.315),.108);put('Spine',(0,.385),(-.04,.43),(.04,.43),.112);put('Chest',(0,.49),(-.05,.56),(.05,.56),.098)
put('Neck',(0,.675),(0,.69),(0,.71),.058);put('Head',(0,.735),(0,.868),(0,.868),.128)
for q,x in (('L',1),('R',-1)):
    f=lambda a,b,z=0.:(x*a,b,z)
    put('UpperArm_'+q,f(.146,.648,-.032),f(.190,.647),f(.29,.645),.042);put('LowerArm_'+q,f(.33,.645),f(.365,.644),f(.49,.643),.035);put('Hand_'+q,f(.53,.642),f(.565,.634),f(.590,.628),.040)
    put('UpperLeg_'+q,f(.128,.258),f(.122,.235),f(.135,.18),.054);put('LowerLeg_'+q,f(.140,.150),f(.142,.125),f(.147,.09),.045);put('Foot_'+q,f(.148,.055),f(.149,.046),f(.149,.042),.038)
if NEO:
    Z=lambda a:np.array([a[0],a[2],-a[1]],float)
    EB,EM,ET_=np.array([.098,1.400,.035]),np.array([.118,1.490,.030]),np.array([.132,1.585,.018])
    for q,x in (('L',1),('R',-1)):
        m=np.array([x,1,1]);J['Ear1_'+q]=EB*m;J['Ear2_'+q]=EM*m;COL['Ear1_'+q]=(EB*m,EM*m,.03);COL['Ear2_'+q]=(EM*m,ET_*m,.03)
    for i in range(1,6):
        b=src['bones'][f'Tail{i}'];J[f'Tail{i}']=Z(b['head']);COL[f'Tail{i}']=(Z(b['collider']['a']),Z(b['collider']['b']),b['collider']['r']*.72)
    TE=Z(src['bones']['Tail5']['tail'])
inv=lambda p:[float(p[0]),float(-p[2]),float(p[1])]
out={'bones':{}}
for n in keep:
    a,b,r=COL[n];o=dict(src['bones'][n]);o['head']=inv(J[n]);o['collider']={'type':'sphere' if n=='Head' else 'capsule','a':inv(a),'b':inv(b),'r':r};out['bones'][n]=o
json.dump(out,open(f'models/{NAME}_ragdoll.json','w'))
def cap(p,a,b,ra,rb=None):
    rb=ra if rb is None else rb;a=np.array(a,float);b=np.array(b,float);d=b-a
    t=np.clip(((p-a)@d)/(d@d),0,1);return np.linalg.norm(p-a-t[:,None]*d,axis=1)-(ra+(rb-ra)*t)
h=.0085 if NEO else .0105;lo=np.array([-.98,-.03,-.66 if NEO else -.30]);n_=((np.array([.98,1.66 if NEO else 1.60,.36])-lo)/h).astype(int)+1
ax=[lo[i]+h*np.arange(n_[i]) for i in range(3)];Q=np.stack(np.meshgrid(*ax,indexing='ij'),-1).reshape(-1,3)
QM=Q
Q=np.stack([Q[:,0]/S,(Q[:,1]+.006)/S,Q[:,2]/S-ZO],1)
with torch.no_grad(): g=np.concatenate([sdf(PR,torch.tensor(q).float()).numpy() for q in np.array_split(Q,30)]).reshape(n_)*S
g=np.minimum(g,.12)
if NEO:
    from neo_parts import extras
    gb=g.copy();g=extras(g.ravel(),QM,J,TE).reshape(n_)
g=nd.gaussian_filter(g,.95*.0105/h)        # iron out the tiny seams between parts
V,T,_,_=marching_cubes(g,0,spacing=(h,)*3);V=V+lo
gr=np.stack([nd.gaussian_filter(q,1.0) for q in np.gradient(g)],-1)
N=np.stack([nd.map_coordinates(gr[...,i],((V-lo)/h).T,order=1) for i in range(3)],1);N/=np.linalg.norm(N,axis=1)[:,None]
a=np.einsum('ij,ij->i',np.cross(V[T[:,1]]-V[T[:,0]],V[T[:,2]]-V[T[:,0]]),N[T[:,0]])
if np.median(a)<0:T=T[:,::-1]
# weights: along each limb, blend softly across the joints
E_=lambda a,b,t:(np.array(a)*(1-t)+np.array(b)*t)
seg={n:(J[n],J[n]) for n in keep}
for a,b in (('Hips','Spine'),('Spine','Chest')): seg[a]=(E_(J[a],J[b],.0),E_(J[a],J[b],.85))
seg['Chest']=(E_(J['Chest'],J['Neck'],.12),E_(J['Chest'],J['Neck'],.85));seg['Neck']=(E_(J['Neck'],J['Head'],.1),E_(J['Neck'],J['Head'],.8));seg['Head']=(J['Head']+[0,.06,0],J['Head']+[0,.30,0])
if NEO:
    for q,x in (('L',1),('R',-1)): seg['Ear1_'+q]=(J['Ear1_'+q],J['Ear2_'+q]);seg['Ear2_'+q]=(J['Ear2_'+q]*[1,1.01,1],ET_*[x,1,1])
    for i in range(1,6): seg[f'Tail{i}']=(J[f'Tail{i}'],J[f'Tail{i+1}'] if i<5 else TE)
for q in 'LR':
    for a,b in (('UpperArm_','LowerArm_'),('LowerArm_','Hand_'),('UpperLeg_','LowerLeg_'),('LowerLeg_','Foot_')):
        seg[a+q]=(E_(J[a+q],J[b+q],.22 if a!='UpperLeg_' else .35),E_(J[a+q],J[b+q],.92))
    seg['Hand_'+q]=(E_(J['LowerArm_'+q],J['Hand_'+q],1.08),COL['Hand_'+q][1]);seg['Foot_'+q]=(J['Foot_'+q]+[0,-.012,0],J['Foot_'+q]+[0,-.05,0])
D=np.stack([cap(V,*seg[n],1e-6) for n in keep],1)
for i,n in enumerate(keep):        # never across the middle
    if n[-2:]=='_L':D[V[:,0]<-.005,i]=9
    if n[-2:]=='_R':D[V[:,0]>.005,i]=9
if NEO:      # ears and tail move with their own bones, the body underneath stays the body
    far=nd.map_coordinates(gb,((V-lo)/h).T,order=1);ie=[i for i,n in enumerate(keep) if n.startswith('Ear')];it=[i for i,n in enumerate(keep) if n.startswith('Tail')]
    ear=(V[:,1]>1.38)&(far>.018)&(abs(V[:,0])>.05);tail=(V[:,2]<-.12)&(far>.012)&(V[:,1]<1.05)
    for i in range(len(keep)):
        if i in ie:D[~ear,i]=9
        elif i in it:D[~tail,i]=9
        else:
            D[tail,i]=9
            if keep[i]!='Head':D[ear,i]=9
            else:D[ear,i]=np.where(far[ear]<.03,.02,9)
W=np.exp(-(D-D.min(1,keepdims=True))/.022)
W/=W.sum(1,keepdims=True)
# The shoulder bends along the crease from the armpit to the top of the shoulder. Without this the side of the chest
# swings out with a raised arm and leaves a sharp corner.
def crease(q,body,limb,at,to,wide,where):
    global W
    x=1 if q=='L' else -1;n=np.array(to,float)/np.linalg.norm(to)*[x,1,1]
    s=(V-np.array(at)*[x,1,1])@n;f=np.clip((s+wide)/(2*wide),0,1);f=f*f*(3-2*f)
    A=[keep.index(l+q) for l in limb];B=[keep.index(b) for b in body];m=where&(V[:,0]*x>0)
    wa=W[:,A].sum(1);wb=W[:,B].sum(1);t=wa+wb
    A1=np.zeros((len(V),len(A)));A1[:,0]=1;A1=np.where(wa[:,None]>1e-3,W[:,A]/np.maximum(wa,1e-9)[:,None],A1)
    B1=np.zeros((len(V),len(B)));B1[:,0]=1;B1=np.where(wb[:,None]>1e-3,W[:,B]/np.maximum(wb,1e-9)[:,None],B1)
    W[m[:,None]&np.isin(np.arange(W.shape[1]),A+B)[None]]=0
    for i,k in enumerate(A):W[m,k]=(t*f*A1[:,i])[m]
    for i,k in enumerate(B):W[m,k]=(t*(1-f)*B1[:,i])[m]
for q in 'LR':
    crease(q,['Chest','Spine','Neck','Hips'],['UpperArm_','LowerArm_'],[.215,.945,0],[.92,.38,0],.050,(V[:,1]>.36)&(V[:,1]<1.045))
# smooth weights over the surface
E=np.unique(np.sort(np.concatenate([T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]]),1),axis=0);c=np.bincount(E.ravel(),minlength=len(V))[:,None]
W/=W.sum(1,keepdims=True)
for _ in range(6):
    S=np.zeros_like(W);np.add.at(S,E[:,0],W[E[:,1]]);np.add.at(S,E[:,1],W[E[:,0]]);W=.5*W+.5*S/c
def top4(W):
    j=np.argsort(-W,1)[:,:4];w=np.take_along_axis(W,j,1);w=np.where(w<.01,0,w);return j.astype(np.uint8),(w/w.sum(1,keepdims=True)).astype(np.float32)
JW=top4(W)
# --- glb
buf=b'';views=[];acc=[]
def add(arr,ct,ty,target=None,mm=False):
    global buf
    arr=np.ascontiguousarray(arr);buf+=b'\0'*(-len(buf)%4);v={'buffer':0,'byteOffset':len(buf),'byteLength':arr.nbytes}
    if target:v['target']=target
    views.append(v);buf+=arr.tobytes();a={'bufferView':len(views)-1,'componentType':ct,'count':len(arr),'type':ty}
    if mm:a['min']=arr.min(0).tolist();a['max']=arr.max(0).tolist()
    acc.append(a);return len(acc)-1
def prim(v,n,t,jw,m):
    return {'attributes':{'POSITION':add(v.astype(np.float32),5126,'VEC3',34962,True),'NORMAL':add(n.astype(np.float32),5126,'VEC3',34962),'JOINTS_0':add(jw[0],5121,'VEC4',34962),'WEIGHTS_0':add(jw[1],5126,'VEC4',34962)},'indices':add(t.astype(np.uint32).reshape(-1),5125,'SCALAR',34963),'material':m}
prims=[prim(V,N,T,JW,0)]
if NEO:      # where each point sits in the T-pose, so the fur pattern is drawn by the shader and stays sharp up close
    from neo_parts import details
    uv=lambda v,k:{'TEXCOORD_0':add(np.stack([v[:,0],v[:,1]],1).astype(np.float32),5126,'VEC2',34962),'TEXCOORD_1':add(np.stack([v[:,2],np.full(len(v),k)],1).astype(np.float32),5126,'VEC2',34962)}
    prims[0]['attributes'].update(uv(V,0.))
    grid=(g,lo,h)
    for v,nn_,t,k in details(grid):
        jw=(np.tile(np.array([keep.index('Head'),0,0,0],np.uint8),(len(v),1)),np.tile(np.array([1,0,0,0],np.float32),(len(v),1)))
        q=prim(v,nn_,t,jw,0);q['attributes'].update(uv(v,k));prims.append(q)
nodes=[];ix={n:i for i,n in enumerate(keep)}
for n in keep:
    p=src['bones'][n]['parent'];nodes.append({'name':n,'translation':(J[n]-(J[p] if p else 0)).tolist()})
for n in keep:
    ch=[ix[m] for m in keep if src['bones'][m]['parent']==n]
    if ch:nodes[ix[n]]['children']=ch
ib=np.tile(np.eye(4,dtype=np.float32),(len(keep),1,1))
for n in keep: ib[ix[n],3,:3]=-J[n]
iba=add(ib.reshape(len(keep),16),5126,'MAT4')
nodes.append({'name':'Doll','mesh':0,'skin':0});nodes.append({'name':'Armature','children':[ix['Hips'],len(nodes)-1]})
mat=lambda n,c,r:{'name':n,'pbrMetallicRoughness':{'baseColorFactor':c,'metallicFactor':0,'roughnessFactor':r}}
g={'asset':{'version':'2.0'},'scene':0,'scenes':[{'nodes':[len(nodes)-1]}],'nodes':nodes,'meshes':[{'name':'Doll','primitives':prims}],
 'materials':[mat('White',[.90,.91,.92,1],.5)],'skins':[{'joints':[ix[n] for n in keep],'skeleton':ix['Hips'],'inverseBindMatrices':iba}],
 'accessors':acc,'bufferViews':views,'buffers':[{'byteLength':len(buf)}]}
js=json.dumps(g).encode();js+=b' '*(-len(js)%4);buf+=b'\0'*(-len(buf)%4)
open(f'models/{NAME}.glb','wb').write(struct.pack('<III',0x46546C67,2,28+len(js)+len(buf))+struct.pack('<II',len(js),0x4E4F534A)+js+struct.pack('<II',len(buf),0x004E4942)+buf)
print(len(V),len(T),V.min(0),V.max(0),len(buf))
