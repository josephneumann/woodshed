/* Someone comes home, on Home. A sled comes through the pines behind a dog, a guitar strapped to it and a
   lantern swinging at the front. An old man stops, takes the guitar on his back and walks past the lit window;
   the dog, which cannot keep still, goes in first; then he sits down to play, and stays there in the window. It is told once each time
   the app is opened, and again on a click on the sled. For reduced motion he is already home.
   All of it is drawn, in the units of the scene's picture (2400 wide, scripts/draw-scenes.html), as a function
   of the time T since it began. winter.js keeps the clock and calls draw(). */
window.WoodshedArrival=(function(){
  const canvas=document.querySelector('.film'), c=canvas.getContext('2d'), sledBtn=document.getElementById('sled');
  const calm=matchMedia('(prefers-reduced-motion: reduce)'), TOP=1020, TALL=270;      // the strip of the picture it covers
  const WIN=[1524,1084,75,57.75], DOOR=[1692,1087,39,75], SET=14.4, H=21.4, END=H+11;   // window and door: x, y, wide, tall; when he sets off, when he reaches the door, when he is playing
  const STOP=1392, V=175, RIDE=10, SLOW=2.6;                                          // where the sled stops, how fast it comes, how long that takes
  const NIGHT={ink:'#10171a',coat:'#1a2326',soft:'#33413f',rim:'rgba(176,192,186,.6)',wood:'#8a7450',pale:'#5d6c68',track:'rgba(14,20,21,.42)',edge:'rgba(178,192,187,.2)',hair:'#ccd2cb',skin:'#8d7b68',glow:.5,spray:'#aebbb6'};
  const DAY={ink:'#46544f',coat:'#54645f',soft:'#7f908a',rim:'rgba(250,252,250,.85)',wood:'#a48c62',pale:'#a9b6b1',track:'rgba(120,138,131,.36)',edge:'rgba(255,255,255,.75)',hair:'#c9cfca',skin:'#b0957c',glow:.34,spray:'#ffffff'};
  const ROOM={ink:'#2f2014',coat:'#4b3522',soft:'#614630',rim:'#ffe6b4',wood:'#96642f',pale:'#dcc095',hair:'#fff1d3',skin:'#a5764a'};   // indoors, with the lamp behind them
  let T=END, P=NIGHT, since=0;
  const {sin,cos,PI,max,min,abs,hypot,atan2,acos,floor}=Math;
  const clamp=(v,a=0,b=1)=>max(a,min(b,v)), ease=u=>u*u*(3-2*u), mix=(a,b,u)=>a+(b-a)*u;
  const part=(a,b)=>ease(clamp((T-a)/(b-a)));              // how far through the stretch from a to b, starting and ending softly
  const ground=x=>1205+3*sin(x/190)+1.2*sin(x/61);

  // ---- brush ----
  function shape(fill,f){ c.beginPath(); f(); c.fillStyle=fill; c.fill(); }
  function line(color,w,f){ c.beginPath(); f(); c.strokeStyle=color; c.lineWidth=w; c.stroke(); }
  function at(x,y,turn,scale,f){ c.save(); c.translate(x,y); c.rotate(turn); c.scale(scale[0]??scale,scale[1]??scale); f(); c.restore(); }
  // the joint between two bones, bent to the side of `way`
  function joint(ax,ay,bx,by,l1,l2,way){
    const d=min(hypot(bx-ax,by-ay),l1+l2-.01), a=atan2(by-ay,bx-ax), k=acos(clamp((l1*l1+d*d-l2*l2)/(2*l1*d),-1,1));
    return [ax+l1*cos(a+way*k),ay+l1*sin(a+way*k)];
  }
  // a limb: thicker at the top than at the end
  function limb(color,ax,ay,bx,by,l1,l2,way,w1,w2){
    const [kx,ky]=joint(ax,ay,bx,by,l1,l2,way), n=(x1,y1,x2,y2)=>{ const d=hypot(x2-x1,y2-y1)||1; return [-(y2-y1)/d,(x2-x1)/d]; };
    const [ux,uy]=n(ax,ay,kx,ky), [vx,vy]=n(kx,ky,bx,by), wm=(w1+w2)/2;
    shape(color,()=>{ c.moveTo(ax+ux*w1/2,ay+uy*w1/2); c.lineTo(kx+ux*wm/2,ky+uy*wm/2); c.lineTo(kx-ux*wm/2,ky-uy*wm/2); c.lineTo(ax-ux*w1/2,ay-uy*w1/2); });
    shape(color,()=>{ c.moveTo(kx+vx*wm/2,ky+vy*wm/2); c.lineTo(bx+vx*w2/2,by+vy*w2/2); c.lineTo(bx-vx*w2/2,by-vy*w2/2); c.lineTo(kx-vx*wm/2,ky-vy*wm/2); });
    for(const [x,y,w] of [[ax,ay,w1],[kx,ky,wm],[bx,by,w2]])shape(color,()=>c.arc(x,y,w/2,0,7));
  }
  function halo(x,y,rx,ry,a){ if(a<.004)return; c.save(); c.translate(x,y); c.scale(1,ry/rx); const g=c.createRadialGradient(0,0,0,0,0,rx); for(let i=0;i<=6;i++){ const u=i/6; g.addColorStop(u,`rgba(246,201,128,${a*(1-u)*(1-u)*(1+2*u)})`); } c.fillStyle=g; c.fillRect(-rx,-rx,rx*2,rx*2); c.restore(); }

  // ---- the guitar: middle of its body at 0,0 and the neck along x ----
  function guitar(q=P){
    const body=()=>{ c.moveTo(-11,0); c.bezierCurveTo(-11,-9.6,-2.4,-10,.8,-6.1); c.bezierCurveTo(3.2,-8.2,9.8,-7.6,10,0); c.bezierCurveTo(9.8,7.6,3.2,8.2,.8,6.1); c.bezierCurveTo(-2.4,10,-11,9.6,-11,0); };
    shape(q.ink,()=>{ c.rect(8,-1.25,22,2.5); c.moveTo(29.5,-1.4); c.lineTo(36,-2.5); c.lineTo(36.6,2.4); c.lineTo(29.5,1.4); });
    shape(q.wood,body);
    line(q.ink,1.1,body);
    shape(q.ink,()=>c.arc(3,0,2.5,0,7)); line(q.ink,1.3,()=>{ c.moveTo(-5.4,-2.9); c.lineTo(-5.4,2.9); });
    line('rgba(255,240,205,.45)',.45,()=>{ c.moveTo(-5.4,-.5); c.lineTo(28,-.4); c.moveTo(-5.4,.6); c.lineTo(28,.5); });
    line(q.rim,.7,()=>{ c.moveTo(-9.8,-4.2); c.bezierCurveTo(-7.6,-8.6,-2.4,-8.8,.6,-5.6); });
  }

  // ---- the sled: its back end on the ground at 0,0 ----
  function sled(x,y,tilt,sway,loaded){
    at(x,y,tilt,1,()=>{
      c.lineCap=c.lineJoin='round';
      line(P.soft,1.4,()=>{ for(const u of [6,27,48]){ c.moveTo(u+2.5,-2); c.lineTo(u+1.5,-10); } });                // far side
      { shape(P.coat,()=>c.roundRect(5,-17.5,17,8.5,4)); line(P.soft,.9,()=>{ c.moveTo(10,-17.5); c.lineTo(10,-9); c.moveTo(17,-17.5); c.lineTo(17,-9); }); line(P.rim,.8,()=>{ c.moveTo(8,-17.4); c.lineTo(19,-17.4); }); }
      if(!loaded)line(P.ink,1.2,()=>{ c.moveTo(36,-10); c.quadraticCurveTo(39,-14,42,-9); c.moveTo(47,-11); c.quadraticCurveTo(52,-10,50,-4); });
      line(P.ink,2.1,()=>{ c.moveTo(-27,0); c.lineTo(52,0); c.bezierCurveTo(64,0,71,-4,71.5,-14); });                  // runner, turned up at the front
      line(P.ink,1.7,()=>{ for(const u of [4,25,46]){ c.moveTo(u,-1); c.lineTo(u-1,-10); } c.moveTo(-1,-10); c.lineTo(58,-10); c.lineTo(71.5,-13); });
      line(P.ink,1.9,()=>{ c.moveTo(4,-9); c.bezierCurveTo(1,-20,0,-27,-3,-35); c.quadraticCurveTo(-5,-38,-9,-37.5); c.moveTo(-1.5,-27); c.quadraticCurveTo(22,-21,57,-10.5); });
      if(loaded){ at(...LOAD,1.08,()=>guitar()); line(P.ink,1.6,()=>{ c.moveTo(37,-10); c.quadraticCurveTo(35.4,-22,38.4,-31.5); c.moveTo(49,-11); c.quadraticCurveTo(47.6,-22,49.4,-30.6); }); }   // strapped down
      line(P.rim,.8,()=>{ c.moveTo(1,-11.2); c.lineTo(28,-11.2); c.moveTo(-25,-1.3); c.lineTo(50,-1.3); });
      line(P.ink,1.5,()=>{ c.moveTo(60,-11); c.bezierCurveTo(61,-24,62,-36,68,-37); c.quadraticCurveTo(72,-37.4,72.4,-34); });   // the hook, and the lantern on it
      at(72.4,-34,sway,1,()=>{
        line(P.ink,.9,()=>{ c.moveTo(-2.4,4); c.quadraticCurveTo(0,-1.5,2.4,4); });
        shape('#ffdf9f',()=>c.roundRect(-2.4,4.4,4.8,6.4,1)); shape('#fff4d2',()=>c.ellipse(0,8,1,2,0,0,7));
        shape(P.ink,()=>{ c.rect(-3,3.2,6,1.6); c.rect(-3.2,10.4,6.4,1.7); }); line(P.ink,.6,()=>{ c.moveTo(-2.5,4.6); c.lineTo(-2.5,10.6); c.moveTo(2.5,4.6); c.lineTo(2.5,10.6); });
      });
    });
  }
  const RIDER=16;                                               // how far behind the first post he stands
  const LOAD=[42,-21.6,PI+.24];                                    // where the guitar lies on it

  // ---- the dog: between its feet at 0,0, looking right ----
  // its head, from the neck at 0,0
  function muzzle(q,tilt,ears=0){
    at(0,0,tilt,1,()=>{
      shape(q.ink,()=>{ c.moveTo(-6,4); c.bezierCurveTo(-5,-2.6,-2,-6.4,1.4,-8); c.lineTo(1.2-ears*2.4,-14.6+ears); c.quadraticCurveTo(4.4,-12.6,5.4,-8.8); c.lineTo(8-ears*2,-13.6+ears); c.quadraticCurveTo(10,-10.6,9.8,-7); c.quadraticCurveTo(11,-5,17,-3.6); c.quadraticCurveTo(19,-2.8,17.8,-.8); c.quadraticCurveTo(15,.8,11.4,1.2); c.quadraticCurveTo(11,5,7,8.6); c.lineTo(-3,9); });
      shape(q.pale,()=>{ c.moveTo(17.4,-1.2); c.quadraticCurveTo(12,-1.8,9.6,-4.2); c.quadraticCurveTo(8.4,-1,5.8,.4); c.quadraticCurveTo(6,5,3.4,8.8); c.lineTo(7,8.6); c.quadraticCurveTo(11,5,11.4,1.2); c.quadraticCurveTo(15,.8,17.4,-1.2); });
      shape(q.pale,()=>c.ellipse(9,-6,1.1,.6,.4,0,7)); shape(q.ink,()=>c.arc(17.8,-2.6,1.1,0,7));
      line(q.rim,.8,()=>{ c.moveTo(-4.6,-1); c.quadraticCurveTo(-3,-6,1,-8.2); });
    });
  }
  function brush(q){                                              // a full tail, from its root at 0,0
    shape(q.ink,()=>{ c.moveTo(2,3); c.bezierCurveTo(-10,2,-17,-6,-13.6,-14.4); c.bezierCurveTo(-11.6,-19,-5,-20.4,-.6,-16.4); c.bezierCurveTo(-4.4,-15.6,-6.4,-13,-6,-9.4); c.bezierCurveTo(-5.6,-5.4,-2,-3.4,3,-3); });
    line(q.pale,1.8,()=>{ c.moveTo(-10.6,-6); c.bezierCurveTo(-12.6,-11,-9.6,-16.4,-4.4,-16.6); });
  }
  // o: go, how much it is running; step, where in its stride; wag; head, up or down; bow, chest to the ground; shake
  function dog(x,y,face,o,size=.9){
    at(x,y,0,[face*size,size],()=>{
      c.lineCap=c.lineJoin='round';
      const {go=0,step=0,wag=0,head=0,bow=0,shake=0}=o, up=go*1.8*abs(sin(step)), rock=go*.05*sin(step*2)+bow*.3+shake*.05, foot=k=>[10.5*go*cos(step+k),-max(0,-sin(step+k))*6*go];   // back along the ground, forward through the air
      const front=(color,k)=>{ const [fx,fy]=foot(k); limb(color,11,-15-up+bow*8,11+fx+bow*7,fy-1.2,7.8,7.4,-1,5.6,2.7); shape(color,()=>c.ellipse(12.2+fx+bow*7,fy-1.1,2.5,1.25,0,0,7)); };
      const back=(color,k)=>{ const [fx,fy]=foot(k); limb(color,-11.5,-15.6-up,-11.5+fx,fy-1.2,8.4,8.2,1,7.6,2.7); shape(color,()=>c.ellipse(-10.3+fx,fy-1.1,2.5,1.25,0,0,7)); };
      back(P.soft,PI*.9); front(P.soft,.25);                                                                              // far legs
      c.save(); c.translate(-11,-16-up); c.rotate(rock); c.scale(1,1-abs(shake)*.05); c.translate(11,16);
      at(-13,-21,wag*.2-.12*go+.1*bow,1,()=>brush(P));
      shape(P.ink,()=>{ c.moveTo(-17.4,-18.4); c.bezierCurveTo(-16,-23.6,-9,-24.6,-3,-23.6); c.bezierCurveTo(2,-23,6,-25,9,-28); c.lineTo(9.4,-30); c.bezierCurveTo(14,-34,21,-30,21.4,-24); c.lineTo(23,-21.6); c.lineTo(21,-20.4); c.lineTo(21,-17); c.lineTo(18.4,-16.4); c.lineTo(17,-12.6); c.lineTo(13.8,-12.8); c.bezierCurveTo(11,-10.6,5,-11.8,0,-13.8); c.lineTo(-3,-13); c.lineTo(-6,-14.4); c.bezierCurveTo(-11,-10,-18,-11,-17.4,-18.4); });
      shape(P.pale,()=>{ c.moveTo(20.4,-24); c.bezierCurveTo(18.4,-20,15.8,-16.4,12.6,-12.7); c.lineTo(17,-12.8); c.lineTo(18.2,-16.6); c.lineTo(20.8,-17.2); c.lineTo(20.8,-20.6); c.lineTo(22.8,-21.8); });   // a husky's bib
      line(P.rim,.9,()=>{ c.moveTo(-16.2,-20.8); c.bezierCurveTo(-13,-24.2,-8,-24.5,-3,-23.5); c.bezierCurveTo(2,-22.9,6,-24.9,9,-28); });
      at(13.4,-27,0,1,()=>muzzle(P,head-rock+shake*.35,go*.55));
      c.restore();
      back(P.ink,0); front(P.ink,PI*1.15);
    });
  }

  // ---- the man: between his feet at 0,0, looking right ----
  // o: feet and hands as [x,y], lean, knees, wind for the scarf and coat, guitar on his back 0 or 1; flat: one colour, for a shadow
  // an old man's head, from its middle: white hair combed back, thin in front, and a full beard; blow: the wind in it
  function face(q,blow=0){
    const f=n=>sin(since*3.4-n)*blow;
    shape(q.hair,()=>{ c.moveTo(1.6,-4.6); c.bezierCurveTo(-1.4,-7.4,-6.4,-5.8,-6.4,-.6); c.quadraticCurveTo(-7,2,-8.4-blow*2.6,3.4+f(1)*.8-blow); c.quadraticCurveTo(-6.4-blow,4,-5.6,3.6); c.quadraticCurveTo(-6.4-blow*1.8,5.4+f(2)-blow,-7.6-blow*2,6.2+f(2.4)-blow*1.6); c.quadraticCurveTo(-3,6.4,-1,3); });
    shape(q.skin,()=>{ c.moveTo(1.4,-4.9); c.quadraticCurveTo(3.8,-4.6,4.3,-1.9); c.lineTo(6.3,.7); c.quadraticCurveTo(6.2,1.8,4.6,1.7); c.lineTo(3.6,3.6); c.lineTo(-1.8,3.2); c.quadraticCurveTo(-3.4,-2,-1,-3.2); });
    shape(q.hair,()=>{ c.moveTo(-1.9,.4); c.quadraticCurveTo(-.6,2.6,2,2.2); c.quadraticCurveTo(4,.9,5.6,2.4); c.bezierCurveTo(6.8,5,5.6,8.4,3-blow,11.2-blow); c.quadraticCurveTo(1.2-blow,9.8,.2,9.6); c.bezierCurveTo(-2.4,8.4,-3.2,4,-3,.6); });
    line(q.hair,1.1,()=>{ c.moveTo(2.3,-2.3); c.lineTo(4.5,-2.7); }); shape(q.ink,()=>c.arc(3.5,-.9,.55,0,7));
    line(q.pale,.45,()=>{ c.moveTo(1.2,4.2); c.quadraticCurveTo(2.2,6.6,2,9); c.moveTo(-1.2,4); c.quadraticCurveTo(-.4,6.4,.4,8); c.moveTo(-4.8,-3); c.quadraticCurveTo(-5.4,0,-6.4,2.4); });
  }
  function man(x,y,size,o){
    at(x,y,0,[size*.94*(o.face||1),size*.94],()=>{
      c.lineCap=c.lineJoin='round';
      const dip=o.dip||0, hip=[0,-34+dip], L=o.lean||0, neck=[hip[0]+22*sin(L),hip[1]-21*cos(L)], sh=[neck[0]-.4,neck[1]+3.5], w=o.wind;
      const leg=(color,f)=>{ limb(color,hip[0],hip[1]+2,f[0],f[1]-3,15.6,14.6,-1,7.6,4.6); at(f[0],f[1]-3,f[2]||0,1,()=>shape(color,()=>{ c.moveTo(-2.7,-4.5); c.lineTo(2.5,-4.5); c.quadraticCurveTo(2.9,.2,6.4,.6); c.quadraticCurveTo(7.6,2.9,6.3,3); c.lineTo(-3.1,3); c.quadraticCurveTo(-3.6,-.4,-2.7,-4.5); })); };
      const arm=(color,h)=>{ limb(color,sh[0],sh[1],h[0],h[1],11.5,11,1,5.4,3.6); shape(P.soft,()=>c.arc(h[0],h[1],2.3,0,7)); };
      const hang=k=>{ const a=.06+k*.4-L*.4, b=a+.3+max(0,k)*.35; return [sh[0]+11.5*sin(a)+11*sin(b),sh[1]+11.5*cos(a)+11*cos(b)]; }, hands=[0,1].map(i=>{ const h=hang(i?o.swing||0:-(o.swing||0)), to=o.hands&&o.hands[i], u=o.hold??1; return to?[mix(h[0],to[0],u),mix(h[1],to[1],u)]:h; });
      leg(P.soft,o.feet[1]); arm(P.soft,hands[1]);
      if(o.slung)at(neck[0]-8.5,neck[1]+15,-PI/2-.38+L*.6,1,()=>guitar());
      for(const k of [0,1]){ const a=neck[0]-3, b=neck[1]+2, l=17-k*4, f=n=>sin(since*(3.1+w*3)+k*1.3-n*2.2)*(1.2+2.2*w); line(k?P.soft:P.pale,3-k*.4,()=>{ c.moveTo(a,b); c.bezierCurveTo(a-l*.35,b+l*.5*(1-w)+f(.3),a-l*.65,b+l*.75*(1-w)+f(.7),a-l*(.35+.65*w),b+l*(1-w)*1.05+f(1)); }); }   // scarf ends
      leg(P.ink,o.feet[0]);
      const hem=hip[1]+9.5, blow=w*3+sin(since*2.7)*.6*(1+w), spread=(o.feet[0][0]-o.feet[1][0])*.09;
      const coat=()=>{ c.moveTo(neck[0]-2.6,neck[1]+.4); c.bezierCurveTo(neck[0]-7,neck[1]+3,hip[0]-6.4,hip[1]-8,hip[0]-6.6-blow*.4,hip[1]); c.lineTo(hip[0]-8.6-blow-abs(spread),hem); c.quadraticCurveTo(hip[0]-1,hem+2.4,hip[0]+7.4-blow*.3+abs(spread),hem+.4); c.lineTo(hip[0]+5.6,hip[1]-1); c.bezierCurveTo(hip[0]+6.8,hip[1]-9,neck[0]+6,neck[1]+5,neck[0]+3,neck[1]+.6); };
      shape(P.coat,coat); line(P.rim,.9,()=>{ c.moveTo(neck[0]-3.4,neck[1]+1); c.bezierCurveTo(neck[0]-7,neck[1]+3,hip[0]-6.4,hip[1]-8,hip[0]-6.6-blow*.4,hip[1]); c.lineTo(hip[0]-8.4-blow-abs(spread),hem-.6); });
      line(P.soft,.8,()=>{ c.moveTo(neck[0]+1.6,neck[1]+3); c.quadraticCurveTo(hip[0]+3,hip[1]-9,hip[0]+1.6,hem+1); c.moveTo(hip[0]-6,hip[1]-2.4); c.lineTo(hip[0]+5.6,hip[1]-2.4); });
      if(o.slung)line(P.soft,1.3,()=>{ c.moveTo(neck[0]-3.6,neck[1]+2.4); c.quadraticCurveTo(neck[0]+4,neck[1]+8,hip[0]+3,hip[1]-6); });
      shape(P.pale,()=>c.ellipse(neck[0]+.2,neck[1]+.7,4.4,2.3,-.1,0,7));                                                // scarf round the neck
      at(neck[0]+1.8+L*3,neck[1]-4.6,L*.45+(o.nod||0),1.08,()=>face(P,.25+w*.7));
      arm(P.coat,hands[0]);
    });
  }
  // Walking, by the ground covered: each foot lands on its heel, lies still on the snow while he passes over it,
  // rolls off its toe and swings through. go: 0 standing, 1 walking.
  const PACE=43, OFF=.62, AHEAD=PACE*OFF/2;                      // one step of each foot; the part of it a foot is on the ground; how far ahead it lands
  function tread(p){
    p-=floor(p); const x=AHEAD-PACE*min(p,OFF);
    const roll=(a,px)=>[x+px+(-px)*cos(a)+3*sin(a),(-px)*sin(a)-3*cos(a)+3,a];          // turned about a point of the sole, px ahead of the ankle
    const land=roll(-.36,-3), push=(()=>{ const a=.8; return [AHEAD-PACE*OFF+6-6*cos(a)+3*sin(a),-6*sin(a)-3*cos(a)+3,a]; })();
    if(p<.09)return roll(-.36*(1-p/.09),-3);
    if(p<.36)return [x,0,0];
    if(p<OFF)return roll(.8*ease((p-.36)/(OFF-.36))*1,6);
    const u=(p-OFF)/(1-OFF), v=u<.5?2*u*u*.9+.1*u:1-2*(1-u)*(1-u)*.9-.1*(1-u), from=push, to=[AHEAD-3+3*cos(.36)-3*sin(.36),-3*sin(.36)-3*cos(.36)+3,-.36];
    return [mix(from[0],to[0],v),mix(from[1],to[1],v)-3.4*sin(u*PI)*(1-.35*u),mix(from[2],to[2],ease(clamp(u*1.25)))];
  }
  function stride(d,go=1){
    const p=d/PACE, f=k=>tread(p+k).map((v,i)=>v*go+(i?0:(k?-1.6:1.6)*(1-go)));
    return {feet:[f(0),f(.5)],swing:cos(p*2*PI)*go,dip:go*(1.15+.95*cos(p*4*PI+.5))+(1-go)*.3,nod:.03*go*cos(p*4*PI+1.2)};   // lowest as a heel lands, highest over the standing leg
  }

  // ---- the room, as far as the window shows it ----
  const PLAY=[-3,-10,-.29], CARRY=[5,-13,-1.3];                 // the guitar across his knee, and as he brings it in
  const CHORDS=[23,19,23,16.5,21,14.5];                          // where along the neck his hand goes, a bar at a time
  function player(){
    const [wx,wy,ww,wh]=WIN, come=part(H+4.9,H+7.4), sit=part(H+7.2,H+8.9), on=ease(clamp((T-H-9.1)/1.6)), t=T-H-9.1;
    const beat=t*2*PI*.62, bar=max(0,t*.62/4), n=floor(bar), hold=u=>CHORDS[u%CHORDS.length], reach=mix(hold(n),hold(n+1),ease(clamp((bar-n-.86)/.14)));
    const soft=.55+.45*sin(t*.21+1), pick=on*(sin(beat)*(2.1+soft)+sin(beat*2+.7)*1.1*soft);
    const step=abs(sin(come*PI*3.5))*(1-sit), breath=sin(since*1.05)*.35, sway=on*(sin(t*.62*PI/2)*.028+sin(t*.29)*.018);
    at(mix(wx+ww+30,wx+ww*.4,come),wy+wh+1+sit*1.5-step*1.6,sway,1.16,()=>{
      c.lineCap=c.lineJoin='round'; const q=ROOM, G=CARRY.map((v,i)=>mix(v,PLAY[i],sit)); G[1]+=breath*.5;
      const spot=(u,v)=>[G[0]+1.1*(u*cos(G[2])-v*sin(G[2])),G[1]+1.1*(u*sin(G[2])+v*cos(G[2]))], fret=spot(reach,.8), strum=spot(mix(-3,1.5,sit),mix(3,pick,sit));
      const top=-28.5-breath;                                                                                              // where his neck meets his shoulders
      shape(q.coat,()=>{ c.moveTo(-9,top); c.bezierCurveTo(-15,top+1.4,-18.6,top+4,-19,-14); c.bezierCurveTo(-19.6,-8,-19,0,-18,6); c.lineTo(9,6); c.bezierCurveTo(10,-4,9,-13,6.4,-20); c.bezierCurveTo(5,top+4,1,top+1,-3,top); });
      line(q.rim,.9,()=>{ c.moveTo(-9.4,top+.2); c.bezierCurveTo(-15,top+1.4,-18.6,top+4,-19,-14); });
      limb(q.coat,1,-23.4-breath*.6,...fret,12.4,12.6,1,7.4,4.6);                                                          // the far arm, its elbow hanging
      at(G[0],G[1],G[2],1.1,()=>guitar(q));
      at(fret[0],fret[1],G[2],1,()=>{ shape(q.skin,()=>{ c.moveTo(-2.3,2.4); c.quadraticCurveTo(-2.8,-1.6,-1.6,-2.2); c.lineTo(2.2,-2.2); c.quadraticCurveTo(3,.4,2,2.6); }); line(q.ink,.45,()=>{ for(const k of [-.7,.4,1.4]){ c.moveTo(k,-2); c.lineTo(k,.4); } }); });
      const S=[-14,-22.4-breath*.6];                                                                                       // the near arm, over the guitar
      limb(q.soft,...S,...strum,14,16.4,1,8,4.4); line(q.rim,.7,()=>{ const [ex,ey]=joint(...S,...strum,14,16.4,1); c.moveTo(S[0]-3.8,S[1]); c.lineTo(ex-3,ey); });
      shape(q.skin,()=>c.ellipse(strum[0]+.8,strum[1],2.7,1.9,.5+pick*.05,0,7)); line(q.skin,1.1,()=>{ c.moveTo(strum[0]+2,strum[1]); c.lineTo(strum[0]+4,strum[1]+1.4); });
      const look=ease(clamp(sin(t*.17)*6-4.6))*on;                                                                         // now and then he looks up
      shape(q.skin,()=>{ c.moveTo(-8,top+1); c.lineTo(-6.4,top-5); c.lineTo(-1,top-5); c.lineTo(-1,top+1); });
      at(-3.4+sit*.6,top-6.6+on*sin(beat*.5)*.35,mix(.06,.3,sit)-look*.34+on*sin(beat*.5)*.035,1.32,()=>face(q));
    });
  }
  // the dog indoors: up at the sill, round to his other side, away and back. [seconds, across the window 0 to 1, how far up]
  const ROAM=[[0,1.35,.55],[1.8,.86,.6],[2.5,.84,.92],[7.4,.84,.92],[8.2,.82,.55],[11.4,.1,.55],[12.1,.09,.86],[16.2,.09,.86],[17,.12,.52],[20.4,.8,.55],[21.6,1.4,.55],[27,1.4,.55]];
  function along(keys,t){ let i=0; while(i<keys.length-2&&t>=keys[i+1][0])i++; const [a,b]=[keys[i],keys[i+1]], u=clamp((t-a[0])/(b[0]-a[0])); return {a,b,u,x:mix(a[1],b[1],ease(u)),y:mix(a[2],b[2],ease(u))}; }
  function company(){
    if(T<H+6)return; const [wx,wy,ww,wh]=WIN, t=(T-H-6)%27, m=along(ROAM,t), d=m.b[1]-m.a[1], moving=abs(d)>.06?sin(m.u*PI)**.5:0, right=moving>.05?d>0:m.x<.5;
    at(wx+ww*m.x,wy+wh+17-m.y*19-abs(sin(since*7))*moving*1.6,0,[right?1:-1,1],()=>{
      const q=ROOM, up=clamp(m.y*2-1); if(moving>.02||m.y<.6)at(-20,2,sin(since*9)*.22,1,()=>brush(q));
      shape(q.ink,()=>{ c.moveTo(-24,14); c.quadraticCurveTo(-22,2,-6,1); c.lineTo(8,7); c.lineTo(9,22); c.lineTo(-24,22); });
      at(0,0,0,1.12,()=>muzzle(q,(sin(since*.8)*.12+(sin(since*.47)>.5?-.26:0))*up-.1*up+moving*.1,clamp(sin(since*2.3)*5-4)));
      if(up>.5)for(const k of [3,9])shape(q.ink,()=>c.ellipse(k,14.5,3,1.9,0,0,7));                                        // paws on the sill
    });
  }
  function room(){
    if(T<H+4.9)return; const [wx,wy,ww,wh]=WIN;
    c.save(); c.beginPath(); for(const [i,j] of [[0,0],[.5165,0],[0,.52],[.5165,.52]])c.rect(wx+ww*i,wy+wh*j,ww*.4835,wh*.48); c.clip();
    player(); company(); c.restore();
  }

  // ---- the open door ----
  function door(open){
    if(open<.005)return; const [x,y,w,h]=DOOR, turn=open*1.32, leaf=w*cos(turn), nip=5*sin(turn);
    const g=c.createLinearGradient(0,y,0,y+h); g.addColorStop(0,'#f3c67d'); g.addColorStop(1,'#ffe0a3'); const seen=clamp(open*9); c.globalAlpha=seen; c.fillStyle=g; c.fillRect(x,y,w,h); c.globalAlpha=1;   // closing, it melts back into the painted door
    halo(x+w/2-6,y+h*.55,120,95,.3*open);
    inside(); c.globalAlpha=seen;
    shape(P===NIGHT?'#3a3a30':'#7d8a80',()=>{ c.moveTo(x+w,y); c.lineTo(x+w-leaf,y+nip); c.lineTo(x+w-leaf,y+h-nip*.6); c.lineTo(x+w,y+h); });
    line(P===NIGHT?'rgba(255,214,150,.5)':'rgba(255,240,205,.8)',.9,()=>{ c.moveTo(x+w-leaf,y+nip); c.lineTo(x+w-leaf,y+h-nip*.6); }); c.globalAlpha=1;
  }
  function spill(open){                                                                                                    // its light, down the snow
    if(open<.005)return; const [x,y,w,h]=DOOR, b=y+h+1, g=c.createLinearGradient(0,b,0,b+92); g.addColorStop(0,`rgba(250,207,136,${.55*open})`); g.addColorStop(.4,`rgba(248,203,130,${.22*open})`); g.addColorStop(1,'rgba(246,201,128,0)');
    c.save(); c.globalAlpha=.11; for(let k=0;k<11;k++)shape(g,()=>{ c.moveTo(x+w*(1-open)*.8+3-k*.55,b); c.lineTo(x+w-3+k*.55,b); c.lineTo(x+w+18*open+k*3.4,b+92); c.lineTo(x-26*open-k*3.4,b+92); }); c.restore();   // many thin sheets, so it has no edge
  }
  // both of them, once they have crossed the sill: dark against the room, and gone behind the wall
  function inside(){
    const [x,y,w,h]=DOOR; c.save(); c.beginPath(); c.rect(x,y,w,h); c.clip();
    const d=part(H+1.1,H+2.6), m=part(H+2.6,H+4.4);
    if(T>H+1.1&&T<H+2.7)dog(mix(x+w+7,x-26,d),y+h-1-d*3,-1,{go:.9,step:d*13,wag:sin(since*14)},.86);
    if(T>H+2.6&&T<H+4.5){ const s=stride(m*58); man(mix(x+w*.5,x-30,m),y+h-1-3*m,.95-.04*m,{...s,face:-1,lean:.08,wind:0,slung:1}); }
    c.restore();
  }

  // ---- the whole story at T ----
  function tracks(){
    const age=clamp(1-(T-END)/90), to=sledX()-26; if(age<=0)return; c.globalAlpha=age; c.lineCap='round';
    const run=dy=>{ c.moveTo(-20,ground(0)+dy); for(let x=0;x<to;x+=24)c.lineTo(x,ground(x)+dy); c.lineTo(to,ground(to)+dy); };
    line(P.track,1.7,()=>{ run(.6); run(6); }); line(P.edge,.8,()=>{ run(2); run(7.4); });
    // his boots, each where it landed, and the dog's paws
    const gone=walked(), size=.94;
    for(let k=1;k*PACE/2*size<gone;k++){ const d=k*PACE/2*size, [x,y]=walk(d), fx=x+(AHEAD+2)*size, fy=walk(d+AHEAD)[1]+(k%2?-1.2:1.4); shape(P.track,()=>{ c.ellipse(fx,fy,3.2,1.25,0,0,7); c.ellipse(fx-4.6,fy,1.7,1.05,0,0,7); }); }
    for(const [t,x,y] of PAWS){ if(t>T)break; shape(P.track,()=>{ c.ellipse(x,y,1.5,.95,0,0,7); c.ellipse(x+2.1,y-.7,.75,.5,0,0,7); c.ellipse(x+2.3,y+.3,.75,.5,0,0,7); }); }
    c.globalAlpha=1;
  }
  function sledX(t=T){ const v=min(t,RIDE), a=RIDE-SLOW, d=V*(min(v,a)+(v>a?(v-a)-(v-a)**2/(2*SLOW):0)); return STOP-V*(a+SLOW/2)+d; }
  const FROM=STOP+30, TO=DOOR[0]+DOOR[2]/2-15, WAY=TO-FROM;                                                               // his walk, from the sled to the door
  const walk=d=>{ const u=clamp(d/WAY); return [FROM+d,mix(ground(FROM)+7,DOOR[1]+DOOR[3]+5,ease(clamp((u-.25)/.75)))]; };
  const walked=()=>{ const u=clamp((T-SET)/(H-SET)); return WAY*(u<.1?u*u*5/.9:u>.9?1-(1-u)*(1-u)*5/.9:(u-.05)/.9); };
  function draw(dt,now){
    since+=dt; if(T<END)T=min(END,T+dt); else T+=dt;
    P=WoodshedLighting.now()==='day'?DAY:NIGHT;
    const k=canvas.width/2400; c.setTransform(1,0,0,1,0,0); c.clearRect(0,0,canvas.width,canvas.height); c.setTransform(k,0,0,k,0,-TOP*k);
    const sx=sledX(), sy=ground(sx+30), tilt=(ground(sx+60)-ground(sx))/60, fast=clamp((RIDE-T)/SLOW), going=T<RIDE;
    const open=part(H+.4,H+1.3)*(1-part(H+4.3,H+5.1)), swing=(going?.2*sin(since*4.6)*(.4+.6*fast)-.12*fast:.22*sin((T-RIDE)*4)*Math.exp(-(T-RIDE)*.7))+.02*sin(since*1.3);
    tracks(); door(open); spill(open); room();
    // the lantern's light, on the snow and in the air
    const lx=sx+72, ly=sy-26, f=1+.07*sin(since*7.3)+.05*sin(since*11.9+1); halo(lx,ly,58,46,P.glow*.62*f); halo(lx+6,sy+1,92,13,P.glow*.6*f);
    const taken=part(12.9,13);
    // the dog: pulling, then sitting while the guitar comes off, then first at the door
    const dx0=sx+122;
    if(T<11)dog(dx0,ground(dx0)+1,1,{go:going?.5+.7*fast*clamp((T+.8)*2):0,step:dx0/9.6,wag:sin(since*(going?3:10))*(going?.4:1),head:going?.12:-.25-.1*sin(since*2)});
    else if(T<H+1.1)loose();
    if(T<11){ const x=dx0, by=ground(x)-16; line(P.ink,1,()=>{ c.moveTo(sx+71,sy-13); c.quadraticCurveTo((sx+71+x-14)/2,by+5+(1-fast)*6,x-12,by); c.lineTo(x+8,by-2); }); line(P.soft,1.7,()=>{ c.moveTo(x+5.5,by-6); c.quadraticCurveTo(x+11,by-2,x+9,by+4); }); }   // harness and line
    sled(sx,sy,tilt,swing,taken<=0);
    // him
    if(T<10.8){                                                                                                             // riding the runners, pushing now and then
      const kick=clamp(sin(T*1.15)*3-2)*fast, bob=sin(since*8)*.4*fast;
      at(sx-RIDER,sy-1.5,tilt,1,()=>man(0,0,1,{feet:[[-6-15*kick,-2*kick*(1-kick)*3,.7*kick],[2,0,0]],hands:[[13,-38],[14,-36.6]],lean:.2+.12*fast+.08*kick,dip:3+1.2*fast+bob+1.4*kick,wind:.2+.7*fast,nod:-.12}));
    }else if(T<SET){                                                                                                        // off the sled, down to the straps, and up with the guitar
      const go=part(10.8,12.1), s=stride(go*42,min(1,sin(go*PI)*1.6)), bend=part(12.1,12.8)*(1-part(12.9,13.8)), x=mix(sx-RIDER,FROM,go), y=mix(sy-1.5,ground(FROM)+7,go), lift=part(12.9,14.25);
      const g=[mix(sx+LOAD[0],x-8.6,lift),mix(sy+LOAD[1],y-37,lift)-20*sin(lift*PI),mix(LOAD[2],PI*1.5-.34,lift)], down=part(12,12.7)*(1-part(14,14.4)), k=1/.94;
      const h=[(g[0]-x)*k+4*(1-lift),(g[1]-y)*k+2];
      man(x,y,1,{...s,hands:[h,[h[0]+3,h[1]+2]],hold:down,lean:.09+.5*bend,dip:s.dip+3.5*bend,wind:.15,slung:lift>=1?1:0});
      if(taken>0&&lift<1)at(...g,1,()=>guitar());
    }else if(T<H+2.7){                                                                                                      // across the snow, past the window, to the door
      const d=walked(), [x,y]=walk(d), go=clamp((T-SET)*2)*clamp((H-T)*2.2), reach=part(H,H+.5)*(1-part(H+1.2,H+1.8)), step=part(H+1.8,H+2.7);
      const s=step>0?stride(step*20/.94,min(1,sin(step*PI)*1.5)):stride(d/.94,go);
      man(mix(x,DOOR[0]+DOOR[2]/2,step),mix(y,DOOR[1]+DOOR[3]-1,step),mix(1,.95,step),{...s,hands:[[19,-39],null],hold:reach,lean:.09+.02*go,nod:.05+s.nod,wind:.2,slung:1});
    }
    // snow thrown up behind the runners and the dog
    if(going)for(let i=0;i<16;i++){ const u=(since*1.7+i*.377)%1, r=(i*.618)%1, o=i%3===0?dx0-12:sx-27; c.globalAlpha=(1-u)*.6*fast; shape(P.spray,()=>c.arc(o-u*(20+r*26),ground(o)-sin(u*PI)*(3+9*r),.7+r*1.2,0,7)); }
    c.globalAlpha=1;
  }

  // off the line at last: a shake, a run out and back, a sniff at him, a bow, back to meet him, and ahead of him to the door
  const LOOSE=[[11,STOP+122,1],[11.9,STOP+122,1],[12.9,1610,-4],[13.9,1486,4],[14.8,1482,4],[15.9,1660,8],[16.8,1668,8],[17.5,1612,12],[17.8,1612,12],[19.3,1752,-6],[H+.6,1752,-6],[H+1.1,1738,-9]].map((k,i,a)=>[...k,a.slice(1,i+1).reduce((d,b,j)=>d+abs(b[1]-a[j][1]),0)]);
  const roam=t=>{ const m=along(LOOSE,t); m.y=mix(ground(m.x),DOOR[1]+DOOR[3]+8,ease(clamp((t-16.6)/3.6)))+m.y; return m; };
  // its paws, a pair to every step: along the line on the way in, then wherever it ran
  const PAWS=(()=>{ const out=[], put=(t,x,y)=>out.push([t,x,y+(out.length%2?2.2:-.4)]);
    for(let t=0,last=-40;t<RIDE;t+=.02){ const x=sledX(t)+122; if(x-last>12){ last=x; put(t,x-8,ground(x)+1.4); } }
    for(let t=11.9,last=0;t<H+1.1;t+=.02){ const m=roam(t), d=m.a[3]+(m.b[3]-m.a[3])*ease(m.u); if(d-last>12){ last=d; put(t,m.x,m.y); } }
    return out; })();
  function loose(){
    const m=roam(T), d=m.b[1]-m.a[1], u=ease(m.u), go=d?min(1.1,abs(d)/(m.b[0]-m.a[0])/95)*sin(clamp(m.u,.04,.96)*PI)**.6:0, x=m.x;
    const face=d?Math.sign(d):T<11.9?1:T<14.9?-1:T<16.9?1:-1;
    const still=(a,b)=>part(a,a+.25)*(1-part(b-.25,b));
    dog(x,m.y,face,{go,step:mix(m.a[3],m.b[3],u)/9.6,wag:sin(since*(go?9:13)),shake:still(11.05,11.85)*sin(since*42),bow:still(16,16.8),
      head:go?.05:still(13.95,14.75)*(-.35+.1*sin(since*5))-still(19.4,H+1)*(.3+.12*sin(since*3))-still(16,16.8)*.5});
  }

  const once='wsArrived';
  let told=false; try{ told=!!sessionStorage.getItem(once); }catch(e){}
  function play(){ T=calm.matches?END:-.8; since=0; sledBtn.hidden=true; try{ sessionStorage.setItem(once,'1'); }catch(e){} }
  sledBtn.addEventListener('click',()=>{ if(!calm.matches)play(); });
  if(!told&&!calm.matches)play();
  new ResizeObserver(()=>{ canvas.width=canvas.clientWidth*min(devicePixelRatio,2); canvas.height=canvas.width*TALL/2400; draw(0); }).observe(canvas);
  return { draw(dt){ draw(dt); sledBtn.hidden=T<END||calm.matches; return T<END; }, seek(s){ T=s; } };
})();
