/* Today's practice: the plan, the running session, its record, and the bar that follows
   you from tool to tool. Classic script, on every page (header.js adds it where the page
   has not loaded it itself). Load after stats.js.

   Where things live
     student/current-plan.json          the plan (the Instructor writes it)
     localStorage plan-<date>-<id>      a plan step ticked off that day
     localStorage wscPracticeSession    the session that is running
     /api/sessions                      one record for every session that ended

   window.WoodshedPractice is the only way in. Every change is announced on document:
     wsc:practice          the running session changed (started, moved, paused, ended)
     wsc:sessionrecorded   a record was saved
     wsc:filechanged       the Instructor wrote a student file; detail.path says which */

/* ---- pure parts (tested in test/practice.test.js) ---- */
const PracticeCore=(function(){
  const AWAY=5*60000;          // no page open, or no sign of life after time is up, for this long: they left
  const MIN_RECORD=2*60000;    // shorter than this was a false start
  const MIN_STEP=60000;        // moving on sooner than this passes the step over, it does not do it
  const p2=n=>String(n).padStart(2,'0');
  const dateOf=ts=>{ const d=new Date(ts); return d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate()); };
  const file=tool=>String(tool||'').split(/[?#]/)[0];
  const text=(v,max)=>String(v==null?'':v).slice(0,max);

  const stepOf=it=>({id:text(it.id,60),tool:text(it.tool||'chat',60),title:text(it.name||it.title||'Practice',160),
    minutes:Math.max(1,Math.min(60,Math.round(+it.minutes||5))),note:text(it.how||it.note,600),success:text(it.success,300)});

  // the first steps that fit into this many minutes, and always at least one
  function fit(items,minutes){
    if(!minutes)return items.slice();
    const out=[]; let sum=0;
    for(const it of items){ const m=+it.minutes||5; if(out.length&&sum+m>minutes)break; out.push(it); sum+=m; }
    return out;
  }
  // The Instructor names its steps in its own words: tie each one to the plan step it stands for.
  function tie(steps,items){
    const free=(items||[]).slice(), take=test=>{ const i=free.findIndex(test); return i<0?null:free.splice(i,1)[0]; };
    const same=(a,b)=>String(a).trim().toLowerCase()===String(b).trim().toLowerCase();
    const hits=steps.map(s=>s.id?take(it=>String(it.id)===s.id):null);
    steps.forEach((s,i)=>{ hits[i]=hits[i]||take(it=>same(it.name,s.title)); });
    steps.forEach((s,i)=>{ hits[i]=hits[i]||(s.tool==='chat'?null:take(it=>file(it.tool)===file(s.tool))); });
    return steps.map((s,i)=>hits[i]?{...s,id:String(hits[i].id),success:s.success||text(hits[i].success,300)}:{...s,id:''});
  }

  /* the clock: a paused session reads as of the moment it was paused */
  const asOf=(st,now)=>st.paused?st.pausedAt:now;
  const stepMs=(st,now)=>Math.max(0,asOf(st,now)-st.stepStartedAt);
  const activeMs=(st,now)=>Math.max(0,asOf(st,now)-st.startedAt-(st.pausedMs||0));
  const pause=(st,at)=>st.paused?st:{...st,paused:true,pausedAt:at};
  function resume(st,now){
    if(!st.paused)return st;
    const span=Math.max(0,now-st.pausedAt), out={...st,paused:false,stepStartedAt:st.stepStartedAt+span,pausedMs:(st.pausedMs||0)+span,seenAt:now};
    delete out.pausedAt; return out;
  }
  // Nobody was here: stop the clock where they left. lastUse is the last press, key or note.
  function notice(st,now,lastUse){
    if(st.paused)return st;
    const seen=st.seenAt||st.stepStartedAt;
    if(now-seen>AWAY)return {...pause(st,seen),away:true};
    const due=st.stepStartedAt+st.steps[st.cur].minutes*60000, still=Math.max(due,lastUse||0);
    if(now-still>AWAY)return {...pause(st,still),away:true};
    return st;
  }

  // moving on from the current step: done if it was given a fair try, and not if it was skipped
  function leave(st,now,skipped){
    const tried=stepMs(st,now)>=Math.min(MIN_STEP,st.steps[st.cur].minutes*30000);
    return st.steps.map((s,i)=>i===st.cur&&tried&&!skipped?{...s,done:true}:s);
  }

  function record(st,now,toolStats){
    const d=new Date(st.startedAt), date=dateOf(st.startedAt);
    const rec={id:'s-'+date.replace(/-/g,'')+'-'+p2(d.getHours())+p2(d.getMinutes()),date:date,startedAt:st.startedAt,endedAt:asOf(st,now),
      minutes:Math.max(1,Math.min(600,Math.round(activeMs(st,now)/60000))),source:'guided',phase:text(st.phase,200),
      steps:st.steps.map(s=>{ const o={tool:s.tool,title:s.title,minutes:s.minutes,completed:!!s.done}; if(s.id)o.planItemId=s.id; return o; }),
      toolStats:toolStats||{}};
    if(st.coachSessionId)rec.coachSessionId=st.coachSessionId;
    return rec;
  }
  return {AWAY,MIN_RECORD,dateOf,file,stepOf,fit,tie,stepMs,activeMs,pause,resume,notice,leave,record};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=PracticeCore;

if(typeof window!=='undefined')window.WoodshedPractice=(function(){
  const C=PracticeCore, KEY='wscPracticeSession', QUEUE='wscSessionQueue';
  const page=location.pathname.split('/').pop()||'index.html';
  const read=(k,none)=>{ try{ return JSON.parse(localStorage.getItem(k))||none; }catch(e){ return none; } };
  const write=(k,v)=>{ try{ v==null?localStorage.removeItem(k):localStorage.setItem(k,JSON.stringify(v)); }catch(e){} };
  const tell=(name,detail)=>document.dispatchEvent(new CustomEvent(name,{detail:detail}));
  const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

  /* ---- the plan and its ticks ---- */
  function plan(){
    return fetch('../student/current-plan.json',{cache:'no-cache'}).then(r=>r.ok?r.json():null)
      .then(p=>p&&Array.isArray(p.items)&&p.items.length&&p.status!=='pending-intake'?p:null);
  }
  const tickKey=id=>'plan-'+C.dateOf(Date.now())+'-'+id;
  // ticked here today, or finished in a session recorded today (perhaps on another device)
  function isDone(id,records){
    const v=localStorage.getItem(tickKey(id)); if(v)return v==='1';
    const today=C.dateOf(Date.now());
    return (records||[]).some(r=>r.date===today&&(r.steps||[]).some(s=>s.completed&&s.planItemId===String(id)));
  }
  function setDone(id,on){ if(!id)return; try{ localStorage.setItem(tickKey(id),on?'1':'0'); }catch(e){} }

  /* ---- the running session ---- */
  const load=()=>{ const st=read(KEY,null); return st&&st.running&&Array.isArray(st.steps)&&st.steps[st.cur]?st:null; };
  function save(st){ write(KEY,st); tell('wsc:practice'); }
  function start(items,opts){
    opts=opts||{};
    let steps=items.slice(0,20).map(C.stepOf); if(!steps.length)return;
    if(opts.plan)steps=C.tie(steps,opts.plan.items);
    const now=Date.now(), old=load();
    if(old&&C.activeMs(old,now)>=C.MIN_RECORD)post(C.record(old,now,toolStats(old)));   // the one it takes over from still counts
    save({steps:steps,cur:0,startedAt:now,stepStartedAt:now,seenAt:now,running:true,phase:opts.plan&&opts.plan.phase||'',
      coachSessionId:opts.coachSessionId||'',baseline:Stats.sessionBaseline()});
  }
  const change=fn=>{ const st=load(); if(st)save(fn(st)); };
  const togglePause=()=>change(st=>{ const now=Date.now(), out=st.paused?C.resume(st,now):C.pause(st,now); delete out.away; return out; });
  const restart=()=>change(st=>({...C.resume(st,Date.now()),stepStartedAt:Date.now()}));
  function go(i){ change(st=>({...C.resume(st,Date.now()),cur:Math.max(0,Math.min(st.steps.length-1,i)),stepStartedAt:Date.now()})); }
  function open(tool){ const f=C.file(tool), to=!f||f==='chat'?'session.html':tool; if(C.file(to)!==page)location.href=to; }
  // tick the step if it was done, then on to the next tool, or to the end
  function next(skipped){
    const st=load(); if(!st)return;
    const now=Date.now(), steps=C.leave(st,now,skipped);
    if(steps[st.cur].done)setDone(st.steps[st.cur].id,true);
    if(st.cur===steps.length-1){ write(KEY,{...st,steps:steps}); return end(); }
    save({...C.resume(st,now),steps:steps,cur:st.cur+1,stepStartedAt:now});
    open(steps[st.cur+1].tool);
  }
  function end(){
    const st=load(); if(!st)return Promise.resolve(null);
    const now=Date.now(); write(KEY,null);
    if(C.activeMs(st,now)<C.MIN_RECORD){ tell('wsc:practice'); say('Under two minutes, so it was not recorded.'); return Promise.resolve(null); }
    Stats.flush();
    const rec=C.record(st,now,toolStats(st));
    return post(rec).then(()=>{ tell('wsc:practice'); if(page!=='session.html')location.href='session.html'; return rec; });
  }
  // what the tools counted since the session began
  function toolStats(st){
    const day=(Stats.recentDays(1)[0]||{}).data||{}, base=st.baseline||{}, names=st.steps.map(s=>C.file(s.tool).replace(/\.html$/,'')), out={};
    for(const tool in day){
      if(!names.some(n=>n.indexOf(tool)===0||tool.indexOf(n)===0))continue;
      const r=day[tool]||{}, b=base[tool]||{}, d={};
      const count=(r.answered||0)-(b.answered||0), events=(r.events||0)-(b.events||0);
      const clean=(r.tempos||[]).filter(t=>t.ts>=st.startedAt).map(t=>t.bpm);
      if(count>0){ d.count=count; d.correct=Math.max(0,(r.correct||0)-(b.correct||0)); }
      if(clean.length)d.cleanBpm=Math.max(...clean);
      if(events>0)d.events=events;
      if(Object.keys(d).length)out[tool]=d;
    }
    return out;
  }

  /* ---- records: written once, amended by id; kept here while the server is away ---- */
  let chain=Promise.resolve();
  const send=body=>fetch('/api/sessions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}).then(r=>{ if(!r.ok)throw new Error('HTTP '+r.status); });
  function post(rec){
    chain=chain.then(()=>send(rec)).catch(()=>{ write(QUEUE,read(QUEUE,[]).filter(r=>r.id!==rec.id).concat(rec).slice(-30)); })
      .then(()=>tell('wsc:sessionrecorded',rec));
    return chain;
  }
  function records(){
    return fetch('/api/sessions').then(r=>r.ok?r.json():{}).catch(()=>({})).then(d=>{
      const waiting=read(QUEUE,[]), ids=new Set(waiting.map(r=>r.id));
      return (d.sessions||[]).filter(r=>!ids.has(r.id)).concat(waiting).sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:(a.startedAt||0)-(b.startedAt||0));
    });
  }
  function flushQueue(){ const q=read(QUEUE,[]); if(q.length)send({sessions:q}).then(()=>{ write(QUEUE,null); tell('wsc:sessionrecorded'); }).catch(()=>{}); }

  /* ---- a word about what just happened, one at a time, with a way back if there is one ---- */
  let notice=null;
  function say(words,undo){
    if(notice)notice.remove();
    const t=notice=document.createElement('div'); t.className='notice'; t.setAttribute('role','status'); t.textContent=words;
    if(undo){ const b=document.createElement('button'); b.type='button'; b.textContent='Undo'; b.onclick=()=>{ t.remove(); undo(); }; t.append(b); }
    document.body.appendChild(t); setTimeout(()=>t.remove(),undo?7000:4200);
  }
  function chime(){
    try{ const ac=new (window.AudioContext||window.webkitAudioContext)(), o=ac.createOscillator(), g=ac.createGain(), t=ac.currentTime;
      o.frequency.value=880; g.gain.setValueAtTime(.0001,t); g.gain.exponentialRampToValueAtTime(.12,t+.02); g.gain.exponentialRampToValueAtTime(.0001,t+.6);
      o.connect(g); g.connect(ac.destination); o.start(); o.stop(t+.65); setTimeout(()=>ac.close(),900); }catch(e){}
  }

  /* ---- what a page needs to draw the session ---- */
  const clock=ms=>{ const s=Math.floor(Math.abs(ms)/1000); return Math.floor(s/60)+':'+String(s%60).padStart(2,'0'); };
  function now(){
    const st=load(); if(!st)return null;
    const step=st.steps[st.cur], ms=C.stepMs(st,Date.now()), total=step.minutes*60000, left=Math.ceil((total-ms)/1000)*1000, after=st.steps[st.cur+1]||null;
    return {steps:st.steps,cur:st.cur,step:step,next:after,due:left<=0,paused:!!st.paused,away:!!st.away,
      time:left<=0?'+'+clock(ms-total):clock(left),part:Math.min(1,ms/total),
      nextLabel:after?'Next: '+(nameOf(after.tool)||after.title):'Finish'};
  }
  const nameOf=tool=>C.file(tool)==='chat'?'Instructor':window.WoodshedNav?WoodshedNav.nameOf(C.file(tool)):'';

  /* ---- the bar: the session in one line, on every page but Session and Home, which draw it themselves ---- */
  const IC={pause:'<path d="M8 5v14M16 5v14"/>',play:'<path d="M7 4.500v15l12-7.500Z"/>',up:'<path d="m7 14 5-5 5 5"/>'};
  const svg=n=>'<svg viewBox="0 0 24 24" aria-hidden="true">'+IC[n]+'</svg>';
  let bar=null,sheet=null,wasDue=null;
  function buildBar(){
    bar=document.createElement('section'); bar.className='pbar'; bar.setAttribute('aria-label','Practice session');
    bar.innerHTML='<i class="bar-line"></i><div class="bar-in"><button type="button" class="bar-step" aria-haspopup="dialog"><b></b><span></span>'+svg('up')+'</button>'
      +'<span class="bar-time" role="timer"></span><button type="button" class="btn plain icon" data-do="pause"></button>'
      +'<button type="button" class="btn plain bar-side" data-do="stuck">I’m stuck</button><a class="btn plain bar-side" data-do="back"></a><button type="button" class="go sm" data-do="next"></button></div>';
    document.body.appendChild(bar);
    bar.querySelector('.bar-step').addEventListener('click',openSheet);
    bar.addEventListener('click',act);
  }
  function act(e){
    const b=e.target.closest('[data-do]'); if(!b)return;
    const what=b.dataset.do, st=load(); if(!st)return;
    if(what==='pause')togglePause();
    else if(what==='next')next();
    else if(what==='skip'){ sheet.close(); next(true); }
    else if(what==='stuck'){ if(sheet)sheet.close(); WoodshedCoach.open(); }
    else if(what==='again'){ restart(); sheet.close(); }
    else if(what==='before'){ go(st.cur-1); sheet.close(); open(load().steps[load().cur].tool); }
    else if(what==='end'){ sheet.close(); end(); }
  }
  function drawBar(){
    const v=page==='session.html'||page==='index.html'?null:now();
    document.documentElement.classList.toggle('with-bar',!!v);
    if(!v){ if(bar){ bar.remove(); bar=null; } if(sheet)sheet.close(); return; }
    if(!bar)buildBar();
    const set=(sel,html)=>{ const n=bar.querySelector(sel); if(n.innerHTML!==html)n.innerHTML=html; return n; };
    const here=C.file(v.step.tool)===page||C.file(v.step.tool)==='chat';
    bar.classList.toggle('due',v.due&&!v.paused); bar.classList.toggle('paused',v.paused);
    set('.bar-step b',esc(v.step.title));
    set('.bar-step span',esc(v.away?'Paused while you were away':v.paused?'Paused':v.due?'Time. Stay as long as you like':v.step.note||'Step '+(v.cur+1)+' of '+v.steps.length));
    set('.bar-time',v.time);
    bar.querySelector('.bar-line').style.width=(v.part*100).toFixed(2)+'%';
    const p=set('[data-do=pause]',svg(v.paused?'play':'pause')); p.setAttribute('aria-label',v.paused?'Carry on':'Pause'); p.title=v.paused?'Carry on':'Pause';
    bar.querySelector('[data-do=stuck]').hidden=!here;
    const back=set('[data-do=back]',esc('Back to '+nameOf(v.step.tool))); back.hidden=here; back.href=v.step.tool;
    const go=set('[data-do=next]',v.next?'Next<span>: '+esc(nameOf(v.next.tool)||v.next.title)+'</span>':'Finish'); go.setAttribute('aria-label',v.nextLabel);
  }
  function openSheet(){
    const v=now(); if(!v)return;
    const away=C.file(v.step.tool)!==page&&C.file(v.step.tool)!=='chat';
    if(!sheet){ sheet=document.createElement('dialog'); sheet.className='bar-sheet'; sheet.setAttribute('aria-label','This step'); document.body.appendChild(sheet);
      sheet.addEventListener('click',e=>{ if(e.target===sheet)sheet.close(); else act(e); }); }
    sheet.innerHTML='<p class="muted">Step '+(v.cur+1)+' of '+v.steps.length+'</p><h2>'+esc(v.step.title)+'</h2>'
      +(v.step.note?'<p>'+esc(v.step.note)+'</p>':'')+(v.step.success?'<p><b>Done when</b> '+esc(v.step.success)+'</p>':'')
      +'<div class="sheet-acts">'+(away?'<a class="go sm" href="'+esc(v.step.tool)+'">Back to '+esc(nameOf(v.step.tool))+'</a>':'')+'<button type="button" class="btn" data-do="stuck">I’m stuck</button><button type="button" class="btn" data-do="again">Start this step again</button><button type="button" class="btn" data-do="skip">Skip this step</button>'
      +(v.cur?'<button type="button" class="btn" data-do="before">Back to the step before</button>':'')
      +'<a class="btn" href="session.html">See the whole session</a><button type="button" class="btn" data-do="end">End session</button></div>';
    sheet.showModal();
  }

  /* ---- once a second: is anyone here, is the step's time up ---- */
  function tick(){
    let st=load(); if(!st){ if(bar)drawBar(); return; }
    const t=Date.now(), seen=C.notice(st,t,Stats.lastUse());
    if(seen!==st)save(st=seen);
    else if(!st.paused&&t-(st.seenAt||0)>10000)write(KEY,st={...st,seenAt:t});
    // left unfinished on an earlier day: keep the time that was spent, and start today clean
    if(st.paused&&C.dateOf(st.startedAt)!==C.dateOf(t)){
      write(KEY,null); if(C.activeMs(st,t)>=C.MIN_RECORD)post(C.record(st,t,{})); tell('wsc:practice'); return; }
    const due=now().due; if(wasDue===false&&due&&!st.paused)chime(); wasDue=due;
    drawBar();
  }
  function boot(){
    document.addEventListener('wsc:practice',()=>{ wasDue=null; drawBar(); });
    addEventListener('storage',e=>{ if(e.key===KEY)tell('wsc:practice'); });
    flushQueue(); tick(); setInterval(tick,1000);
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot); else boot();

  return {plan,records,isDone,setDone,start,go,next,end,togglePause,restart,open,now,post,say,fit:C.fit,file:C.file,nameOf,running:()=>!!load()};
})();
