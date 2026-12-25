import { createSkyEvents } from '/sky-events.js?v=20261225013107';
import { createFx, sprite } from '/fx.js?v=20261225013107';
import { createAuroras } from '/aurora.js?v=20261225013107';
import { createDaylight } from '/daylight.js?v=20261225013107';
import { createLandscape } from '/landscape.js?v=20261225013107';
import { createGlassLayer } from '/glass-layer.js?v=20261225013107';
import { liquidGlass } from '/liquid-glass.js?v=20261225013107';

const types = [
  ['Pip','Common',55,13,'#ffe56a','A pocket sun with a very big grin.'],
  ['Bluebell','Common',30,19,'#70eaff','Hums its planets to sleep.'],
  ['Peach Puff','Uncommon',10,27,'#ff9770','Its tiny moons smell of marmalade.'],
  ['Mint Nova','Rare',4,43,'#68ffd0','Scatters minty sparks across the sky.'],
  ['Jelly Giant','Epic',.8,62,'#da91ff','Wobbles every time a planet goes round.'],
  ['Crownflare','Legendary',.18,82,'#ffb438','Wears a crown made from its own sunbeams.'],
  ['Last Light','Mythic',.02,103,'#ff466e','Zaps every other star and takes the sky for itself.']
].map(([name,tier,chance,size,color,description],id)=>({name,tier,chance,size,color,description,id}));
const tau=Math.PI*2;
const tones=['#fff2d9','#c5ddff','#ffbf99','#b6fff7','#e3ceff','#ffdb94','#ff7392'];
const radii=[1.25,1.65,2,2.8,3.7,4.8,6];
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const sky=document.createElement('canvas');
sky.style.cssText='position:fixed;inset:0;width:100%;height:100%;pointer-events:none';
sky.setAttribute('aria-hidden','true');
document.body.prepend(sky);
const landscape=createLandscape(sky);
const ctx=sky.getContext('2d');
const daylight=createDaylight(sky,landscape);
// How strongly the throwable stars show: 1 at night, 0 while the sun is up.
let starLight=daylight.brightStars;
const tools=[...document.querySelectorAll('.orbit canvas')];
let speed=1;
try {
  speed=Math.max(.25,Math.min(16,Number(localStorage.getItem('neo-speed'))||1));
} catch {}
const rate=document.createElement("output"); rate.hidden=true; rate.style.cssText="position:fixed;right:20px;top:20px;color:white;background:#222b;border-radius:22px;padding:12px";document.body.append(rate);
let hideRate;
addEventListener('keydown',event=>{
  if(!event.ctrlKey||!event.altKey||!['ArrowUp','ArrowDown'].includes(event.key)) return;
  event.preventDefault();
  speed=Math.max(.25,Math.min(16,speed*(event.key==='ArrowUp'?2:.5)));
  try{localStorage.setItem('neo-speed',speed);}catch{}
  rate.hidden=false;
  rate.textContent='Star speed '+speed+'×';
  clearTimeout(hideRate);
  hideRate=setTimeout(()=>rate.hidden=true,1500);
});

function ellipse(c,x,y,w,h,color){
  c.beginPath();
  c.ellipse(x,y,w,h,0,0,tau);
  c.fillStyle=color;
  c.fill();
}

const surfaces=['#e69b77','#ebd0a0','#74b7dc','#bcb1df'];
function satellite(c,angle,distance,r,design){
  const x=Math.cos(angle)*distance;
  const y=Math.sin(angle)*distance*.58;
  c.save();
  c.translate(x,y);
  c.rotate(angle);
  const surface=c.createRadialGradient(-r*.6,0,0,0,0,r);
  surface.addColorStop(0,'#fff');
  surface.addColorStop(.35,surfaces[design]);
  surface.addColorStop(.85,'#252839');
  surface.addColorStop(1,'#0c101b');
  ellipse(c,0,0,r,r,surface);
  if(design===1 && r>2){
    c.beginPath();
    c.ellipse(0,0,r*1.75,r*.36,-angle-.35,0,tau);
    c.strokeStyle='#e5ce9dc9';
    c.lineWidth=r*.19;
    c.stroke();
  }
  c.restore();
}

