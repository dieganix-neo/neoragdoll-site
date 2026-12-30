import torch,math
def norm(v): return torch.sqrt((v*v).sum(-1)+1e-12)
def ell(p,c,r):
    q=p-c;k0=norm(q/r);k1=norm(q/(r*r));return k0*(k0-1)/(k1+1e-9)
def cone(p,a,b,ra,rb):
    d=b-a;t=(((p-a)*d).sum(-1)/(d*d).sum()).clamp(0,1);return norm(p-a-t[:,None]*d)-(ra+(rb-ra)*t)
def su(a,b,k):
    h=(k-(a-b).abs()).clamp(min=0)/k;return torch.minimum(a,b)-h*h*k*.25
I=dict( # name: initial value; units of body height, y up, z front, x his left
 h1c=[.87,.01],h1r=[.128,.13,.128], h2c=[.79,.02],h2r=[.10,.09,.10],h3c=[.90,.03],h3r=[.12,.09,.11],
 nk=[.645,-.036,.742,-.045,.035,.05],
 b1c=[.55,0.],b1r=[.15,.13,.10], b2c=[.43,.0],b2r=[.165,.17,.115], b3c=[.31,.03],b3r=[.175,.13,.135], b4c=[.36,-.02],b4r=[.15,.2,.09],
 b5c=[.34,.045],b5r=[.11,.09,.09],
 gy=[.46,.0],gx=[.075,.092,.108,.125,.137,.146],gz=[-.01,-.01,-.01,-.01,-.01,-.01],gr=[.03,.055,.064,.058,.049,.042],
 ax=[.10,.56],ay=[.620,.612,.609,.609,.608,.607,.600],az=[-.03,-.02,-.013,-.01,-.008,-.007,-.006],ar=[.058,.048,.041,.037,.034,.034,.036],
 hc=[.63,.60,0.],hr=[.055,.045,.045], hd=[.60,.585,.0,.03], t0=[.60,.59,.03],t1=[.63,.575,.045],tr=[.02,.018],
 k=[.06,.06,.08,.055,.03,.05,.03,.025])
def cr(v,u):   # smooth curve through evenly spaced values
    n=len(v);v=torch.cat([(2*v[:1]-v[1:2]),v,(2*v[-1:]-v[-2:-1])]);w=u.clamp(0,1)*(n-1);i=w.floor().clamp(max=n-2).long();t=w-i
    a,b,c,d=v[i],v[i+1],v[i+2],v[i+3];return b+.5*t*(c-a+t*(2*a-5*b+4*c-d+t*(3*(b-c)+d-a)))
pos=lambda t:t.abs()+1e-3
def sdf(P,p):
    x=torch.sqrt(p[:,0]**2+1e-8);p=torch.stack([x,p[:,1],p[:,2]],1)
    z=torch.zeros(1);c=lambda v:torch.cat([z,v]);k=torch.maximum(pos(P['k']),torch.tensor([.045,.085,.05,.045,.02,.075,.018,.012]))
    h=su(ell(p,c(P['h1c']),pos(P['h1r'])),ell(p,c(P['h2c']),pos(P['h2r'])),k[0]);h=su(h,ell(p,c(P['h3c']),pos(P['h3r'])),k[0])
    b=su(ell(p,c(P['b1c']),pos(P['b1r'])),ell(p,c(P['b2c']),pos(P['b2r'])),k[1]);b=su(b,ell(p,c(P['b3c']),pos(P['b3r'])),k[1]);b=su(b,ell(p,c(P['b4c']),pos(P['b4r'])),k[1])
    b=su(b,ell(p,c(P['b5c']),pos(P['b5r'])),k[5])
    y0,y1=P['gy'];u=((y0-p[:,1])/(y0-y1)).clamp(0,1.);l=norm(p-torch.stack([cr(P['gx'],u),y0+(y1-y0)*u,cr(P['gz'],u)],1))-cr(pos(P['gr']),u)
    l=-su(-l,-(y1+.004-p[:,1]),torch.tensor(.045))      # blunt, rounded soles
    b=su(b,l,k[2])
    x0,x1=P['ax'];u=((p[:,0]-x0)/(x1-x0)).clamp(0,1);a=norm(p-torch.stack([x0+(x1-x0)*u,cr(P['ay'],u),cr(P['az'],u)],1))-cr(pos(P['ar']),u)
    a=su(a,ell(p,P['hc'],pos(P['hr'])),k[6]);a=su(a,norm(p-P['hd'][:3])-pos(P['hd'][3]),k[7]);t=pos(P['tr']);a=su(a,cone(p,P['t0'],P['t1'],t[0],t[1]),k[7])
    b=su(b,a,k[3])
    n=P['nk'];nk=cone(p,torch.stack([z[0],n[0],n[1]]),torch.stack([z[0],n[2],n[3]]),pos(n[4]),pos(n[5]))
    b=su(b,nk,k[4]);return su(b,h,k[4])
