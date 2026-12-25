/* Shared practice-stats + prefs layer for the practice tools.
   Plain classic script (no modules) — load SYNCHRONOUSLY in <head> AFTER theory.js
   and BEFORE the tool's inline <script>:  <script src="stats.js"></script>
   Provides globals: Stats, DOMAINS, DOMAIN_SHORT.

   Everything is stored per LOCAL day per tool under one localStorage key, so the
   dashboard (same origin) can read every tool's history, and Stats.export() gives
   The Instructor one JSON blob to fold into student/progress-data.json. */

// The six curriculum skill domains — single source of truth for hub + dashboard.
const DOMAINS=[['A','Technique'],['B','Fretboard'],['C','Ear'],['D','Time'],['E','Improv'],['F','Repertoire']];
const DOMAIN_SHORT={A:'Tech',B:'Fret',C:'Ear',D:'Time',E:'Improv',F:'Rep'};

/* ---- pure merge helpers (exported for tests; see module.exports guard at bottom) ----
   The server doc is DEVICE-BRANCHED: each device writes only its own branch under
   devices:{<id>:{days,reviewQueue,lastPush}}. Reads MERGE every device's days on the
   fly, so re-pushing the same data can never double-count — a device only ever
   overwrites its own branch, and the merge is idempotent over identical branches. */

// Merge two per-(day,tool) records into one. Counters SUM, bestStreak MAX,
// activeMs SUM (a side without it was never timed), firstTs MIN, lastTs MAX,
// byKey per-key {a,c} SUM, tempos/confirms concat+dedup by ts.
function mergeRec(a,b){
  a=a||{}; b=b||{}; const r={};
  const SUM=['answered','correct','skipped','events','msSum','msCount'];
  for(const k of SUM){ const v=(a[k]||0)+(b[k]||0); if(v)r[k]=v; }
  if(a.activeMs!=null||b.activeMs!=null)r.activeMs=(a.activeMs||0)+(b.activeMs||0);
  const bs=Math.max(a.bestStreak||0,b.bestStreak||0); if(bs)r.bestStreak=bs;
  // firstTs = earliest seen; lastTs = latest seen
  const fts=[a.firstTs,b.firstTs].filter(x=>typeof x==='number');
  if(fts.length)r.firstTs=Math.min(...fts);
  const lts=[a.lastTs,b.lastTs].filter(x=>typeof x==='number');
  if(lts.length)r.lastTs=Math.max(...lts);
  // byKey — per-key {a,c} summed across both sides
  if(a.byKey||b.byKey){ const m={};
    for(const src of [a.byKey,b.byKey]){ if(!src)continue;
      for(const k in src){ m[k]=m[k]||{a:0,c:0}; m[k].a+=src[k].a||0; m[k].c+=src[k].c||0; } }
    r.byKey=m; }
  // tempos / confirms — concat then dedup by ts (ts is a per-event unique stamp)
  const dedupTs=arr=>{ const seen={},out=[]; for(const e of arr){ if(e&&e.ts!=null&&!seen[e.ts]){ seen[e.ts]=1; out.push(e); } else if(e&&e.ts==null){ out.push(e); } } return out; };
  if(a.tempos||b.tempos){ const t=dedupTs([...(a.tempos||[]),...(b.tempos||[])]); if(t.length)r.tempos=t; }
  if(a.confirms||b.confirms){ const c=dedupTs([...(a.confirms||[]),...(b.confirms||[])]); if(c.length)r.confirms=c; }
  return r;
}

// Merge two {day:{tool:rec}} maps. Days present on only one side copy through;
// shared days merge tool-by-tool via mergeRec.
function mergeDayMaps(A,B){
  A=A||{}; B=B||{}; const out={};
  for(const day of new Set([...Object.keys(A),...Object.keys(B)])){
    const da=A[day]||{}, db=B[day]||{}, m={};
    for(const tool of new Set([...Object.keys(da),...Object.keys(db)])){
      if(da[tool]&&db[tool]) m[tool]=mergeRec(da[tool],db[tool]);
      else m[tool]=da[tool]||db[tool];
    }
    out[day]=m;
  }
  return out;
}