function draw(c,s,t,hidden=false){
  const {type,x,y,r,phase}=s;
  const id=type.id, color=tones[id];
  const clock=t+phase;
  c.save();
  c.globalAlpha=starLight;
  c.translate(x,y);
  if(hidden){
    ellipse(c,0,0,15,15,'#090a12');
    c.restore();
    return;
  }
  const pulse=1+.075*Math.sin(clock*(2+id*.36));
  const reach=r*pulse*(id>=3?12:6);
  const glow=c.createRadialGradient(0,0,0,0,0,reach);
  glow.addColorStop(0,'#ffffff');
  glow.addColorStop(.09,color+'c0');
  glow.addColorStop(.25,color+'48');
  glow.addColorStop(.52,color+'14');
  glow.addColorStop(1,color+'00');
  ellipse(c,0,0,reach,reach,glow);
  if(id>=3 || s.canvas){
    c.save();
    c.rotate(.2+phase*.15);
    for(let i=0;i<4;i++){
      const length=reach*(i%2 ? .62 : .84);
      const ray=c.createLinearGradient(0,0,length,0);
      ray.addColorStop(0,'#ffffffd0');
      ray.addColorStop(1,color+'00');
      c.fillStyle=ray;
      c.beginPath();c.moveTo(0,-r*.24);c.lineTo(length,0);c.lineTo(0,r*.24);c.fill();
      c.rotate(Math.PI/2);
    }
    c.restore();
    if(id>=3)for(let i=0;i<15;i++){
      const age=(i*.618+t*.16)%1;
      const a=i*2.4+clock*.24;
      const d=reach*age;
      c.globalAlpha=(1-age)*.68*starLight;
      ellipse(c,d*Math.cos(a),d*Math.sin(a),.68,.68,color);
    }
  }
  c.globalAlpha=starLight;
  ellipse(c,0,0,r*pulse,r*pulse,'#fff');
  c.rotate(phase-.55);
  const distance=s.canvas?141:r*7+5;
  if(s.canvas){
    c.strokeStyle=color+'38';
    c.lineWidth=1.4;
    c.beginPath();c.ellipse(0,0,distance,distance*.58,0,0,tau);c.stroke();
  }
  satellite(c,clock*.69,distance,s.canvas?10:Math.max(.78,r*.48),s.design);
  if(s.second) satellite(c,phase-clock*.41,distance*1.45,r*.36,(s.design+1)%4);
  c.restore();
}

let dots=[], systems=[], eventStar=null, beam=null, nextShot=0, resumeAt=0;
let time=0, travel=0, last=performance.now(), nextSpawn=0;
const fx=createFx();
fx.reduced=reduced.matches;
const skyEvents=createSkyEvents(fx);
const auroras=createAuroras();

// Grab-and-throw physics. Stars follow the pointer while held, keep the
// pointer's speed when let go, and slow down smoothly (exponential friction).
// A star thrown hard enough into another one blows the other one up.
const FRICTION=1.1, BREAK=520, MAX_SPEED=4200;
const root=document.documentElement;
const heading=document.querySelector('h1');
const toolsLink=document.querySelector('body>a');
const hitR=s=>7+s.r*2.5;
const speedOf=s=>Math.hypot(s.vx,s.vy);
let grab=null;
// Any visible star can be grabbed: the big ones with planets, Last Light,
// and the small background stars too. The nearest one to the pointer wins.
function pickStar(x,y,touch,lift=false){
  if(starLight<.25)return null;
  const reach=touch?40:28;
  let best=null,bestD=Infinity;
  for(const s of systems){
    if(s.dim||s.doom!=null||s.dead)continue;
    const d=Math.hypot(s.x-x,s.y-y)-s.r*2;
    if(d<Math.max(reach,s.r*6)&&d<bestD){best=s;bestD=d;}
  }
  if(best)return best;
  if(eventStar||daylight.faintStars<.25)return null;
  let dot=null,dotD=Infinity;
  for(const d of dots){
    if(d.y>skyBottom())continue;
    const dd=Math.hypot(d.x-x,d.y-y);
    if(dd<reach&&dd<dotD){dot=d;dotD=dd;}
  }
  if(!dot)return null;
  return lift?liftDot(dot):dot;
}
const hint=document.createElement('p');
hint.className='hint';
hint.innerHTML='<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V12m0-1.5v-2a1.5 1.5 0 0 1 3 0V12m0-1a1.5 1.5 0 0 1 3 0v1.5m0 0a1.5 1.5 0 0 1 3 0V16a6 6 0 0 1-6 6h-2a6 6 0 0 1-5-2.7L4.4 15a1.6 1.6 0 0 1 2.6-1.9L8 14"/></svg>Grab a star and throw it';
document.body.append(hint);

