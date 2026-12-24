// Drums for playing along: target-tone-trainer.html and circle-of-fifths.html
// WebAudio kit on the shared ac() context. Lookahead scheduler (setInterval + audio-clock; no per-hit setTimeout).
// Drums.start(bpm,pattern,bars,t0?) · Drums.stop() · Drums.setVol(v) · Drums.events(bpm,pattern,bars)
const Drums=(function(){
  const LOOK=0.12, TICK=25;                       // schedule 120ms ahead every 25ms
  let master=null, timer=null, vol=0.25, running=false;
  let bpm=100, pattern='straight', bars=1, barDur=0, t0=0, next=0;   // next = index into the virtual infinite event stream
  function barEvents(pat){                          // one bar as beat-fractions (0..4) → drum; times never accumulated
    const e=[];
    if(pat==='swing'){                              // jazz: ride/hat swung 2:1, kick light 1&3, snare(brush) quiet 2&4
      for(let b=0;b<4;b++){ e.push({beat:b,drum:'hat',vel:0.5}); e.push({beat:b+2/3,drum:'hat',vel:0.32}); } // "and" at 2/3 beat → 2:1
      e.push({beat:0,drum:'kick',vel:0.7}); e.push({beat:2,drum:'kick',vel:0.6});
      e.push({beat:1,drum:'snare',vel:0.28}); e.push({beat:3,drum:'snare',vel:0.28});
      return e;
    }
    for(let b=0;b<4;b++){ e.push({beat:b,drum:'hat',vel:0.5}); e.push({beat:b+0.5,drum:'hat',vel:0.4}); } // even 8ths
    e.push({beat:0,drum:'kick',vel:0.9}); e.push({beat:2,drum:'kick',vel:0.9});
    e.push({beat:1,drum:'snare',vel:0.8}); e.push({beat:3,drum:'snare',vel:0.8});
    return e;
  }
  function events(bpmv,pat,barsv){                  // pure: absolute times; bar N start = N*barDur (no drift)
    const bd=60/bpmv, out=[], be=barEvents(pat).slice().sort((a,b)=>a.beat-b.beat);
    for(let bar=0;bar<barsv;bar++){ const barStart=bar*4*bd; for(const ev of be) out.push({t:barStart+ev.beat*bd,drum:ev.drum,vel:ev.vel}); }
    return out.sort((a,b)=>a.t-b.t);
  }
  function kick(a,t,vel){ const o=a.createOscillator(),g=a.createGain(); o.type='sine'; o.frequency.setValueAtTime(150,t); o.frequency.exponentialRampToValueAtTime(50,t+0.12); g.gain.setValueAtTime(vel,t); g.gain.exponentialRampToValueAtTime(0.001,t+0.16); o.connect(g).connect(master); o.start(t); o.stop(t+0.18); }
  function noiseBuf(a,dur){ const n=Math.max(1,(a.sampleRate*dur)|0),b=a.createBuffer(1,n,a.sampleRate),d=b.getChannelData(0); for(let i=0;i<n;i++)d[i]=Math.random()*2-1; return b; }
  function snare(a,t,vel){ const s=a.createBufferSource(); s.buffer=noiseBuf(a,0.2); const bp=a.createBiquadFilter(); bp.type='bandpass'; bp.frequency.value=1800; bp.Q.value=0.7; const g=a.createGain(); g.gain.setValueAtTime(vel,t); g.gain.exponentialRampToValueAtTime(0.001,t+0.14); s.connect(bp).connect(g).connect(master); s.start(t); s.stop(t+0.2);
    const o=a.createOscillator(),og=a.createGain(); o.type='triangle'; o.frequency.value=180; og.gain.setValueAtTime(vel*0.3,t); og.gain.exponentialRampToValueAtTime(0.001,t+0.06); o.connect(og).connect(master); o.start(t); o.stop(t+0.08); }
  function hat(a,t,vel){ const s=a.createBufferSource(); s.buffer=noiseBuf(a,0.05); const hp=a.createBiquadFilter(); hp.type='highpass'; hp.frequency.value=7000; const g=a.createGain(); g.gain.setValueAtTime(vel*0.5,t); g.gain.exponentialRampToValueAtTime(0.001,t+0.04); s.connect(hp).connect(g).connect(master); s.start(t); s.stop(t+0.06); }
  const HIT={kick,snare,hat};
  function scheduler(a){                             // emit each event exactly once via monotonic `next` (no window-boundary doubles)
    const now=a.currentTime, horizon=now+LOOK, loopDur=bars*4*barDur, be=events(bpm,pattern,bars);
    while(true){ const cycle=Math.floor(next/be.length), i=next%be.length, t=t0+cycle*loopDur+be[i].t;
      if(t>=horizon) break;
      if(t>=now-0.05) (HIT[be[i].drum]||hat)(a,Math.max(t,now),be[i].vel*vol);
      next++;
    }
  }
  function start(bpmv,pat,barsv,startAt){ stop(); const a=ac(); if(a.resume)a.resume();
    bpm=bpmv; pattern=pat; bars=barsv||1; barDur=60/bpm; running=true;
    master=a.createGain(); master.gain.value=1; master.connect(a.destination);
    t0=(startAt!=null?startAt:a.currentTime+0.06); next=0;
    scheduler(a); timer=setInterval(()=>{ if(running)scheduler(a); },TICK);
  }
  function stop(){ running=false; if(timer){clearInterval(timer);timer=null;} if(master){try{master.disconnect()}catch(e){}master=null;} }
  function setVol(v){ vol=Math.max(0,Math.min(1,v)); }
  return {start,stop,setVol,events,isRunning:()=>running};
})();
