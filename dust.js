// A shared travelling wave carries separate layers of drifting dust.
const canvas=document.querySelector('#dust'), ctx=canvas.getContext('2d');
const still=matchMedia('(prefers-reduced-motion: reduce)');
const {sin,cos,random}=Math;
const colors=['255,247,237','255,218,177','211,229,255'];
// Pre-render point spread at different focal distances.
const sprites=colors.map(color=>Array.from({length:12},(_,i)=>{
  const dot=document.createElement('canvas');
  dot.width=dot.height=64;
  const c=dot.getContext('2d'), gradient=c.createRadialGradient(32,32,0,32,32,32);
  const blur=i/11;
  for(const [stop,alpha] of [[0,1],[.18,1],[.28,.94],[.34+.22*blur,.2+.5*blur],[.55+.23*blur,.08],[1,0]])
    gradient.addColorStop(stop,'rgba('+color+','+alpha+')');
  c.fillStyle=gradient;c.fillRect(0,0,64,64);
  return dot;
}));
const points=Array.from({length:1100},()=>{
  const depth=random()**2;
  return {depth,x:random(),offset:random()<.24?random()*1.2-.6:(random()+random()+random()-1.5)*.18,
    phase:random()*6.283,speed:(.003+depth*.014)*(.75+.5*random()),
    size:.5+random(),tone:random()<.59?0:random()<.7?1:2};
});
let w,h,count,clock=0,last=0,frame,quality=1,target=1,elapsed=0,samples=0;
function resize(){
  w=canvas.clientWidth;h=canvas.clientHeight;
  const scale=Math.min(devicePixelRatio,2,Math.sqrt(2900000/(w*h||1)));
  canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
  ctx.setTransform(scale,0,0,scale,0,0);
  count=Math.min(points.length,Math.max(260,Math.round(w*h/1420)));
  restart();
}
function draw(now){
  const dt=last?(now-last)/1000:0;
  last=now;clock+=Math.min(dt,.05);
  if(dt>0 && dt<.15){
    elapsed+=dt;samples++;
    if(samples>=90){
      if(elapsed/samples>.022)target=Math.max(.55,target-.15);
      else if(elapsed/samples<.018)target=Math.min(1,target+.05);
      samples=elapsed=0;
    }
  }
  quality+=(target-quality)*(1-Math.exp(-dt));
  ctx.clearRect(0,0,w,h);
  ctx.globalCompositeOperation='lighter';
  const t=clock,scale=Math.min(1.4,Math.max(.75,h/900));
  for(let i=0;i<count*quality;i++){
    const p=points[i],z=p.depth,a=p.phase+t*(.13+.12*z);
    const u=((p.x+t*p.speed)%1)*1.24-.12;
    const x=u+.024*sin(a)+.016*cos(7*u-t*.22);
    const y=.75-.32*x+.09*sin(6*x+t*.23)+.042*sin(11*x-t*.3+z*2)
      +p.offset+.052*cos(a+3*x)+.019*sin(a*1.7+x*8);
    if(x<-.05||x>1.05||y<-.05||y>1.05)continue;
    const focus=Math.max(0,Math.min(1,(z-.48)*1.9+.23*sin(a)));
    const glint=(.5+.5*sin(a*2.1+8*y))**3;
    const size=scale*p.size*(2.3+4*z+15*focus*focus+1.8*glint);
    const light=Math.exp(-8*(x-.2-.26*y)**2);
    ctx.globalAlpha=Math.min(1,(.22+.39*z+.47*glint+.16*light)*(1-.72*focus)*Math.min(1,Math.max(0,(quality-i/count)*8)));
    ctx.drawImage(sprites[p.tone][Math.round(focus*11)],x*w-size/2,y*h-size/2,size,size);
  }
  if(!still.matches)frame=requestAnimationFrame(draw);
}
function restart(){
  cancelAnimationFrame(frame);last=0;
  if(!document.hidden)draw(performance.now());
}
addEventListener('resize',resize);
still.addEventListener('change',restart);
document.addEventListener('visibilitychange',restart);
resize();