// Merge a whole local doc {days} against a remote server doc {devices,days} into a
// single {version,days} view. Folds every device branch's days together plus any
// top-level days (legacy/compat), with `local` as one more branch. Pure + idempotent.
function mergeStatsDocs(local,remote){
  local=local||{}; remote=remote||{};
  let days=local.days||{};
  if(remote.days) days=mergeDayMaps(days,remote.days);
  const devs=remote.devices||{};
  for(const id in devs){ const b=devs[id]; if(b&&b.days) days=mergeDayMaps(days,b.days); }
  return {version:1,days:days};
}

const Stats=(function(){
  const KEY='practiceStats';           // {version:1, days:{ 'YYYY-MM-DD': { tool: rec } }}
  const PREF='toolPrefs';              // { tool: { k: v } }
  const MAX_DAYS=400;                  // cap history so the blob never grows unbounded

  const RKEY='reviewQueue';            // {version:1, items:{ 'tool|key': {tool,key,note,added,due,attempts} }}
  const DKEY='statsDeviceId';          // this device's stable random branch id

  let cache=null, revCache=null;

  /* ---- cross-device sync (spec: student/practice-stats.json is shared truth) ----
     localStorage stays the synchronous LIVE store for THIS device's branch. On boot
     we fetch the server doc once and cache OTHER devices' merged days in `remoteDays`
     (+ their due review items in `remoteDue`); read helpers overlay these when present.
     Writes always go to the local branch only. Silent no-op when the API is absent
     (static hosting) — never throws, never blocks a render. */
  let remoteDays=null;      // {day:{tool:rec}} merged from OTHER device branches (view only)
  let remoteDue=[];         // other devices' review items, for the due()/pending() overlay view
  let pushTimer=null;       // debounce handle for pushes
  const syncCbs=[];         // Stats.onSync listeners (pages opt in to re-render)
  const hasAPI=typeof fetch==='function'&&typeof window!=='undefined'&&!!window.location;

  function deviceId(){ let id=null;
    try{ id=localStorage.getItem(DKEY); }catch(e){}
    if(!id){ id='d-'+Math.random().toString(36).slice(2)+Date.now().toString(36);
      try{ localStorage.setItem(DKEY,id); }catch(e){} }
    return id; }

  // The days view = this device's local branch overlaid with other devices' branches.
  function viewDays(){ const local=load().days;
    if(!remoteDays) return local;
    return mergeDayMaps(local,remoteDays); }

  function fireSync(){ for(const cb of syncCbs){ try{ cb(); }catch(e){} } }

  // Boot fetch: pull the whole doc, stash OTHER devices' branches (never our own — we
  // already have that live in localStorage), then let pages re-render via onSync.
  function boot(){ if(!hasAPI) return;
    const myId=deviceId();
    fetch('/api/stats',{headers:{'Accept':'application/json'}}).then(r=>r.ok?r.json():null).then(doc=>{
      if(!doc||typeof doc!=='object') return;
      const devs=doc.devices||{}; let days={}, due=[];
      for(const id in devs){ if(id===myId) continue;   // skip our own branch — localStorage is truth for it
        const b=devs[id]; if(!b) continue;
        if(b.days) days=mergeDayMaps(days,b.days);
        if(Array.isArray(b.reviewQueue)) due=due.concat(b.reviewQueue); }
      // top-level days (legacy/compat) fold in too
      if(doc.days) days=mergeDayMaps(days,doc.days);
      remoteDays=days; remoteDue=due;
      fireSync();
    }).catch(()=>{});   // API absent / offline — silently keep localStorage-only view
  }

  // Push THIS device's branch: {deviceId, days, reviewQueue}. Debounced 3s after a
  // save; also flushed on visibilitychange→hidden. Silent failure.
  function pushNow(){ if(!hasAPI) return;
    cache=null;   // another tab may have written since this one last read
    let items=[]; try{ items=Object.values(loadRev().items); }catch(e){}
    const body={deviceId:deviceId(),days:load().days,reviewQueue:items};
    try{
      fetch('/api/stats',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}).catch(()=>{});
    }catch(e){}
  }
  function schedulePush(){ if(!hasAPI) return;
    if(pushTimer) clearTimeout(pushTimer);
    pushTimer=setTimeout(()=>{ pushTimer=null; pushNow(); },3000); }
  function load(){ if(cache)return cache;
    try{ cache=JSON.parse(localStorage.getItem(KEY))||null; }catch(e){ cache=null; }
    if(!cache||cache.version!==1) cache={version:1,days:{}};
    return cache; }
  function save(){ try{
      const d=load().days, keys=Object.keys(d).sort();
      for(let i=0;i<keys.length-MAX_DAYS;i++) delete d[keys[i]];
      localStorage.setItem(KEY,JSON.stringify(cache));
    }catch(e){}
    schedulePush(); }   // fire-and-forget sync of this device's branch (debounced 3s)

  function today(){ const d=new Date(),p=n=>String(n).padStart(2,'0');
    return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate()); }
  // A local calendar day shifted by `delta` days from `base` (base defaults to today).
  // Parses YYYY-MM-DD as a LOCAL date so due-date math never drifts across time zones.
  function dayShift(delta,base){ const p=n=>String(n).padStart(2,'0');
    let d; if(base){ const [y,m,dd]=base.split('-').map(Number); d=new Date(y,m-1,dd); }
    else d=new Date();
    d.setDate(d.getDate()+delta);
    return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate()); }

  /* ---- review queue (sleep-aware confirmations, spec pillar 3) ---- */
  // Loaded lazily, same guarded pattern as the stats cache. Shape: RKEY above.
  function loadRev(){ if(revCache)return revCache;
    try{ revCache=JSON.parse(localStorage.getItem(RKEY))||null; }catch(e){ revCache=null; }
    if(!revCache||revCache.version!==1) revCache={version:1,items:{}};
    return revCache; }
  function saveRev(){ try{ localStorage.setItem(RKEY,JSON.stringify(revCache)); }catch(e){}
    schedulePush(); }   // review-queue edits ride the same debounced push
  function revId(tool,key){ return tool+'|'+key; }
  // Record a confirmed re-test onto the day record so the dashboard can count it.
  // Lives under day[tool].confirms=[{key,ts}] alongside the tool's other stats.
  function addConfirm(tool,key){ const r=rec(tool); tick(r,tool);
    r.confirms=r.confirms||[]; r.confirms.push({key:key,ts:Date.now()}); save(); }
  // Always starts from what is stored now, so one tab never overwrites another's practice.
  function rec(tool){ cache=null; const days=load().days, k=today();
    days[k]=days[k]||{}; const r=days[k][tool]=days[k][tool]||{};
    // lazily-created fields: answered, correct, skipped, bestStreak, msSum, msCount,
    // byKey:{key:{a,c}}, tempos:[{bpm,label,ts}], events, activeMs, firstTs, lastTs
    return r; }

  /* ---- the practice clock ----
     Practice time is time in use, not time a tab was open. A press, key, scroll, a note
     the app plays, a backing track or any recorded answer is a sign of use; the time
     between two signs counts unless it is longer than IDLE, when the player had gone.
     It belongs to the tool the page opened for, or the first that records something.
     Looking in is not practising: until something is played or answered, a visit counts
     only once it has been used for two minutes. */
  const IDLE=5*60000, SAVE_EVERY=30000, VISIT=2*60000;
  let clockTool=null, played=false, lastUse=0, unsavedMs=0;
  function use(){ const now=Date.now(), gap=now-lastUse; lastUse=now;
    if(clockTool&&gap>0&&gap<=IDLE)unsavedMs+=gap; }
  function bank(){ if(!unsavedMs||(!played&&unsavedMs<VISIT))return; played=true; const r=rec(clockTool); stamp(r,clockTool); save(); }
  function stamp(r,tool){ if(!r.firstTs)r.firstTs=lastUse; r.lastTs=lastUse;
    r.activeMs=r.activeMs||0;
    if(tool===clockTool){ r.activeMs+=unsavedMs; unsavedMs=0; } }
  function open(tool){ clockTool=tool; lastUse=Date.now(); }
  function tick(r,tool){ if(!clockTool)open(tool); played=true;
    use(); stamp(r,tool); }
  const minutesOf=ms=>Math.round(ms/60000);
  // Minutes for one day of {tool:rec}, or null when that day was never timed.
  function dayMinutes(data){ const timed=Object.values(data).filter(r=>r&&r.activeMs!=null);
    return timed.length?minutesOf(timed.reduce((t,r)=>t+r.activeMs,0)):null; }

  return {
    today, DOMAINS, // DOMAINS also exposed here for module-ish access

    /* ---- cross-device sync surface ----
       onSync(cb): register a callback fired once the boot fetch merges other devices'
       branches into the view. Pages that already render at boot need nothing (their
       first render is correct locally); this lets a page opt into a re-render when the
       merged data lands. Returns an unsubscribe fn. flush(): force an immediate push
       (used by the visibilitychange handler). deviceId(): this device's branch id. */
    onSync(cb){ if(typeof cb==='function'){ syncCbs.push(cb);
        return ()=>{ const i=syncCbs.indexOf(cb); if(i>=0)syncCbs.splice(i,1); }; } return ()=>{}; },
    flush(){ if(Date.now()-lastUse<=IDLE)use(); bank(); if(pushTimer){ clearTimeout(pushTimer); pushTimer=null; } pushNow(); },
    deviceId(){ return deviceId(); },

    /* The page is open on this tool: start its clock without calling it practice yet. */
    open,
    /* When the player last pressed, played or answered anything on this page (0 = not yet). */
    lastUse(){ return lastUse; },
    /* A sign that the player is still here; see the practice clock. */
    use(){ use(); if(unsavedMs>=SAVE_EVERY)bank(); },

    /* Record one quiz answer. opts: {correct:bool, key:'m3' (optional grouping key),
       ms: response time in ms (optional), streak: current streak AFTER this answer}. */
    record(tool,opts){ const r=rec(tool); tick(r,tool); opts=opts||{};
      r.answered=(r.answered||0)+1;
      if(opts.correct) r.correct=(r.correct||0)+1;
      if(typeof opts.ms==='number'&&opts.ms>=0){ r.msSum=(r.msSum||0)+opts.ms; r.msCount=(r.msCount||0)+1; }
      if(opts.key){ r.byKey=r.byKey||{}; const k=r.byKey[opts.key]=r.byKey[opts.key]||{a:0,c:0};
        k.a++; if(opts.correct)k.c++; }
      if(typeof opts.streak==='number') r.bestStreak=Math.max(r.bestStreak||0,opts.streak);
      save(); },

    /* A skipped question — counted separately, never hurts accuracy. */
    skip(tool){ const r=rec(tool); tick(r,tool); r.skipped=(r.skipped||0)+1; save(); },

    /* Any non-quiz activity (played a drill, ran the metronome…) — counts
       the day toward the streak and starts the practice clock. */
    activity(tool){ const r=rec(tool); tick(r,tool); r.events=(r.events||0)+1; save(); },

    /* A clean tempo achieved (metronome accuracy gate, drills). */
    tempo(tool,o){ const r=rec(tool); tick(r,tool); r.tempos=r.tempos||[];
      r.tempos.push({bpm:o.bpm,label:o.label||'',ts:Date.now()}); save(); },

    /* ---- reads ----
       All reads consult viewDays() = this device's local branch overlaid with other
       devices' branches once the boot fetch lands. Writes never touch the overlay. */
    day(tool,date){ return (viewDays()[date||today()]||{})[tool]||null; },
    /* Last n days (oldest→newest) as [{date, data:{tool:rec}}]; includes empty days. */
    recentDays(n){ const out=[],days=viewDays();
      for(let i=n-1;i>=0;i--){ const d=new Date(); d.setDate(d.getDate()-i);
        const p=x=>String(x).padStart(2,'0');
        const key=d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate());
        out.push({date:key,data:days[key]||{}}); }
      return out; },
    /* ---- live-session continuity (the guided strip) ----
       A guided session is an explicit ENCOUNTER: coach.js snapshots a per-tool
       baseline (sessionBaseline) into wscPracticeSession at start. session(tool)
       returns THIS encounter's tally — today's merged record minus that baseline —
       so tool pages resume their counters after a refresh/nav, and a second
       session the same day starts from zero. Null when no session is running. */
    sessionBaseline(){ const d=(this.recentDays(1)[0]||{}).data||{},out={};
      for(const t in d){ const r=d[t]||{};
        out[t]={answered:r.answered||0,correct:r.correct||0,events:r.events||0}; }
      return out; },
    session(tool){
      let st=null; try{ st=JSON.parse(localStorage.getItem('wscPracticeSession')||'null'); }catch(e){ return null; }
      if(!st||!st.running||!st.baseline) return null;
      const r=((this.recentDays(1)[0]||{}).data||{})[tool]||{};
      const b=st.baseline[tool]||{};
      return { answered:Math.max(0,(r.answered||0)-(b.answered||0)),
               correct:Math.max(0,(r.correct||0)-(b.correct||0)),
               events:Math.max(0,(r.events||0)-(b.events||0)) };
    },

    /* Totals for one tool over the last n days. */
    totals(tool,nDays){ const t={answered:0,correct:0,skipped:0,minutes:0,bestStreak:0,tempos:[]}; let ms=0;
      this.recentDays(nDays||30).forEach(({data})=>{ const r=data[tool]; if(!r)return;
        t.answered+=r.answered||0; t.correct+=r.correct||0; t.skipped+=r.skipped||0;
        t.bestStreak=Math.max(t.bestStreak,r.bestStreak||0);
        if(r.tempos)t.tempos.push(...r.tempos);
        ms+=r.activeMs||0; });
      t.minutes=minutesOf(ms); return t; },
    /* Per-key accuracy for one tool over the last n days: {key:{a,c}}. */
    byKey(tool,nDays){ const m={};
      this.recentDays(nDays||30).forEach(({data})=>{ const r=data[tool]; if(!r||!r.byKey)return;
        for(const k in r.byKey){ m[k]=m[k]||{a:0,c:0}; m[k].a+=r.byKey[k].a; m[k].c+=r.byKey[k].c; } });
      return m; },
    /* Keys with the worst accuracy (≥ min attempts, below the `below` ceiling so
       solid keys never count as weak), worst first — feed adaptive drills. */
    weakKeys(tool,opts){ opts=opts||{}; const min=opts.min||4, below=opts.below||0.86, m=this.byKey(tool,opts.days||30);
      return Object.entries(m).filter(([,v])=>v.a>=min&&v.c/v.a<below)
        .map(([k,v])=>({key:k,acc:v.c/v.a,attempts:v.a}))
        .sort((x,y)=>x.acc-y.acc).slice(0,opts.worst||3); },
    /* Consecutive practice days ending today (any tool activity counts). */
    streakDays(){ const days=viewDays(); let n=0;
      for(let i=0;;i++){ const d=new Date(); d.setDate(d.getDate()-i);
        const p=x=>String(x).padStart(2,'0');
        const key=d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate());
        const rec=days[key]; const active=rec&&Object.keys(rec).length>0;
        if(active)n++; else if(i===0)continue; else break; }  // today may be empty and not break a streak
      return n; },

    /* One JSON blob for The Instructor — paste into /instructor or save to student/. */
    export(){ return JSON.stringify({generated:new Date().toISOString(),source:'tools/stats.js',
      streakDays:this.streakDays(),days:viewDays()},null,2); },

    /* ---- ceremony stamps ----
       Earned marks computed from the practice record; pages render only earned ones.
       They mark real events, never participation. */
    stamps(){ const days=viewDays();
      const activeDays=Object.keys(days).filter(k=>Object.keys(days[k]||{}).length>0);
      let answered=0, tempos=0, transcribed=false;
      this.recentDays(365).forEach(({data})=>{ for(const t in data){ const r=data[t];
        answered+=r.answered||0; tempos+=(r.tempos||[]).length;
        if(t==='transcribe')transcribed=true; } });
      const streak=this.streakDays();
      return [
        {id:'shed',     label:'First day in the shed', earned:activeDays.length>=1},
        {id:'metronome',label:'First clean tempo gate',earned:tempos>=1},
        {id:'string',   label:'First transcribed take',earned:transcribed},
        {id:'flame',    label:'7-day streak',          earned:streak>=7},
        {id:'picks',    label:'100 questions answered',earned:answered>=100},
        {id:'laurel',   label:'30 days at the bench',  earned:activeDays.length>=30},
      ]; },

    /* ---- review queue: sleep-aware confirmations (pillar 3) ----
       A drill/tempo/key passed tonight is only CONFIRMED when it's re-passed on a
       later calendar day — accuracy consolidates across sleep, so re-tests are never
       same-day (law 3). Items live under localStorage 'reviewQueue' keyed 'tool|key'. */
    review:{
      /* Enqueue a review, or refresh an existing one. due = next local calendar day
         minimum (never today). opts.note is an optional human hint for the bench card.
         Returns the stored item. */
      add(tool,key,opts){ opts=opts||{}; const items=loadRev().items, id=revId(tool,key);
        const min=dayShift(1); // tomorrow — the earliest a re-test may land
        const seen=this._view()[id];
        if(seen){ const ex=items[id]={...seen}; if(opts.note!=null)ex.note=opts.note;
          if(!ex.due||ex.due<min)ex.due=min; } // never let a refresh pull the re-test into today
        else items[id]={tool:tool,key:key,note:opts.note||'',added:today(),due:min,attempts:0};
        saveRev(); return items[id]; },
      /* The queue VIEW: this device's local items overlaid with other devices' queued
         items (from the boot fetch, `remoteDue`), keyed by tool|key. Each device writes only
         its own branch, so two rules settle what the copies disagree on: an item confirmed on
         a later day than it was queued is finished, whichever device passed it; otherwise the
         copy due last wins, so a miss on one device is not asked again today on another. */
      _view(){ const m={}, days=viewDays(), passed={};
        for(const d in days) for(const tool in days[d]) (days[d][tool].confirms||[]).forEach(c=>{ const id=revId(tool,c.key); if(!(passed[id]>d))passed[id]=d; });
        for(const it of Object.values(loadRev().items).concat(remoteDue)){
          if(!it||!it.tool||it.key==null) continue;
          const id=revId(it.tool,it.key);
          if(passed[id]>it.added||(m[id]&&m[id].due>=it.due)) continue;
          m[id]=it; }
        return m; },
      /* Items due on/before `dateStr` (defaults to today), oldest due first. */
      due(dateStr){ const d=dateStr||today(), items=this._view();
        return Object.values(items).filter(it=>it.due<=d)
          .sort((a,b)=>a.due<b.due?-1:a.due>b.due?1:0); },
      /* Resolve a due re-test. pass=true → confirmed: remove the item, record a
         confirmation on today's day record, return {confirmed:true,attempts}.
         pass=false → attempts++, push the re-test to tomorrow, {confirmed:false}.
         The item may have been queued on another device (see _view). */
      complete(tool,key,pass){ const items=loadRev().items, id=revId(tool,key), it=this._view()[id];
        if(!it) return pass?{confirmed:true,attempts:0}:{confirmed:false};
        if(pass){ const attempts=(it.attempts||0)+1; delete items[id]; saveRev();
          addConfirm(tool,key); return {confirmed:true,attempts:attempts}; }
        items[id]={...it,attempts:(it.attempts||0)+1,due:dayShift(1)}; saveRev();
        return {confirmed:false}; },
      /* The queued item for tool|key (local or remote view), or null. */
      pending(tool,key){ return this._view()[revId(tool,key)]||null; },
      /* Every queued item in the view (unsorted array). */
      all(){ return Object.values(this._view()); }
    },

    /* Every confirmation earned across the last n days, flattened & newest-last:
       [{tool, key, ts}]. Feeds the dashboard confirmation counter + improvements. */
    confirmations(nDays){ const out=[];
      this.recentDays(nDays||30).forEach(({data})=>{ for(const tool in data){ const r=data[tool];
        if(r&&r.confirms) r.confirms.forEach(c=>out.push({tool:tool,key:c.key,ts:c.ts})); } });
      return out; },

    /* Then and now: the last nDays against the nDays before. Only things measured in BOTH
       windows are compared, so a first tempo is never a gain, and small wobbles are left out.
         tempos    [{label,from,to}]               best clean bpm of each drill, moved by 2 or more
         accuracy  [{tool,from,to}]                percent right, 20 answers or more in each window, moved by 3 or more
         firsts    [{label,bpm}]                   drills whose first clean tempo came in this window
         confirmed how many things were passed again on a later day
         minutes, minutesBefore                    null when a practiced day was never timed
         days, daysBefore                          days with any practice */
    compare(nDays){ const win=this.recentDays(nDays*2), now=win.slice(nDays), before=win.slice(0,nDays);
      const best=days=>{ const m={}; days.forEach(({data})=>{ for(const tool in data)(data[tool].tempos||[]).forEach(t=>{ if(t.label)m[t.label]=Math.max(m[t.label]||0,t.bpm); }); }); return m; };
      const score=days=>{ const m={}; days.forEach(({data})=>{ for(const tool in data){ const r=data[tool], x=m[tool]=m[tool]||{a:0,c:0}; x.a+=r.answered||0; x.c+=r.correct||0; } }); return m; };
      const used=days=>days.filter(d=>Object.keys(d.data).length);
      const mins=days=>{ const m=used(days).map(d=>dayMinutes(d.data)); return m.includes(null)?null:m.reduce((t,x)=>t+x,0); };
      const tn=best(now), tb=best(before), an=score(now), ab=score(before), pct=x=>Math.round(x.c/x.a*100);
      return {
        tempos:Object.keys(tn).filter(k=>tb[k]&&Math.abs(tn[k]-tb[k])>=2).map(k=>({label:k,from:tb[k],to:tn[k]})).sort((x,y)=>(y.to-y.from)-(x.to-x.from)),
        accuracy:Object.keys(an).filter(k=>ab[k]&&an[k].a>=20&&ab[k].a>=20&&Math.abs(pct(an[k])-pct(ab[k]))>=3).map(k=>({tool:k,from:pct(ab[k]),to:pct(an[k])})).sort((x,y)=>(y.to-y.from)-(x.to-x.from)),
        firsts:Object.keys(tn).filter(k=>!tb[k]).map(k=>({label:k,bpm:tn[k]})),
        confirmed:this.confirmations(nDays).length,
        minutes:mins(now),minutesBefore:mins(before),days:used(now).length,daysBefore:used(before).length }; },

    /* Thin calendar wrapper: [{date, active, minutes}] for the last n days
       (oldest→newest), for the neutral practice-pattern grid (law 4, no flame).
       minutes is null for a practiced day that was never timed. */
    patternDays(n){ return this.recentDays(n||14).map(({date,data})=>{ const active=Object.keys(data).length>0;
      return {date:date,active:active,minutes:active?dayMinutes(data):0}; }); },

    /* ---- per-tool UI prefs (settings that should survive reload) ---- */
    // read from the browser each time: another window may have changed them since
    allPrefs(){ try{ return JSON.parse(localStorage.getItem(PREF))||{}; }catch(e){ return {}; } },
    getPref(tool,key,fallback){ const t=this.allPrefs()[tool]; return t&&key in t?t[key]:fallback; },
    setPref(tool,key,val){ const all=this.allPrefs(); (all[tool]=all[tool]||{})[key]=val; try{ localStorage.setItem(PREF,JSON.stringify(all)); }catch(e){} },

    // Exposed for tests + the module.exports guard below (pure, no side effects).
    mergeStatsDocs: mergeStatsDocs, _mergeRec: mergeRec, _mergeDayMaps: mergeDayMaps,

    /* Kick off the one-shot boot fetch + register the hidden-tab flush. Called
       automatically below; idempotent-safe to leave to auto-run. */
    _boot: boot
  };
})();

// Boot the sync layer: fetch other devices' branches once, flush any pending push
// when the tab is hidden (covers navigations/close before the 3s debounce fires).
// All silent + guarded — a static host with no /api/stats keeps working unchanged.
if(typeof window!=='undefined'){
  try{ Stats._boot(); }catch(e){}
  try{ ['pointerdown','keydown','wheel','scroll','timeupdate'].forEach(function(e){ document.addEventListener(e,Stats.use,{capture:true,passive:true}); }); }catch(e){}
  try{ document.addEventListener('visibilitychange',function(){ if(document.visibilityState==='hidden'){ try{ Stats.flush(); }catch(e){} } }); }catch(e){}
}

// Node/test guard — lets `require('./stats.js')` reach the pure merge helpers without
// a browser. (In the browser this block is skipped; classic-script globals stay.)
if(typeof module!=='undefined'&&module.exports){
  module.exports={ mergeStatsDocs:mergeStatsDocs, mergeRec:mergeRec, mergeDayMaps:mergeDayMaps, DOMAINS:DOMAINS, DOMAIN_SHORT:DOMAIN_SHORT };
}
