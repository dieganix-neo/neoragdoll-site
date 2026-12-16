import { createSkyEvents } from '/sky-events.js';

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
const ctx=sky.getContext('2d');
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
      c.globalAlpha=(1-age)*.68;
      ellipse(c,d*Math.cos(a),d*Math.sin(a),.68,.68,color);
    }
  }
  c.globalAlpha=1;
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
const skyEvents=createSkyEvents();
function roll(){
  let n=Math.random()*100;
  for(const type of types){
    n-=type.chance;
    if(n<0)return type;
  }
  return types.at(-1);
}
function spawn(initial=false){
  const type=roll();
  const r=Math.min(innerWidth*.17,radii[type.id]*(.85+.3*Math.random()));
  const margin=r*1.7;
  const x=margin+Math.random()*(innerWidth-margin*2);
  const y=initial ? margin+Math.random()*Math.max(0,innerHeight-2*margin) : -r*12;
  systems.push({x,y,r,type,phase:Math.random()*tau,design:Math.floor(Math.random()*4),second:type.id>=2,velocity:13+Math.random()*18});
}
function resize(){
  const ratio=Math.min(devicePixelRatio,2);
  sky.width=innerWidth*ratio;sky.height=innerHeight*ratio;
  ctx.setTransform(ratio,0,0,ratio,0,0);
  dots=Array.from({length:Math.min(500,Math.max(70,innerWidth*innerHeight/5200))},()=>({
    x:Math.random()*innerWidth,y:Math.random()*innerHeight,r:.48+Math.random()**2*1.1
  }));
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
  ctx.clearRect(0,0,innerWidth,innerHeight);
  if(!eventStar && !paused && travel>=nextSpawn){
    spawn();
    nextSpawn=travel+innerHeight/(22*density());
  }
  for(const s of systems){
    s.y+=scroll*s.velocity;
    if(s.y>=0 && s.y<=innerHeight && !paused && !eventStar){
      if(s.type.id===6&&!s.spent){
        s.y=Math.max(s.y,s.r*12);eventStar=s;resumeAt=0;nextShot=time+.4;
      }
    }
  }
  if(eventStar && !paused)eclipse();
  ctx.fillStyle='white';
  for(const dot of dots){
    dot.y=(dot.y+scroll*(7+dot.r*12))%innerHeight;
    ctx.globalAlpha=eventStar ? .065 : .25+dot.r*.35+.12*Math.sin(motion+dot.x);
    ctx.beginPath();ctx.arc(dot.x,dot.y,dot.r,0,tau);ctx.fill();
  }
  ctx.globalAlpha=1;
  if(!reduced.matches){
    skyEvents.update(time,!!eventStar);
    skyEvents.draw(ctx,time);
  }
  systems=systems.filter(s=>s.y<innerHeight+12*s.r);
  for(const s of systems)if(!s.dim && s!==eventStar)draw(ctx,s,motion);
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
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