// Liquid glass: the heading is drawn as real refracting glass in WebGL over
// the sky. If WebGL isn't available the heading stays red.
const skyStops=[[0,'#000000'],[.35,'#01020a'],[.62,'#050b1f'],[.8,'#0d1838'],[.92,'#1a2a56'],[1,'#22335f']];
let skyFill=null,skyFillH=0;
let glass=null;
try{
  glass=createGlassLayer({
    text:heading,
    paintBackground(c,w,h){
      if(skyFillH!==h){skyFill=c.createLinearGradient(0,0,0,h);for(const [f,col] of skyStops)skyFill.addColorStop(f,col);skyFillH=h;}
      c.fillStyle=skyFill;c.fillRect(0,0,w,h);
      c.globalAlpha=daylight.reveal;
      c.drawImage(daylight.canvas,0,0,w,h);
      c.globalAlpha=1;
      c.drawImage(sky,0,0,w,h);
      c.globalAlpha=daylight.reveal;
      const r=landscape.canvas.getBoundingClientRect();
      c.drawImage(landscape.canvas,r.left,r.top,r.width,r.height);
      c.globalAlpha=1;
    },
  });
}catch(err){console.warn(err);glass=null;}
if(glass)landscape.canvas.after(glass.canvas);
// Buttons use the clear CSS glass (thin bright rim, pointer glare, springy press).
if(toolsLink)liquidGlass(toolsLink,{bezel:20});
liquidGlass(hint,{bezel:14,press:false});
let hintSeen=false;
try{hintSeen=localStorage.getItem('neo-thrown')==='1';}catch{}
if(!hintSeen){
  setTimeout(()=>{if(!hintSeen&&starLight>.6)hint.classList.add('show');},4500);
  setTimeout(()=>hint.classList.remove('show'),14000);
}
function dismissHint(){
  hintSeen=true;
  hint.classList.remove('show');
  try{localStorage.setItem('neo-thrown','1');}catch{}
}
addEventListener('pointerdown',e=>{
  if(!e.isPrimary||e.button>0||e.target.closest('a,button,input'))return;
  const s=pickStar(e.clientX,e.clientY,e.pointerType!=='mouse',true);
  if(!s)return;
  e.preventDefault();
  grab={s,id:e.pointerId,ox:s.x-e.clientX,oy:s.y-e.clientY,x:e.clientX,y:e.clientY,samples:[{x:e.clientX,y:e.clientY,t:e.timeStamp}]};
  s.grabbed=true;s.vx=s.vy=0;
  try{document.body.setPointerCapture(e.pointerId);}catch{}
  root.classList.add('grabbing');
  dismissHint();
});
addEventListener('pointermove',e=>{
  if(grab&&e.pointerId===grab.id){
    const list=e.getCoalescedEvents?.()||[];
    for(const c of list.length?list:[e])grab.samples.push({x:c.clientX,y:c.clientY,t:c.timeStamp});
    grab.x=e.clientX;grab.y=e.clientY;
    const cutoff=e.timeStamp-120;
    while(grab.samples.length>2&&grab.samples[0].t<cutoff)grab.samples.shift();
  }else if(!grab&&e.pointerType==='mouse'){
    root.classList.toggle('can-grab',!!(!e.target.closest('a')&&pickStar(e.clientX,e.clientY,false)));
  }
});
function release(e){
  if(!grab||(e&&e.pointerId!==grab.id))return;
  const {s,samples}=grab;
  const now=e?e.timeStamp:performance.now();
  const recent=samples.filter(p=>p.t>=now-90);
  let vx=0,vy=0;
  const a=recent[0],b=recent.at(-1);
  // Only throw if the pointer was still moving when it let go.
  if(a&&b&&b!==a&&now-b.t<60&&b.t-a.t>8){
    vx=(b.x-a.x)/((b.t-a.t)/1000);
    vy=(b.y-a.y)/((b.t-a.t)/1000);
  }
  const sp=Math.hypot(vx,vy);
  if(sp>MAX_SPEED){vx*=MAX_SPEED/sp;vy*=MAX_SPEED/sp;}
  s.vx=vx;s.vy=vy;s.grabbed=false;
  if(sp>900)fx.ring({x:s.x,y:s.y,r0:hitR(s),r1:hitR(s)+26,life:.35,width:1.5,color:tones[s.type.id],fill:0});
  grab=null;
  root.classList.remove('grabbing');
}
addEventListener('pointerup',release);
addEventListener('pointercancel',release);
addEventListener('blur',()=>release());

