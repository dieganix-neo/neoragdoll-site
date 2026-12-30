# Makes the gun sounds (numpy only): noise bursts with a low thump under them.
import numpy as np, wave
R=44100; rng=np.random.default_rng(3)
def low(x,hz):
    # hz may change over time
    a=1-np.exp(-2*np.pi*np.broadcast_to(hz,x.shape)/R); y=np.zeros_like(x); s=0.
    for i in range(len(x)): s+=a[i]*(x[i]-s); y[i]=s
    return y
def make(name,sec,crack,body,thump,f0,f1,tail):
    t=np.arange(int(sec*R))/R; n=rng.standard_normal(len(t))
    x=n*np.exp(-t/crack)*0.9
    x+=low(n,2600*np.exp(-t/body)+250)*np.exp(-t/body)*2.6
    ph=2*np.pi*np.cumsum(f1+(f0-f1)*np.exp(-t/0.04))/R
    x+=np.sin(ph)*np.exp(-t/thump)*1.3
    x+=low(rng.standard_normal(len(t)),500)*np.exp(-t/tail)*(1-np.exp(-t/0.02))*0.9
    x=np.tanh(x*1.5); x*=np.minimum(1,(sec-t)/0.05); x*=0.89/abs(x).max()
    w=wave.open(f'sounds/{name}.wav','wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(R); w.writeframes((x*32767).astype('<i2').tobytes()); w.close()
make('pistol',.45,.006,.035,.05,190,70,.12)
make('shotgun',.8,.010,.075,.10,140,48,.22)
make('rocket',.7,.004,.14,.06,110,60,.20)
make('boom',1.8,.012,.28,.30,95,30,.55)
