/* The Instructor. Classic script on every page (header.js adds it, after markdown.js and
   practice.js); styles are in ui.css under "The Instructor".

   One conversation at a time, in one of two frames: a panel beside the page (below 1180px, a
   sheet over it), or the whole of coach.html. It talks to the local server at /api/coach,
   which keeps every conversation and goes on answering when the page that asked is gone.

   window.WoodshedCoach
     open(extra)   open it. extra.ask {label,prompt} asks at once and shows only the label;
                   extra.prefill puts words in the box; extra.take attaches a take;
                   anything else in extra is sent along as context with the next message
     show(id)      open one past conversation
     close(), toggle()
   CustomEvent 'coach:open' on document does the same as open(event.detail). */
(function(){
  if(window.WoodshedCoach)return;
  const FULL=document.getElementById('coachFullPage');
  const PAGE=location.pathname.split('/').pop()||'index.html';
  const FRESH=4*3600000;                       // after this long a new conversation starts
  const WIDE=matchMedia('(min-width:1180px)'); // room for the panel beside the page
  const MODELS=[
    ['claude-opus-5-5','Opus 5.5','Careful, for plans and feedback'],
    ['claude-opus-5-6','Opus 5.6','The newest Opus, same price as 5.5'],
    ['claude-sonnet-5-6','Sonnet 5.6','Quicker, half the price of Opus'],
    ['claude-haiku-5-5','Haiku 5.5','Quick questions for almost nothing'],
    ['claude-fable-5-2','Fable 5.2','The most capable, twice the price of Opus']
  ];

  const recall=k=>{ try{ return localStorage.getItem(k)||''; }catch(e){ return ''; } };
  const keep=(k,v)=>{ try{ v?localStorage.setItem(k,v):localStorage.removeItem(k); }catch(e){} };
  const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const IC={more:'<circle cx="5" cy="12" r="1.300"/><circle cx="12" cy="12" r="1.300"/><circle cx="19" cy="12" r="1.300"/>',x:'<path d="M5 5l14 14M19 5 5 19"/>',
    add:'<path d="M12 5v14M5 12h14"/>',send:'<path d="M12 19V5M6 11l6-6 6 6"/>',stop:'<rect x="7" y="7" width="10" height="10" rx="1.500"/>',
    back:'<path d="m14 6-6 6 6 6"/>',down:'<path d="m7 10 5 5 5-5"/>',copy:'<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h8"/>',ok:'<path d="m5 13 4 4L19 7"/>'};
  const svg=n=>'<svg viewBox="0 0 24 24" aria-hidden="true">'+IC[n]+'</svg>';
  function make(tag,cls,html,attrs){ const n=document.createElement(tag); if(cls)n.className=cls; if(html!=null)n.innerHTML=html; if(tag==='button')n.type='button'; for(const k in attrs)n.setAttribute(k,attrs[k]); return n; }
  const api=(path,opts)=>fetch('/api/coach'+path,opts).then(r=>{ if(!r.ok)throw new Error('HTTP '+r.status); return r.json(); });
  const json=(method,body)=>({method:method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});

  /* ============================================================
     What the Instructor knows about where you are
     ============================================================ */
  let plan=null;
  const loadPlan=()=>WoodshedPractice.plan().then(p=>{ plan=p; }).catch(()=>{});

  const TOOL_ASKS=['What should I work on here?','Set this up for me'];
  const PLACES={
    'index.html':['What should I play today?','I only have ten minutes','Find me a lesson on my weakest spot'],
    'session.html':['Make it shorter today','Swap a step','Why these steps?'],
    'dashboard.html':['What changed this month?','What is holding me back?'],
    'coach.html':['What should I play today?','What is due today?','Find me a lesson on my weakest spot'],
    'repertoire.html':['What should I learn next?','How do I get this section clean?'],
    'recital.html':['Which song is closest to ready?'],
    'resource-library.html':['Find me a lesson on my weakest spot','Which of these fits me now?'],
    'tone-studio.html':['What would you change on this board?','Build me a warm clean sound','Build me a singing lead sound'],
    'gear-library.html':['What does my rig do well?','What am I missing, if anything?'],
    'identity.html':['Help me put my sound into words','Who should I listen to?']
  };
  function place(){
    const s=WoodshedPractice.now();
    if(s)return {line:'Step '+(s.cur+1)+' of '+s.steps.length+', '+s.step.title,hello:'What is getting in the way?',asks:['I’m stuck on this','Make it easier','What should I listen for?'],box:'Ask about this step'};
    const name=window.WoodshedNav?WoodshedNav.nameOf(PAGE):'', asks=PLACES[PAGE];
    if(asks)return {line:'',hello:'What are we working on?',asks:asks,box:'Ask the Instructor'};
    return {line:'Looking at '+name+' with you',hello:'What would help?',asks:TOOL_ASKS,box:'Ask about '+name.toLowerCase()};
  }
  // the page's controls as they stand: label → value
  function settings(){
    const out={};
    document.querySelectorAll('main .ctl, main .tog').forEach(c=>{
      if(!c.offsetParent||Object.keys(out).length>=20)return;
      const label=(c.querySelector('.ctl-label')||c.querySelector('span')||c).textContent.trim();
      const f=c.querySelector('select,input'), on=[...c.querySelectorAll('button[aria-pressed=true],button.sel')].map(b=>b.textContent.trim());
      const v=on.length?on.join(', '):!f?null:f.tagName==='SELECT'?(f.selectedOptions[0]||{}).textContent:f.type==='checkbox'?f.checked:f.value;
      if(label&&v!=null&&v!=='')out[label.slice(0,60)]=typeof v==='string'?v.trim().slice(0,80):v;
    });
    return out;
  }
  function context(extra){
    const s=WoodshedPractice.now(), tool=((window.WoodshedNav&&WoodshedNav.areas)||[]).flatMap(a=>a.tools).find(t=>t[1]===PAGE), ctx={page:location.pathname,title:document.title};
    if(s)ctx.session={step:s.cur+1,of:s.steps.length,title:s.step.title,note:s.step.note,doneWhen:s.step.success,clock:s.due?'time is up':s.time+' left',paused:s.paused,steps:s.steps.map(x=>({title:x.title,done:!!x.done}))};
    if(plan)ctx.plan={target:plan.target,items:plan.items.map(i=>({id:i.id,name:i.name,minutes:i.minutes,done:WoodshedPractice.isDone(i.id)}))};
    if(tool&&tool[4]){ ctx.tool={id:tool[4],settings:settings()}; if(tool[4]!=='tone')ctx.tool.prefs=Stats.allPrefs()[tool[4]]; }
    ctx.tone=Stats.getPref('tone','board',undefined);   // the board in Tone studio, wherever you ask from
    try{ ctx.stats={today:Stats.recentDays(1)[0],streak:Stats.streakDays(),weakEar:Stats.weakKeys('ear-trainer'),weakFret:Stats.weakKeys('fretboard-trainer'),due:Stats.review.due()}; }catch(e){}
    return Object.assign(ctx,extra);
  }

  /* ============================================================
     The conversation
     ============================================================ */
  let ui=null, sid='', title='', chats=[], ready=null;
  let live=null;            // the answer arriving now: {turn,text,looked,abort,…}
  let along={}, take=null, photo=null;

  function setChat(id,name){ sid=id||''; title=name&&name!=='New session'?name:''; keep('coachSession',sid); if(ui&&FULL)ui.name.textContent=title; drawPast(); }
  const loadChats=()=>api('/sessions').then(d=>{ chats=(d.sessions||[]).filter(c=>c.count); drawPast(); });

  // first look: the conversation you were in, unless it has gone cold
  function begin(){
    return ready=ready||Promise.all([loadChats().catch(()=>{ chats=[]; }),loadPlan()]).then(()=>{
      const c=chats.find(x=>x.id===recall('coachSession'))||chats[0];
      if(c&&Date.now()-c.updated<FRESH)return show(c.id);
      fresh();
    });
  }
  function fresh(){ setChat('',''); clear(); drawHello(); }
  function show(id){
    const c=chats.find(x=>x.id===id); setChat(id,c&&c.title);
    return api('/sessions/'+encodeURIComponent(id)).then(d=>{
      setChat(id,d.title); clear();
      let turn=null, day='';
      d.messages.forEach(m=>{
        const when=m.ts?dayName(m.ts):'';
        if(when&&when!==day){ day=when; ui.log.append(make('p','coach-day',esc(when))); }
        if(m.role==='user'||!turn)turn=addTurn(m.role==='user'?m.text:'');
        if(m.steps){ if(when==='Today')offer(turn,m.steps); }
        else if(m.role!=='user')addAnswer(turn,m.text);
      });
      if(d.answering)waitFor(id,turn); else drawAsks();
      (d.missed||[]).forEach(act);
      if(turn)hold(turn,false);
    }).catch(()=>{ clear(); fail(addTurn(''),'offline'); });
  }
  // the answer was asked for on another page: look again until it is there. What it does meanwhile
  // is handed over once, with whichever look finds it.
  function waitFor(id,turn){
    const w=make('p','coach-work on','Thinking'); turn.append(w);
    setTimeout(function look(){ if(sid!==id||live)return;
      api('/sessions/'+encodeURIComponent(id)).then(d=>{ (d.missed||[]).forEach(act); if(sid!==id||live)return; if(d.answering)setTimeout(look,1500); else { const notes=turn?[...turn.querySelectorAll('.coach-note')]:[]; show(id).then(()=>{ if(ui.last)ui.last.append(...notes); }); loadChats().catch(()=>{}); mark('ready'); } }).catch(()=>setTimeout(look,4000)); },1500);
  }

  const dayName=ts=>{ const d=new Date(ts), n=new Date(), days=Math.round((new Date(n.getFullYear(),n.getMonth(),n.getDate())-new Date(d.getFullYear(),d.getMonth(),d.getDate()))/86400000);
    return days<=0?'Today':days===1?'Yesterday':days<7?d.toLocaleDateString(undefined,{weekday:'long'}):d.toLocaleDateString(undefined,{day:'numeric',month:'long',year:d.getFullYear()===n.getFullYear()?undefined:'numeric'}); };

  /* ---- drawing it ---- */
  function clear(){ ui.log.replaceChildren(); ui.last=null; latest(); }
  function addTurn(question,image){
    const t=make('section','coach-turn');
    if(ui.last)ui.last.style.minHeight=''; ui.last=t;
    if(question||image){ const q=make('div','coach-q'); if(image)q.append(make('img','',null,{src:image,alt:'Your photo'})); if(question)q.append(make('p','',esc(question))); t.append(q); }
    ui.log.append(t); return t;
  }
  function addAnswer(turn,text){ const a=make('div','coach-a md',WoodshedMarkdown(text)); turn.append(a); a.after(ending(text,[])); }
  // under an answer: what it looked at or did to get there, and a way to copy it
  function ending(text,did){
    const e=make('div','coach-end'), past=did.map(d=>d.replace(/^\w+/,w=>PAST[w]||w));
    if(past.length===1)e.append(make('p','coach-looked',esc(past[0]),{style:'margin:0'}));
    if(past.length>1)e.append(make('details','coach-looked','<summary>'+esc(past[0])+' and '+(past.length-1)+' more</summary><ul>'+past.slice(1).map(l=>'<li>'+esc(l)+'</li>').join('')+'</ul>'));
    if(text)e.append(copyButton(text)); return e;
  }
  function copyButton(text){
    const b=make('button','coach-copy',svg('copy'),{'aria-label':'Copy this answer',title:'Copy'});
    b.onclick=()=>navigator.clipboard.writeText(text).then(()=>{ b.innerHTML=svg('ok'); setTimeout(()=>{ b.innerHTML=svg('copy'); },1400); });
    return b;
  }
  // Put this question at the top and leave it there: the answer fills the space below it.
  function hold(turn,smooth){
    turn.style.minHeight=(ui.log.clientHeight-24)+'px';
    ui.log.scrollTo({top:turn.offsetTop-12,behavior:smooth&&!matchMedia('(prefers-reduced-motion:reduce)').matches?'smooth':'auto'}); latest();
  }
  function latest(){ if(!ui)return; const end=ui.last&&ui.last.lastElementChild; ui.jump.hidden=!end||end.getBoundingClientRect().bottom<ui.log.getBoundingClientRect().bottom+24; }

  function drawHello(){
    const p=place(), box=make('div','coach-hello','<p>'+esc(p.hello)+'</p>');
    box.append(askList(p.asks));
    const c=chats[0];
    if(c){ const b=make('button','coach-carry','Carry on from '+esc(({Today:'earlier',Yesterday:'yesterday'})[dayName(c.updated)]||dayName(c.updated))+'<span>'+esc(c.title)+'</span>'); b.onclick=()=>show(c.id); box.append(b); }
    ui.log.append(box);
  }
  function askList(asks){ const l=make('div','coach-asks'); asks.forEach(a=>{ const b=make('button','',esc(a)); b.onclick=()=>send({text:a}); l.append(b); }); return l; }
  function drawAsks(){
    if(!ui.last)return; ui.log.querySelectorAll('.coach-asks').forEach(n=>n.remove());
    const said=[...ui.log.querySelectorAll('.coach-q')].map(q=>q.textContent), left=place().asks.filter(a=>!said.includes(a)).slice(0,2);
    if(left.length)ui.last.append(askList(left));
  }
  function drawPlace(){ if(!ui)return; const p=place(); ui.sees.textContent=p.line; ui.sees.hidden=!p.line; ui.box.placeholder=take?'Ask about this take':p.box; }

  /* ---- what went wrong, and what to do about it ---- */
  const TROUBLE={
    key:'The Instructor isn’t set up yet. Put your Claude key in the file named .env, next to the app, as ANTHROPIC_API_KEY, and start the app again. The tools work without it.',
    credit:'The Claude account behind the Instructor is out of credit. Your plan and tools still work.',
    offline:'Can’t reach the Instructor. Check that the app is still running.',
    busy:'The Instructor is busy. Try again in a minute.',
    declined:'The Instructor won’t answer that one. Ask it another way, or pick another model.',
    photo:'That photo could not be read. Use a JPEG or PNG under 6 MB.',
    failed:'Something went wrong on the way, so there is no answer yet.'
  };
  function fail(turn,code,again){
    const e=make('p','coach-err',esc(TROUBLE[code]||TROUBLE.failed));
    if(again){ const b=make('button','btn sm','Try again'); b.onclick=()=>{ turn.remove(); ui.last=null; again(); }; e.append(b); }
    turn.append(e);
  }

  /* ---- what it is doing, in words ---- */
  const FILES={'PROGRESS-LOG.md':'your progress log','PROFILE.md':'your profile','BASELINE.md':'your starting point','current-plan.json':'today’s plan','briefing.md':'this week’s focus','repertoire.json':'your songs',
    'sessions.json':'your last sessions','practice-stats.json':'your practice numbers','progress-data.json':'your skill ratings','gear.json':'your gear','licks.json':'your licks','tone-presets.json':'your saved tones','sound-identity.json':'the sound you are after','grading-log.md':'your monthly tests','MASTER-CURRICULUM.md':'the curriculum','resource-library.json':'your links'};
  const fileName=p=>FILES[String(p).split('/').pop()]||'your notes';
  const DOING={
    read_file:p=>p?'Reading '+fileName(p):'Reading your notes', list_files:()=>'Looking through your notes', write_file:p=>p?'Writing '+fileName(p):'Writing it down',
    web_search:()=>'Searching the web', add_resource:()=>'Saving a link', update_memory:()=>'Making a note', set_pref:()=>'Setting up a tool',
    schedule_review:()=>'Putting it down for tomorrow', complete_review:()=>'Marking a test', open_tone_bench:()=>'Looking over your rig', set_tone_board:()=>'Building the board', save_tone:()=>'Saving the tone', start_practice_session:()=>'Setting up your session'
  };
  const PAST={Reading:'Read',Looking:'Looked',Writing:'Wrote',Searching:'Searched',Saving:'Saved',Making:'Made',Setting:'Set',Putting:'Put',Marking:'Marked',Building:'Built',Working:'Worked it out'};
  const doing=(name,path)=>(DOING[name]||(()=>'Working'))(path);
  // files whose change shows on a page: what changed, and where to see it
  const CHANGED={'current-plan.json':['Today’s plan changed.','session.html'],'briefing.md':['This week’s focus changed.','dashboard.html'],'progress-data.json':['Your skill ratings changed.','dashboard.html'],
    'repertoire.json':['Your songs changed.','repertoire.html'],'gear.json':['Your gear changed.','gear-library.html'],'tone-presets.json':['A tone was saved.','tone-studio.html'],'sound-identity.json':['Your sound changed.','identity.html']};
  function note(turn,words,link,href,fn){
    if([...turn.querySelectorAll('.coach-note')].some(n=>n.dataset.words===words))return;
    const p=make('p','coach-note',esc(words)+' ',{'data-words':words}); if(link){ const a=make('a','',esc(link),{href:href}); if(fn)a.onclick=fn; p.append(a); } turn.append(p);
  }
  // a session it put together: nothing starts until you press the button
  function offer(turn,steps){
    const old=turn.querySelector('.coach-offer'); if(old)old.remove();
    const box=make('div','coach-offer','<h3>Your session, '+steps.reduce((t,s)=>t+s.minutes,0)+' minutes</h3><ol>'+steps.map(s=>'<li>'+esc(s.title)+'<span>'+s.minutes+' min</span></li>').join('')+'</ol>');
    const first=WoodshedPractice.nameOf(steps[0].tool), go=make('button','go sm',!first||steps[0].tool===PAGE?'Start':'Start with '+esc(first));
    go.onclick=()=>{ WoodshedPractice.start(steps,{plan:plan,coachSessionId:sid}); if(!WIDE.matches)close(); box.remove(); WoodshedPractice.open(steps[0].tool); };
    box.append(go); turn.append(box);
  }
  // what changed, for this page and for every other window that shows it
  const windows=window.BroadcastChannel?new BroadcastChannel('woodshed'):null;
  function tell(name,detail){ document.dispatchEvent(new CustomEvent(name,{detail:detail})); if(windows)windows.postMessage({name:name,detail:detail}); }
  if(windows)windows.onmessage=e=>document.dispatchEvent(new CustomEvent(e.data.name,{detail:e.data.detail}));
  function act(evt){
    const turn=live?live.turn:ui.last; if(!turn)return;
    if(evt.action==='practice_session'){
      offer(turn,evt.steps);
    }
    else if(evt.action==='fileChanged'){
      const c=CHANGED[evt.path.split('/').pop()]; if(evt.path.endsWith('current-plan.json'))loadPlan();
      tell('wsc:filechanged',{path:evt.path});
      if(c)note(turn,c[0],c[1]===PAGE?'':'See it',c[1]);
    }
    else if(evt.action==='toneBoard'){
      // the student's own board is kept until the Instructor's is gone, however often that one is refined
      const now=Stats.getPref('tone','board',null), mine=now&&now.createdBy!=='coach'?now:Stats.getPref('tone','before',now);
      Stats.setPref('tone','before',mine); Stats.setPref('tone','board',Object.assign({fresh:true},evt.board));
      tell('wsc:toneboard',{board:evt.board,before:mine});
      const here=PAGE==='tone-studio.html'; if(!here||!WIDE.matches)note(turn,evt.board.name+' is on the board.','See it',here?'#board':'tone-studio.html',here?e=>{ e.preventDefault(); close(); }:null);
    }
    else if(evt.action==='setPref'){ Stats.setPref(evt.tool,evt.key,evt.value);
      const t=WoodshedNav.areas.flatMap(a=>a.tools).find(x=>x[4]===evt.tool); if(t)note(turn,t[2]+' is set up for you.',t[1]===PAGE?'Use it':'Open it',t[1]); }
    else if(evt.action==='scheduleReview'){ Stats.review.add(evt.tool,evt.key,{note:evt.note}); note(turn,'You will be asked for this again tomorrow.'); }
    else if(evt.action==='completeReview')Stats.review.complete(evt.tool,evt.key,evt.pass);
  }

  /* ============================================================
     Asking
     ============================================================ */
  function send(q){   // {text,label,photo,take,extra}
    if(live)return;
    q=Object.assign({photo:photo,take:take,extra:along},q);
    if(!q.text&&q.take)q.text='What should I fix first in this take?';
    if(!q.text&&!q.photo)return;
    along={}; take=null; photo=null; window.__coachTake=null; drawAlong(); drawPlace();
    ui.log.querySelectorAll('.coach-hello,.coach-asks').forEach(n=>n.remove());
    const turn=addTurn(q.label||q.text,q.photo&&q.photo.url), work=make('p','coach-work on','Thinking');
    turn.append(work); hold(turn,true);
    const me=live={turn:turn,work:work,answer:null,text:'',looked:[],abort:new AbortController(),failed:'',stopped:false};
    mark('replying'); drawSend();

    let timer=0;
    const draw=()=>{ timer=0; if(!me.text)return; if(!me.answer){ me.answer=make('div','coach-a md'); work.before(me.answer); } me.answer.innerHTML=WoodshedMarkdown(me.text); latest(); };
    const say=words=>{ if(work.textContent!==words)work.textContent=words; work.hidden=!words; };
    const on=evt=>{
      if(evt.type==='session'){ setChat(evt.id,evt.title); }
      else if(evt.type==='text'){ if(me.gap&&me.text)me.text+='\n\n'; me.gap=false; me.text+=evt.delta; say(''); if(!timer)timer=setTimeout(draw,60); }
      else if(evt.type==='working'){ me.gap=true; say(doing(evt.name)); }
      else if(evt.type==='tool'){ me.gap=true; const d=doing(evt.name,evt.path); say(d); if(!me.looked.includes(d))me.looked.push(d); }
      else if(evt.type==='client')act(evt);
      else if(evt.type==='error')me.failed=evt.code||'failed';
    };
    fetch('/api/coach',{...json('POST',{message:q.text,label:q.label,context:context(Object.assign({take:q.take||undefined},q.extra)),model:model()[0],sessionId:sid||undefined,image:q.photo?{media_type:'image/jpeg',data:q.photo.data}:undefined}),signal:me.abort.signal})
      .then(async r=>{
        if(!r.ok||!r.body)throw new Error('HTTP '+r.status);
        const reader=r.body.getReader(), dec=new TextDecoder(); let buf='';
        for(;;){ const {done,value}=await reader.read(); if(done)break;
          buf+=dec.decode(value,{stream:true}); const parts=buf.split('\n\n'); buf=parts.pop();
          parts.forEach(p=>{ if(p.startsWith('data: '))try{ on(JSON.parse(p.slice(6))); }catch(e){} }); }
      }).catch(()=>{ if(!me.stopped)me.failed=me.failed||'offline'; })
      .then(()=>{
        clearTimeout(timer); draw(); live=null; work.remove();
        if(me.answer)me.answer.after(ending(me.text,me.looked));
        if(me.failed)fail(turn,me.failed,me.failed==='declined'||me.failed==='key'?null:()=>send(q));
        else if(me.stopped)turn.append(make('p','coach-day','Stopped'));
        else drawAsks();
        latest(); drawSend(); mark(me.failed||me.stopped?'':'ready'); loadChats().catch(()=>{});
      });
  }
  function stop(){ if(!live)return; live.stopped=true; api('/stop',json('POST',{sessionId:sid})).catch(()=>{}); live.abort.abort(); }

  // the header button says when an answer is on its way, or waiting for you
  function mark(state){
    const b=document.querySelector('.hdr-coach'); if(!b)return;
    if(FULL||shown())state='';   // you can see it for yourself
    b.dataset.state=state; b.setAttribute('aria-label',state==='replying'?'Instructor, replying':state==='ready'?'Instructor, answer ready':'Instructor');
  }

  /* ---- the model ---- */
  const model=()=>MODELS.find(m=>m[0]===recall('coachModel'))||MODELS[0];

  /* ---- a photo ---- */
  function addPhoto(file){
    if(!file||!/^image\//.test(file.type))return;
    createImageBitmap(file).then(img=>{
      const k=Math.min(1,1568/Math.max(img.width,img.height)), c=document.createElement('canvas'); c.width=Math.round(img.width*k); c.height=Math.round(img.height*k);
      c.getContext('2d').drawImage(img,0,0,c.width,c.height); const url=c.toDataURL('image/jpeg',.85);
      photo={url:url,data:url.slice(url.indexOf(',')+1)}; drawAlong(); drawSend();
    }).catch(()=>fail(ui.last||addTurn(''),'photo'));
  }

  /* ---- a recorded take: listen, save, attach ---- */
  let rec=null;
  function record(){
    if(rec||live)return;
    const get=window.WoodshedMic&&WoodshedMic.getStream?WoodshedMic.getStream():navigator.mediaDevices.getUserMedia({audio:true});
    Promise.resolve(get).then(stream=>{
      const chunks=[], r=new MediaRecorder(stream), from=Date.now();
      r.ondataavailable=e=>{ if(e.data.size)chunks.push(e.data); };
      r.onstop=()=>{ clearInterval(rec.timer); rec=null; stream.getTracks().forEach(t=>t.stop()); heard(new Blob(chunks,{type:r.mimeType||'audio/webm'})); };
      rec={r:r,timer:setInterval(()=>{ const s=Math.floor((Date.now()-from)/1000), t=ui.along.querySelector('b'); if(t)t.textContent=Math.floor(s/60)+':'+String(s%60).padStart(2,'0'); },250)};
      r.start(); drawAlong();
    }).catch(e=>{ aside(e&&e.name==='NotAllowedError'?'The browser blocked the microphone. Allow it for this page and try again.':'No microphone was found. Plug one in, or pick it in the sound settings.'); });
  }
  function heard(blob){
    if(!blob.size)return aside('That take was empty. Check the microphone in settings and try again.');
    aside('Listening back to your take');
    const notes=import('./analyze.js').then(m=>m.analyzeBlob(blob)).catch(()=>null);
    const saved=fetch('/api/coach/upload',{method:'POST',headers:{'Content-Type':blob.type},body:blob}).then(r=>r.ok?r.json():{}).catch(()=>({}));
    Promise.all([notes,saved]).then(([a,s])=>{
      if(!a||!a.noteCount)return aside(s.path?'No notes could be picked out, but the take is saved. Say what you played and ask about that.':'No notes could be picked out. Move closer to the microphone and try again.');
      take={report:a.report,recording:s.path||'',noteCount:a.noteCount,durationSec:a.durationSec}; drawAlong(); drawPlace(); drawSend(); ui.box.focus();
    });
  }

  /* ---- what goes along with the next message ---- */
  let word='';
  function aside(words){ word=words; drawAlong(); }
  function drawAlong(){
    const row=ui.along; row.replaceChildren();
    if(rec){ const b=make('button','btn sm','Stop'); b.onclick=()=>rec.r.stop(); row.append(make('i','rec-dot'),make('span','','Recording '),make('b','','0:00'),b); word=''; }
    else if(take||photo){ word='';
      const x=make('button','coach-ic',svg('x'),{'aria-label':'Leave it out'}); x.onclick=()=>{ take=photo=null; window.__coachTake=null; drawAlong(); drawPlace(); drawSend(); };
      if(photo)row.append(make('img','',null,{src:photo.url,alt:'Photo to send'}));
      row.append(make('span','',photo?'Photo, sent with your message':'Your take, '+take.noteCount+(take.noteCount===1?' note':' notes')+(take.durationSec?' in '+Math.round(take.durationSec)+' seconds':'')),x); }
    else if(word)row.append(make('span','',esc(word)));
    row.hidden=!row.childNodes.length;
  }
  function drawSend(){
    ui.send.innerHTML=svg(live?'stop':'send'); ui.send.classList.toggle('stop',!!live);
    ui.send.setAttribute('aria-label',live?'Stop':'Send'); ui.send.title=live?'Stop':'Send';
    ui.send.disabled=!live&&!ui.box.value.trim()&&!photo&&!take;
  }

  /* ============================================================
     Past chats
     ============================================================ */
  function drawPast(){
    if(!ui)return; const box=ui.past; box.replaceChildren(); let day='';
    if(FULL){ const b=make('button','btn coach-new',svg('add')+'New chat'); b.onclick=anew; box.append(b); }
    chats.forEach(c=>{
      const d=dayName(c.updated), age=(Date.now()-c.updated)/86400000, group=d==='Today'||d==='Yesterday'?d:age<7?'This week':age<31?'This month':'Older';
      if(group!==day){ day=group; box.append(make('p','coach-day',group)); }
      const row=make('div','coach-chat'), open=make('button','',esc(c.title||'Untitled'),c.id===sid?{'aria-current':'true'}:{}), more=make('button','coach-ic',svg('more'),{'aria-label':'Rename or delete “'+(c.title||'Untitled')+'”'});
      open.onclick=()=>{ if(waiting())return; view('chat'); show(c.id); };
      menu(more,()=>[['Rename','',()=>rename(row,c)],['Delete','',()=>sure(row,c)]]);
      row.append(open,more); box.append(row);
    });
    if(!chats.length)box.append(make('p','coach-day','No chats yet'));
  }
  function rename(row,c){
    const i=make('input','',null,{type:'text','aria-label':'Name of this chat',maxlength:80}); i.value=c.title; row.replaceChildren(i); i.focus(); i.select();
    let over=false; const done=save=>{ if(over)return; over=true; const v=i.value.trim();
      if(!save||!v||v===c.title)return drawPast();
      api('/sessions/'+c.id,json('PATCH',{title:v})).then(()=>{ c.title=v; if(c.id===sid)setChat(sid,v); drawPast(); }).catch(drawPast); };
    i.onblur=()=>done(true); i.onkeydown=e=>{ if(e.key==='Enter')done(true); if(e.key==='Escape'){ e.stopPropagation(); done(false); } };
  }
  function sure(row,c){
    const yes=make('button','btn sm danger','Delete'), no=make('button','btn sm','Keep'); no.onclick=drawPast;
    yes.onclick=()=>api('/sessions/'+c.id,{method:'DELETE'}).then(()=>{ chats=chats.filter(x=>x!==c); if(c.id===sid)fresh(); drawPast(); }).catch(drawPast);
    row.replaceChildren(make('span','','Delete this chat for good?'),no,yes); no.focus();
  }

  /* ============================================================
     Menus: a list that opens from a button
     ============================================================ */
  // items: [label, what it is for, fn or href, chosen]
  function menu(button,items){
    button.setAttribute('aria-haspopup','menu');
    button.addEventListener('click',()=>{
      const m=make('div','coach-menu',null,{popover:'',role:'menu'});
      items().forEach(([label,hint,go,on])=>{
        const b=make(typeof go==='string'?'a':'button','','<b>'+esc(label)+'</b>'+(hint?'<span>'+esc(hint)+'</span>':'')+(on?svg('ok'):''),{role:on==null?'menuitem':'menuitemradio'});
        if(on!=null)b.setAttribute('aria-checked',String(on));
        if(typeof go==='string')b.href=go; else b.onclick=()=>{ m.hidePopover(); go(); };
        m.append(b);
      });
      m.addEventListener('toggle',e=>{ if(e.newState==='closed'){ if(m.contains(document.activeElement)||document.activeElement===document.body)button.focus(); m.remove(); } });
      m.addEventListener('keydown',e=>{ const all=[...m.children], i=all.indexOf(document.activeElement), to={ArrowDown:i+1,ArrowUp:i-1,Home:0,End:-1}[e.key]; if(to==null)return; e.preventDefault(); all[(to+all.length)%all.length].focus(); });
      ui.root.append(m); m.showPopover();
      const r=button.getBoundingClientRect(), w=m.offsetWidth, h=m.offsetHeight;
      m.style.left=Math.max(12,Math.min(innerWidth-w-12,r.left+w>innerWidth-12?r.right-w:r.left))+'px';
      m.style.top=(r.bottom+h+12>innerHeight?Math.max(12,r.top-h-6):r.bottom+6)+'px';
      (m.querySelector('[aria-checked=true]')||m.firstChild).focus();
    });
  }

  /* ============================================================
     The frame
     ============================================================ */
  let panel=null, scrim=null, from=null;
  const shown=()=>!!panel&&panel.classList.contains('coach-open');
  function build(root){
    ui={root:root}; root.classList.add('coach'); root.tabIndex=-1;
    const head=make('div','coach-top'), more=make('button','coach-ic coach-more',svg('more'),{'aria-label':'More',title:'More'});
    ui.back=make('button','coach-ic coach-back',svg('back'),{'aria-label':'Back to the chat'}); ui.back.hidden=true; ui.back.onclick=()=>view('chat');
    ui.name=make('p','coach-name','Instructor'); head.append(ui.back,ui.name);
    menu(more,()=>[['New chat','',anew],['Past chats','',()=>view('past')]]
      .concat(FULL?[]:[['Open full page','','coach.html'],['Keep on top','A small window over your other apps',float]]));
    head.append(more);
    if(!FULL){ const x=make('button','coach-ic',svg('x'),{'aria-label':'Close',title:'Close'}); x.onclick=close; head.append(x); }
    ui.sees=make('p','coach-sees');
    ui.log=make('div','coach-log',null,{role:'log','aria-label':'Conversation',tabindex:'0'}); ui.log.onscroll=latest;
    ui.jump=make('button','coach-jump',svg('down'),{'aria-label':'Go to the end of the answer',title:'Go to the end'}); ui.jump.hidden=true; ui.jump.onclick=()=>ui.last.lastElementChild.scrollIntoView({block:'end',behavior:'smooth'});
    ui.past=make('nav','coach-past',null,{'aria-label':'Past chats'});

    const form=make('div','coach-box'), foot=make('div','coach-foot'), add=make('button','coach-ic',svg('add'),{'aria-label':'Add a photo or a take',title:'Add a photo or a take'});
    const file=make('input','',null,{type:'file',accept:'image/*',hidden:'','aria-label':'Photo'}); file.onchange=()=>{ addPhoto(file.files[0]); file.value=''; };
    menu(add,()=>[['Record a take','The Instructor hears notes and timing',record],['Add a photo','Your hands, your rig, a page of tab',()=>file.click()]]);
    const pick=make('button','coach-model'); const label=()=>{ pick.innerHTML=esc(model()[1])+svg('down'); pick.setAttribute('aria-label','Model: '+model()[1]+'. Change it'); }; label();
    menu(pick,()=>MODELS.map(m=>[m[1],m[2],()=>{ keep('coachModel',m[0]); label(); ui.box.focus(); },m===model()]));
    ui.along=make('div','coach-along',null,{role:'status'}); ui.along.hidden=true;
    ui.box=make('textarea','',null,{rows:1,'aria-label':'Message the Instructor'}); ui.box.value=recall('coachDraft');
    ui.send=make('button','coach-send'); ui.send.onclick=()=>live?stop():ask();
    const size=()=>{ ui.box.style.height='auto'; ui.box.style.height=Math.min(180,ui.box.scrollHeight)+'px'; }; ui.size=size;
    ui.box.oninput=()=>{ size(); drawSend(); keep('coachDraft',ui.box.value); };
    ui.box.onkeydown=e=>{ if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){ e.preventDefault(); ask(); } };
    ui.box.onpaste=e=>{ const f=[...(e.clipboardData&&e.clipboardData.files||[])].find(f=>/^image\//.test(f.type)); if(f){ e.preventDefault(); addPhoto(f); } };
    foot.append(add,file,make('span','grow'),pick,ui.send); form.append(ui.along,ui.box,foot);

    const talk=make('div','coach-talk'); talk.append(head,ui.sees,ui.log,ui.jump,form);
    if(FULL)root.append(ui.past,talk); else { talk.insertBefore(ui.past,ui.log); root.append(talk); }
    ui.form=form; view('chat'); drawPlace(); drawSend(); size();
    root.addEventListener('keydown',e=>{ if(e.key!=='Escape'||root.querySelector('.coach-menu'))return; e.preventDefault(); e.stopPropagation(); if(live)stop(); else if(ui.root.classList.contains('coach-listing'))view('chat'); else close(); });
    addEventListener('resize',latest);
  }
  function ask(){ const text=ui.box.value.trim(); if(live||(!text&&!photo&&!take))return; ui.box.value=''; ui.size(); keep('coachDraft',''); send({text:text}); settle(); }
  // one answer at a time: say so, rather than do nothing
  function waiting(){ if(live)WoodshedPractice.say('Wait for the answer, or stop it first.'); return !!live; }
  function anew(){ if(waiting())return; view('chat'); fresh(); ui.box.focus(); }
  // keys stay with the Instructor; on a phone without bringing up the keyboard
  function settle(){ (matchMedia('(hover:hover)').matches?ui.box:ui.root).focus({preventScroll:true}); }
  function view(which){
    const past=which==='past'; ui.root.classList.toggle('coach-listing',past); ui.back.hidden=!past;
    ui.name.textContent=past?'Past chats':FULL?title:'Instructor';
    if(past){ const b=ui.past.querySelector('button'); if(b)b.focus(); }
  }

  function buildPanel(){
    if(panel)return;
    scrim=make('div','coach-scrim'); scrim.onclick=close;
    panel=make('aside','coach-panel',null,{'aria-label':'Instructor'}); document.body.append(scrim,panel); build(panel);
    WIDE.addEventListener('change',frame);
  }
  // beside the page when there is room for both, over it when there is not
  function frame(){
    const on=shown(), over=on&&!WIDE.matches, b=document.querySelector('.hdr-coach'); if(b)b.setAttribute('aria-expanded',String(on));
    document.documentElement.classList.toggle('with-coach',on);
    scrim.classList.toggle('coach-open',over);
    [...document.body.children].forEach(n=>{ if(n!==panel&&n!==scrim&&!/^(SCRIPT|STYLE|DIALOG)$/.test(n.tagName))n.inert=over; });
    if(over){ panel.setAttribute('role','dialog'); panel.setAttribute('aria-modal','true'); } else { panel.removeAttribute('role'); panel.removeAttribute('aria-modal'); }
    dispatchEvent(new Event('resize'));   // necks and charts measure themselves again
  }
  function open(extra){
    extra=extra||{};
    if(!FULL){ buildPanel(); if(!shown()){ from=document.activeElement; panel.classList.add('coach-open'); keep('coachOpen','1'); frame(); } }
    mark(live?'replying':''); drawPlace();
    const {ask:question,prefill,take:t,...rest}=extra; Object.assign(along,rest);
    if(t||window.__coachTake)take=t||window.__coachTake;
    drawAlong(); drawSend();
    begin().then(()=>{
      if(question&&!live){ fresh(); return send({text:question.prompt,label:question.label}); }
      if(question||prefill){ ui.box.value=question?question.prompt:prefill; ui.size(); drawSend(); }
      if(!ui.log.childElementCount)drawHello(); else if(!live)drawAsks();
      settle();
    });
  }
  function close(){
    if(FULL||!shown())return;
    panel.classList.remove('coach-open'); keep('coachOpen',''); frame(); mark(live?'replying':'');
    if(from&&from.isConnected)from.focus({preventScroll:true}); from=null;
  }
  // always on top, over other apps, where the browser can do that; a small window where it can't
  function float(){
    close();
    const small=()=>window.open('coach.html','woodshedInstructor','width=440,height=720');
    if(!window.documentPictureInPicture)return small();
    documentPictureInPicture.requestWindow({width:430,height:680}).then(w=>{
      w.document.body.style.margin='0'; w.document.title='Instructor';
      const f=w.document.createElement('iframe'); f.src='coach.html'; f.style.cssText='border:0;width:100%;height:100%;display:block'; w.document.body.append(f);
    }).catch(small);
  }

  window.WoodshedCoach={open:open,close:close,toggle:()=>shown()?close():open(),show:id=>{ open(); ready.then(()=>show(id)); }};
  document.addEventListener('coach:open',e=>open(e.detail));
  // the step moved on, or the page's own state did: say what it can see now
  document.addEventListener('wsc:practice',()=>{ if(!ui)return; drawPlace(); if(!live){ const h=ui.log.querySelector('.coach-hello'); if(h){ h.remove(); drawHello(); } else drawAsks(); } });

  function boot(){
    if(FULL){ build(FULL); begin(); }
    else if(recall('coachOpen')&&WIDE.matches){ buildPanel(); panel.classList.add('coach-open','still'); frame(); begin(); requestAnimationFrame(()=>panel.classList.remove('still')); }
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot); else boot();
})();
