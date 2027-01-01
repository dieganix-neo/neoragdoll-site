# The sounds of the puzzle levels (numpy only): the win chime, confetti, wind, and gravity going light and heavy.
import numpy as np, wave
R=44100; rng=np.random.default_rng(5)
def save(name,x,peak=.8,fade=.05):
    n=int(fade*R)
    if n: x[-n:]*=np.linspace(1,0,n)
    x=x/abs(x).max()*peak; w=wave.open(f'sounds/{name}.wav','wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(R); w.writeframes((x*32767).astype('<i2').tobytes()); w.close()
def band(n,lo,hi):
    f=np.fft.rfft(rng.standard_normal(n)); h=np.fft.rfftfreq(n,1/R); g=1/(1+(lo/np.maximum(h,1))**4)/(1+(h/hi)**3); return np.fft.irfft(f*g,n)
# win: a marimba run up a major chord, then the whole chord
x=np.zeros(int(2.6*R))
def note(at,f,k,long):
    t=np.arange(len(x)-int(at*R))/R; y=np.sin(2*np.pi*f*t)*np.exp(-t/long)+.35*np.sin(2*np.pi*3.93*f*t)*np.exp(-t/(long*.18))+.18*np.sin(2*np.pi*2*f*t)*np.exp(-t/(long*.6)); x[int(at*R):]+=k*y*np.minimum(1,t/.002)
for i,m in enumerate([67,72,76,79]): note(.085*i,440*2**((m-69)/12),.7,.22)
for m,k in [(60,.8),(67,.6),(72,.7),(76,.7),(79,.7),(84,.9)]: note(.38,440*2**((m-69)/12),k,.62)
save('win',x)
n=int(.5*R); t=np.arange(n)/R; save('pop',band(n,500,7000)*np.exp(-t/.05)*3+np.sin(2*np.pi*(90+240*np.exp(-t/.02))*t)*np.exp(-t/.05)*.7+band(n,3000,12000)*np.exp(-t/.16)*.5)
# wind: made with an fft, so it loops without a click
n=int(3*R); t=np.arange(n)/R; save('wind',band(n,140,750)*(1+.25*np.sin(2*np.pi*t/3)+.15*np.sin(2*np.pi*t)),.5,0)
for name,a,b in [('light',190,620),('heavy',520,95)]:
    n=int(.55*R); t=np.arange(n)/R; f=a*(b/a)**(t/.55)**.6 if False else a*(b/a)**np.minimum(1,t/.42); ph=2*np.pi*np.cumsum(f)/R; save(name,(np.sin(ph)+.3*np.sin(2*ph))*np.minimum(1,t/.02)*np.exp(-t/.26),.6)
def tone(name,parts,sec,peak=.6):
    x=np.zeros(int(sec*R))
    for at,f,k,long in parts:
        t=np.arange(len(x)-int(at*R))/R; x[int(at*R):]+=k*(np.sin(2*np.pi*f*t)+.3*np.sin(2*np.pi*3.9*f*t)*np.exp(-t/(long*.2)))*np.exp(-t/long)*np.minimum(1,t/.002)
    save(name,x,peak)
tone('good',[(0,784,1,.12),(.07,1175,1,.16)],.5); tone('bad',[(0,196,1,.12),(.10,147,1,.18)],.5); tone('tick',[(0,1320,1,.02)],.09,.4)
n=int(.8*R); t=np.arange(n)/R; x=band(n,4000,14000)*np.exp(-t/.06)*2
for _ in range(14): f=rng.uniform(2200,6500); a=rng.uniform(0,.35); u=np.maximum(0,t-a); x+=(t>a)*np.sin(2*np.pi*f*u)*np.exp(-u/.05)*rng.uniform(.2,.6)
save('glass',x,.6)

# the subway: a two-tone horn far down the tunnel, and the train going by
n=int(1.5*R); t=np.arange(n)/R; x=np.zeros(n)
for f in (311,370): x+=sum(np.sin(2*np.pi*f*k*t)/k**1.3 for k in range(1,7))
e=np.minimum(1,t/.04)*np.where(t<.95,1,np.exp(-(t-.95)/.14)); x=x*e; d=int(.11*R); x[d:]+=.35*x[:-d]; save('horn',x,.55)
n=int(3.6*R); t=np.arange(n)/R; x=band(n,45,320)*2.2+band(n,900,3800)*.35
for k in range(24):
    for o in (0,.055): a=.25+k*.14+o; u=np.maximum(0,t-a); x+=(t>a)*np.sin(2*np.pi*120*u)*np.exp(-u/.03)*.05*abs(x).max()
save('train',x*np.minimum(1,t/.7)*np.minimum(1,(3.6-t)/1.3),.75)
