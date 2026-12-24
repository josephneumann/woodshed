/* Winter on Home: snow drifting past the shed in slow gusts, and the lamp in its window flickering.
   Both run on one clock, and only while the scene can be seen: not in a hidden tab (the browser stops
   asking for frames), not scrolled away, not in Stage. For reduced motion they hold still. */
(function(){
  const lamp=document.querySelector('.lamplight'), canvas=document.querySelector('.snow'), c=canvas.getContext('2d');
  const calm=matchMedia('(prefers-reduced-motion: reduce)');
  let W=0, H=0, flakes=[], seen=false, frame=0, rest=0, last=0, t=Math.random()*1000;

  // one soft flake, a little long in the wind, stamped at every size
  const stamp=document.createElement('canvas'), d=stamp.getContext('2d'); stamp.width=stamp.height=32;
  d.filter='blur(2.5px)'; d.fillStyle='#fff'; d.ellipse(16,16,9,6.5,.5,0,7); d.fill();

  // x and y are parts of the canvas, 0 to 1, so a resize moves nothing; z is nearness: most are far, a few are close
  const flake=()=>{ const z=Math.random()**2.5; return {x:Math.random(),y:Math.random(),z,r:1.3+3.4*z,a:.5+.45*Math.random()-.15*z,sway:Math.random()*6.28,rate:.4+Math.random()*.7}; };

  // an oil lamp: a slow uneven breath, and now and then, when three slow waves meet, a dip with a shiver in it
  function flicker(){
    const breath=.05*Math.sin(t*.9)+.03*Math.sin(t*2.3+1), dip=Math.max(0,Math.sin(t*.61)+Math.sin(t*.97)+Math.sin(t*1.43)-1.6);
    lamp.style.setProperty('--lit',(.8+breath-dip*(.29+.12*Math.sin(t*17)+.07*Math.sin(t*29))).toFixed(3));
  }
  function draw(dt){
    c.clearRect(0,0,W,H);
    for(const f of flakes){
      const x=f.x*W, y=f.y*H, near=(.35+f.z*1.5)*dt, gust=20+13*Math.sin(t*.23-x*.0021)+8*Math.sin(t*.57-x*.0047+y*.002);   // gusts cross the scene
      c.globalAlpha=f.a*Math.min(1,Math.max(0,(.92-f.y)*5));   // gone before the steps along the bottom
      c.drawImage(stamp,x-f.r,y-f.r,f.r*2,f.r*2);
      f.x+=(gust+5*Math.sin(t*f.rate+f.sway))*near/W; f.y+=(13+3*Math.cos(t*f.rate*.8+f.sway))*near/H;
      if(f.x>1.01)f.x=-.01; if(f.y>1){ f.y=-.01; f.x=Math.random(); }
    }
  }
  // about thirty frames a second is plenty for something this slow, so it rests between them
  function tick(now){
    const dt=Math.min(.1,(now-last)/1000); last=now; t+=dt; flicker(); draw(dt);
    rest=setTimeout(()=>{ frame=requestAnimationFrame(tick); },25);
  }
  function run(){
    clearTimeout(rest); cancelAnimationFrame(frame);
    if(calm.matches)lamp.style.removeProperty('--lit');
    else if(seen){ last=performance.now(); frame=requestAnimationFrame(tick); }
  }
  new ResizeObserver(()=>{
    const k=Math.min(devicePixelRatio,1.5); W=canvas.clientWidth; H=canvas.clientHeight; if(!W||!H)return;
    canvas.width=W*k; canvas.height=H*k; c.scale(k,k);
    const n=Math.round(W*H/3300); while(flakes.length<n)flakes.push(flake()); flakes.length=n;
    draw(0);
  }).observe(canvas);
  new IntersectionObserver(e=>{ seen=e.at(-1).isIntersecting; run(); }).observe(canvas);
  calm.addEventListener('change',run);
})();
