/* Winter on Home. Snow drifts past the shed in slow gusts and blows aside for the pointer; the woods
   shift a little in depth; the lamp in the window flickers. The shed warms up as today's steps get done:
   the lamp burns brighter and the chimney smokes. A click on the shed brings the night down, or lifts it.
   It all runs on one clock, and only while the scene can be seen: not in a hidden tab (the browser stops
   asking for frames) and not scrolled away. For reduced motion it holds still. */
window.WoodshedWinter=(function(){
  const home=document.querySelector('.home'), view=home.querySelector('.view'), lamp=home.querySelector('.mid i'), shed=document.getElementById('shed');
  const canvas=home.querySelector('.snow'), c=canvas.getContext('2d'), calm=matchMedia('(prefers-reduced-motion: reduce)');
  const CHIMNEY=[.706,.622];   // where its mouth is in the picture
  const L=WoodshedLighting;
  let W=0, H=0, flakes=[], puffs=[], seen=false, frame=0, rest=0, last=0, t=Math.random()*1000, due=0;
  let warm=0, fire=false, eager=0, lift=0;                                   // how much is done today, and whether the pointer is on something that starts it
  let mouse={x:0,y:0}, at={x:0,y:0}, wind={x:-999,y:0,vx:0,vy:0,when:0};      // where the scene should lean, where it is, and the air the pointer moves

  // one soft flake, a little long in the wind, and one soft puff of smoke, stamped at every size
  const stamp=(size,blur,rx,ry,color='#fff')=>{ const s=document.createElement('canvas'), d=s.getContext('2d'); s.width=s.height=size; d.filter='blur('+blur+'px)'; d.fillStyle=color; d.ellipse(size/2,size/2,rx,ry,.5,0,7); d.fill(); return s; };
  const snow=stamp(32,2.5,9,6.5), smoke=stamp(64,9,17,15), smokeByDay=stamp(64,9,17,15,'#7f8f8a');

  // x and y are parts of the canvas, 0 to 1, so a resize moves nothing; z is nearness: most are far, a few are close
  const flake=()=>{ const z=Math.random()**2.5; return {x:Math.random(),y:Math.random(),z,vx:0,vy:0,r:1.3+3.4*z,a:.5+.45*Math.random()-.15*z,sway:Math.random()*6.28,rate:.4+Math.random()*.7}; };

  // an oil lamp: a slow uneven breath, and now and then, when three slow waves meet, a dip with a shiver in it
  const glow=()=>.7+.2*warm+.1*lift;
  function flicker(){
    const breath=.05*Math.sin(t*.9)+.03*Math.sin(t*2.3+1), dip=Math.max(0,Math.sin(t*.61)+Math.sin(t*.97)+Math.sin(t*1.43)-1.6);
    lamp.style.setProperty('--lit',(glow()+breath-dip*(.29+.12*Math.sin(t*17)+.07*Math.sin(t*29))).toFixed(3));
  }
  function lean(dt){
    const k=1-Math.exp(-dt*2.6); lift+=(eager-lift)*k;
    at.x+=(mouse.x+.22*Math.sin(t*.13)-at.x)*k; at.y+=(mouse.y+.2*Math.sin(t*.1+2)-at.y)*k;
    view.style.setProperty('--px',(-at.x).toFixed(4)); view.style.setProperty('--py',(-at.y).toFixed(4));
  }
  function drawSmoke(dt){
    if(fire&&(due-=dt)<0){ due=.5; puffs.push({x:0,y:0,age:0,turn:Math.random()*6.28,life:7+Math.random()*3}); }
    const x0=view.offsetLeft+view.offsetWidth*CHIMNEY[0]-at.x*8, y0=view.offsetTop+view.offsetHeight*CHIMNEY[1]-at.y*3, s=view.offsetWidth/1500, puff=L.now()==='day'?smokeByDay:smoke;
    for(const p of puffs)p.age+=dt;
    puffs=puffs.filter(p=>p.age<p.life);   // only then drawn: a puff past its life has no opacity to give, and would flash white
    for(const p of puffs){
      const u=p.age/p.life, r=(5+34*u)*s;
      p.x+=(3+(12+7*Math.sin(t*.23))*u+3*Math.sin(t*.7+p.turn)*u)*s*dt; p.y-=(17-8*u)*s*dt;
      c.globalAlpha=.3*Math.min(1,u*9)*(1-u)**1.4*(.6+.4*warm); c.drawImage(puff,x0+p.x-r,y0+p.y-r,r*2,r*2);
    }
  }
  function drawSnow(dt,now){
    const blowing=now-wind.when<120, die=Math.exp(-dt*1.5);
    for(const f of flakes){
      const x=f.x*W-at.x*f.z*26, y=f.y*H, near=(.35+f.z*1.5)*dt, gust=20+13*Math.sin(t*.23-x*.0021)+8*Math.sin(t*.57-x*.0047+y*.002);   // gusts cross the scene
      if(blowing){ const dx=x-wind.x, dy=y-wind.y, k=Math.exp(-(dx*dx+dy*dy)/16000)*(.25+f.z); f.vx+=(wind.vx*.5-f.vx)*k*.3; f.vy+=(wind.vy*.5-f.vy)*k*.3; }
      f.vx*=die; f.vy*=die;
      c.globalAlpha=f.a*Math.min(1,Math.max(0,(.92-f.y)*5));   // gone before the steps along the bottom
      c.drawImage(snow,x-f.r,y-f.r,f.r*2,f.r*2);
      f.x+=((gust+5*Math.sin(t*f.rate+f.sway))*near+f.vx*dt)/W; f.y+=((13+3*Math.cos(t*f.rate*.8+f.sway))*near+f.vy*dt)/H;
      if(f.x>1.02)f.x=-.02; else if(f.x<-.02)f.x=1.02;
      if(f.y>1){ f.y=-.01; f.x=Math.random(); } else if(f.y<-.05)f.vy=0;
    }
  }
  function draw(dt,now){ c.clearRect(0,0,W,H); drawSmoke(dt); drawSnow(dt,now); }
  // about thirty frames a second is plenty for snow; while the scene leans after the pointer it takes every frame
  function tick(now){
    const dt=Math.min(.1,(now-last)/1000); last=now; t+=dt; lean(dt); flicker(); draw(dt,now); const story=WoodshedArrival.draw(dt);
    const next=()=>{ frame=requestAnimationFrame(tick); };
    if(story||now-wind.when<1500)next(); else rest=setTimeout(next,25);
  }
  function run(){
    clearTimeout(rest); cancelAnimationFrame(frame);
    if(calm.matches){ ['--px','--py'].forEach(p=>view.style.removeProperty(p)); lamp.style.setProperty('--lit',glow().toFixed(3)); WoodshedArrival.draw(0); }
    else if(seen){ last=performance.now(); frame=requestAnimationFrame(tick); }
  }

  home.addEventListener('pointermove',e=>{
    const b=canvas.getBoundingClientRect(), now=performance.now(), x=e.clientX-b.left, y=e.clientY-b.top, dt=Math.max(8,now-wind.when)/1000, cap=v=>Math.max(-700,Math.min(700,v));
    wind=dt<.2?{x,y,vx:cap((x-wind.x)/dt),vy:cap((y-wind.y)/dt),when:now}:{x,y,vx:0,vy:0,when:now};
    if(e.pointerType==='mouse')mouse={x:x/W*2-1,y:Math.min(1,y/H*2-1)};
    eager=e.pointerType==='mouse'&&e.target.closest('.go,#shed')?1:0;
  },{passive:true});
  home.addEventListener('pointerleave',()=>{ mouse={x:0,y:0}; eager=0; });

  const label=()=>{ shed.title=L.now()==='day'?'Let night fall':'Let the day come'; shed.setAttribute('aria-label',shed.title); };
  shed.addEventListener('click',()=>{ const turn=()=>L.set(L.now()==='day'?'night':'day'); if(document.startViewTransition&&!calm.matches)document.startViewTransition(turn); else turn(); });
  document.addEventListener('lighting',label); label();

  new ResizeObserver(()=>{
    const k=Math.min(devicePixelRatio,1.5); W=canvas.clientWidth; H=canvas.clientHeight; if(!W||!H)return;
    canvas.width=W*k; canvas.height=H*k; c.scale(k,k);
    const n=Math.round(W*H/3300); while(flakes.length<n)flakes.push(flake()); flakes.length=n;
    draw(0,0);
  }).observe(canvas);
  new IntersectionObserver(e=>{ seen=e.at(-1).isIntersecting; run(); }).observe(canvas);
  calm.addEventListener('change',run);
  return { warm(share,burning){ warm=share; fire=burning; if(calm.matches)run(); } };
})();