function doom(target,hitter,impact){
  target.doom=time;
  target.power=Math.min(2,impact/900);
  target.vx=hitter.vx*.12;target.vy=hitter.vy*.12;
  target.trail=[];
  fx.burst((target.x+hitter.x)/2,(target.y+hitter.y)/2,tones[target.type.id],10,320,{flash:30});
  fx.shake(3);
  // The thrower punches through and carries on, a bit slower.
  hitter.vx*=.62;hitter.vy*=.62;
}
function boom(s){
  fx.explode(s.x,s.y,{
    color:tones[s.type.id],accent:s.type.color,r:s.r,power:s.power,vx:s.vx,vy:s.vy,
    planets:s.plain?[]:[surfaces[s.design],...(s.second?[surfaces[(s.design+1)%4]]:[])],
  });
  // The shockwave shoves nearby stars outwards.
  const R=150+s.r*30;
  for(const o of systems){
    if(o===s||o.grabbed||o===eventStar||o.dim||o.doom!=null)continue;
    const dx=o.x-s.x,dy=o.y-s.y,d=Math.hypot(dx,dy);
    if(d>R||d<1)continue;
    const k=Math.min(700,(1-d/R)**1.5*(260+s.r*60)*Math.min(1.6,.6+s.power));
    o.vx+=dx/d*k;o.vy+=dy/d*k;
  }
  glass?.pulse(s.x,s.y,.5+s.power);
  s.dead=true;
}
function collide(){
  const list=systems.filter(s=>!s.dim&&s.doom==null&&!s.dead);
  for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++){
    const a=list[i],b=list[j];
    if(a.doom!=null||b.doom!=null)continue;
    const va=speedOf(a),vb=speedOf(b);
    if(va<30&&vb<30)continue;
    const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy)||.001,min=hitR(a)+hitR(b);
    if(d>=min)continue;
    const nx=dx/d,ny=dy/d;
    // Last Light and held stars are immovable; everything else is weighted by size.
    const fixedA=a.grabbed||a===eventStar,fixedB=b.grabbed||b===eventStar;
    const ma=fixedA?1e9:a.r*a.r+2,mb=fixedB?1e9:b.r*b.r+2;
    const overlap=min-d,share=mb/(ma+mb);
    if(!fixedA){a.x-=nx*overlap*share;a.y-=ny*overlap*share;}
    if(!fixedB){b.x+=nx*overlap*(1-share);b.y+=ny*overlap*(1-share);}
    const rv=(b.vx-a.vx)*nx+(b.vy-a.vy)*ny;
    if(rv>=0)continue;
    const impact=-rv;
    let hitter=va>=vb?a:b,target=hitter===a?b:a;
    // Last Light can't be destroyed: whatever hits it goes up instead.
    if(target===eventStar)[hitter,target]=[target,hitter];
    if(impact>BREAK&&!target.grabbed&&target!==eventStar){doom(target,hitter,impact);continue;}
    const e=.82,jimp=-(1+e)*rv/(1/ma+1/mb);
    a.vx-=jimp*nx/ma;a.vy-=jimp*ny/ma;
    b.vx+=jimp*nx/mb;b.vy+=jimp*ny/mb;
    if(impact>140)fx.burst(a.x+nx*hitR(a),a.y+ny*hitR(a),tones[hitter.type.id],Math.min(10,impact/60|0),impact*.35,{flash:16});
  }
}
function physics(dt){
  if(grab&&(grab.s.dim||grab.s.dead))release();
  // Fast stars move in small sub-steps so they can't skip past a target between frames.
  let fastest=0;
  for(const s of systems)fastest=Math.max(fastest,speedOf(s));
  const steps=Math.max(1,Math.min(10,Math.ceil(fastest*dt/6)));
  for(let i=0;i<steps;i++)step(dt/steps);
  if(dt>0)for(const s of systems){
    if(s.doom!=null)continue;
    if(speedOf(s)>160)s.trail.push({x:s.x,y:s.y});
    else if(s.trail.length)s.trail.shift();
    if(s.trail.length>16)s.trail.shift();
  }
}
function step(dt){
  for(const s of systems){
    if(s.doom!=null){
      s.x+=s.vx*dt;s.y+=s.vy*dt;
      if(time-s.doom>=.1)boom(s);
      continue;
    }
    if(s.grabbed){
      const k=1-Math.exp(-30*dt);
      const nx=s.x+(grab.x+grab.ox-s.x)*k,ny=s.y+(grab.y+grab.oy-s.y)*k;
      if(dt>0){s.vx+=((nx-s.x)/dt-s.vx)*.5;s.vy+=((ny-s.y)/dt-s.vy)*.5;}
      s.x=nx;s.y=ny;
    }else if(s.vx||s.vy){
      s.x+=s.vx*dt;s.y+=s.vy*dt;
      const f=Math.exp(-FRICTION*dt);
      s.vx*=f;s.vy*=f;
      if(Math.abs(s.vx)<.5&&Math.abs(s.vy)<.5)s.vx=s.vy=0;
    }
  }
  if(dt>0)collide();
}
function drawTrail(s){
  const t=s.trail;
  if(t.length<2)return;
  ctx.save();
  ctx.globalCompositeOperation='lighter';
  ctx.lineCap='round';
  ctx.strokeStyle=tones[s.type.id];
  for(let i=1;i<t.length;i++){
    const k=i/t.length;
    ctx.globalAlpha=k*.55*starLight;
    ctx.lineWidth=(s.r*1.6+1)*k;
    ctx.beginPath();ctx.moveTo(t[i-1].x,t[i-1].y);ctx.lineTo(t[i].x,t[i].y);ctx.stroke();
  }
  ctx.restore();
}
function drawPlain(s,t){
  const size=s.r*(9+Math.sin(t*2+s.phase));
  ctx.save();
  ctx.globalCompositeOperation='lighter';
  ctx.globalAlpha=starLight;
  ctx.drawImage(sprite(tones[s.type.id]),s.x-size/2,s.y-size/2,size,size);
  ctx.restore();
}
function drawHeld(s){
  const rad=hitR(s)+9+1.5*Math.sin(time*7);
  ctx.save();
  ctx.globalCompositeOperation='lighter';
  ctx.globalAlpha=.35;
  ctx.drawImage(sprite(tones[s.type.id],false),s.x-rad*2,s.y-rad*2,rad*4,rad*4);
  ctx.globalAlpha=.55;
  ctx.strokeStyle='#ffffff';
  ctx.lineWidth=1;
  ctx.setLineDash([3,5]);
  ctx.lineDashOffset=-time*14;
  ctx.beginPath();ctx.arc(s.x,s.y,rad,0,tau);ctx.stroke();
  ctx.restore();
}
function drawDoom(s){
  // The beat before the bang: the star swells, whitens and trembles.
  const p=Math.min(1,(time-s.doom)/.1);
  const x=s.x+(Math.random()-.5)*3*p,y=s.y+(Math.random()-.5)*3*p;
  ctx.save();
  ctx.globalCompositeOperation='lighter';
  ctx.globalAlpha=.5+.5*p;
  const size=s.r*(12+40*p*p);
  ctx.drawImage(sprite(tones[s.type.id]),x-size/2,y-size/2,size,size);
  ctx.globalAlpha=p;
  const core=s.r*(2+3*p);
  ctx.drawImage(sprite('#ffffff'),x-core*2,y-core*2,core*4,core*4);
  ctx.restore();
}
function roll(){
  let n=Math.random()*100;
  for(const type of types){
    n-=type.chance;
    if(n<0)return type;
  }
  return types.at(-1);
}
// We're on the ground looking up: the whole sky turns slowly around a pole
// above the top of the screen, so stars arc across from right to left.
const pole=()=>({x:innerWidth*.5,y:-innerHeight*.55});
const skyBottom=()=>innerHeight*.9;
function turn(o,a,P){
  const dx=o.x-P.x,dy=o.y-P.y,c=Math.cos(a),sn=Math.sin(a);
  o.x=P.x+dx*c-dy*sn;o.y=P.y+dx*sn+dy*c;
}
// The point where a circle of radius rho around the pole first comes into view.
function entry(rho,m){
  const P=pole();
  for(let i=1;i<360;i++){
    const th=i/360*Math.PI,x=P.x+rho*Math.cos(th),y=P.y+rho*Math.sin(th);
    if(x<innerWidth+m&&x>-m&&y>-m&&y<skyBottom()+m)return {x,y};
  }
  return null;
}
function randomSkyPoint(){
  return {x:Math.random()*innerWidth,y:Math.random()*skyBottom()};
}
function spawn(initial=false){
  const type=roll();
  const r=Math.min(innerWidth*.17,radii[type.id]*(.85+.3*Math.random()));
  let at=randomSkyPoint();
  if(!initial){
    const P=pole();
    at=entry(Math.hypot(at.x-P.x,at.y-P.y),r*12+10);
    if(!at)return;
  }
  systems.push({x:at.x,y:at.y,r,type,phase:Math.random()*tau,design:Math.floor(Math.random()*4),second:type.id>=2,vx:0,vy:0,trail:[]});
}
// A plain background star picked up by the pointer becomes a throwable star.
function liftDot(dot){
  const sys={x:dot.x,y:dot.y,r:.9+dot.r*1.3,type:types[dot.r>1?1:0],phase:Math.random()*tau,design:0,second:false,plain:true,vx:0,vy:0,trail:[]};
  systems.push(sys);
  resetDot(dot);
  return sys;
}
function resetDot(dot){
  const P=pole(),at=entry(dot.rho,3);
  if(at){dot.x=at.x;dot.y=at.y;}
}
function resize(){
  const ratio=Math.min(devicePixelRatio,2);
  sky.width=innerWidth*ratio;sky.height=innerHeight*ratio;
  ctx.setTransform(ratio,0,0,ratio,0,0);
  const P=pole();
  dots=Array.from({length:Math.min(560,Math.max(90,innerWidth*innerHeight/4600))},()=>{
    const x=Math.random()*innerWidth,y=Math.random()*innerHeight;
    return {x,y,r:.48+Math.random()**2*1.1,rho:Math.hypot(x-P.x,y-P.y),tw:Math.random()*tau};
  });
  for(const s of systems) s.x=Math.min(s.x,innerWidth-s.r);
}
resize();
addEventListener('resize',resize);
const density=()=>Math.max(10,Math.min(42,innerWidth*innerHeight/35000));
for(let i=0;i<density();i++)spawn(true);
const toolStars=tools.map((canvas,i)=>({
  canvas,x:240,y:240,r:15,phase:i*1.74,design:i,type:types[[2,0,1,2][i]],
  second:false
}));

function centre(s){
  if(!s.canvas)return s;
  const rect=s.canvas.getBoundingClientRect();
  return {x:rect.left+rect.width*s.x/480,y:rect.top+rect.height*s.y/480};
}
function eclipse(){
  if(time<nextShot)return;
  const target=[...systems,...toolStars].find(s=>s!==eventStar&&!s.dim);
  if(target){
    const {x,y}=centre(target);
    target.dim=true;
    beam={x,y,start:time};
    nextShot=time+.15;
  }else if(!resumeAt){
    resumeAt=time+3;
  }else if(time>=resumeAt){
    systems=[eventStar];
    eventStar.spent=true;
    eventStar=null;
    for(const s of toolStars)s.dim=false;
    beam=null;
    nextSpawn=travel;
  }
}
function frame(now){
  const dt=Math.min(.25,(now-last)/1000);
  last=now;
  const paused=document.hidden;
  if(!paused)time+=dt;
  const scroll=paused||eventStar?0:dt*speed*(reduced.matches ? .25 : 1);
  travel+=scroll;
  const motion=reduced.matches?0:time;
  daylight.update(time,dt);
  starLight=daylight.brightStars;
  const faint=daylight.faintStars;
  ctx.clearRect(0,0,innerWidth,innerHeight);
  const pdt=paused?0:dt;
  if(!reduced.matches){
    auroras.update(time,!!eventStar||!daylight.dark);
    auroras.draw(ctx,time,innerWidth,innerHeight,daylight.auroras);
  }
  physics(pdt);
  fx.update(pdt);
  const [shakeX,shakeY]=fx.offset();
  ctx.save();
  ctx.translate(shakeX,shakeY);
  heading.style.transform=shakeX||shakeY?`translate(${shakeX*.45}px,${shakeY*.45}px)`:'';
  const P=pole();
  const spin=scroll*9/innerHeight;
  const big=systems.filter(s=>!s.plain&&!s.dead).length;
  if(!eventStar && !paused){
    // Keep the sky full: new stars rise in at the edge; after Last Light
    // has emptied the sky they twinkle back in anywhere.
    if(big<density()*.5){spawn(true);const n=systems.at(-1);if(starLight>.5)fx.flash({x:n.x,y:n.y,r:n.r*8,life:.8,color:tones[n.type.id]});}
    else if(big<density()&&time>=nextSpawn){spawn();nextSpawn=time+.4;}
  }
  for(const s of systems){
    if(!s.grabbed&&s.doom==null&&spin)turn(s,spin,P);
    if(s.y>=0 && s.y<=innerHeight && s.x>=0 && s.x<=innerWidth && !paused && !eventStar && !s.grabbed){
      if(s.type.id===6&&!s.spent&&starLight>.9){
        s.y=Math.max(s.y,s.r*12);eventStar=s;resumeAt=0;nextShot=time+.4;
      }
    }
  }
  if(eventStar && !paused)eclipse();
  ctx.fillStyle='white';
  const low=innerHeight*.92;
  for(const dot of dots){
    if(spin){
      turn(dot,spin,P);
      if(dot.x<-3||dot.y>innerHeight+3)resetDot(dot);
    }
    // Stars fade and dim towards the horizon, where there's more air to look through.
    const haze=Math.max(.2,Math.min(1,(low-dot.y)/(innerHeight*.45)));
    if(!faint)continue;
    ctx.globalAlpha=(eventStar ? .065 : (.25+dot.r*.35+.12*Math.sin(motion*1.3+dot.tw))*haze)*faint;
    ctx.beginPath();ctx.arc(dot.x,dot.y,dot.r,0,tau);ctx.fill();
  }
  ctx.globalAlpha=1;
  if(!reduced.matches){
    skyEvents.update(time,!!eventStar,pdt,daylight.dark);
    skyEvents.draw(ctx,time);
  }
  systems=systems.filter(s=>!s.dead&&(s.grabbed||s===eventStar||(s.y<innerHeight+12*s.r&&s.y>-500&&s.x>-400&&s.x<innerWidth+500)));
  for(const s of systems)if(starLight && !s.dim && s!==eventStar)drawTrail(s);
  for(const s of systems){
    if(!starLight || s.dim || s===eventStar)continue;
    if(s.doom!=null){drawDoom(s);continue;}
    if(s.plain)drawPlain(s,motion);
    else draw(ctx,s,motion);
    if(s.grabbed)drawHeld(s);
  }
  for(const s of toolStars){
    const c=s.canvas.getContext('2d');
    c.clearRect(0,0,480,480);
    s.x=240+Math.sin(motion*.46+s.phase)*26;
    s.y=240+Math.sin(motion*.62+s.phase)*32;
    draw(c,s,motion);
    s.canvas.style.filter=s.dim?'grayscale(1) brightness(.25)':'';
  }
  if(eventStar){
    draw(ctx,eventStar,motion);
    if(beam && time-beam.start<.15){
      ctx.save();
      ctx.globalAlpha=1-(time-beam.start)/.15;
      ctx.strokeStyle='#ff4976';ctx.lineWidth=5;
      ctx.beginPath();ctx.moveTo(eventStar.x,eventStar.y);ctx.lineTo(beam.x,beam.y);ctx.stroke();
      ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.stroke();
      ellipse(ctx,beam.x,beam.y,9,9,'#ff9dae');
      ctx.restore();
    }
  }
  daylight.clouds.draw(ctx,daylight.sun.altitude,reduced.matches?0:pdt);
  fx.draw(ctx);
  ctx.restore();
  fx.drawTint(ctx,innerWidth,innerHeight);
  if(glass&&!paused)glass.render(time,pdt);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
if(location.search.includes('skydebug'))window.__neoSky={daylight,get systems(){return systems;},get dots(){return dots;},skyEvents,fx,auroras,get time(){return time;}};
