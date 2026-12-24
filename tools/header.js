/* Shared navigation: the header, the full-screen wall of tools and the "where next"
   links that end a tool page.
   Classic script; load with `defer` after theme.css. Also wires lighting, the
   instrument-voice and microphone settings, mute, the installable-app plumbing and
   opt-in collapsible sections, and loads what every page shares: the microphone, the
   running practice session (practice.js) and the Instructor (coach.js).
   The inline script in each <head> applies the saved lighting before first paint. */
(function(){
  // ---- the catalogue ----
  // Four places you go to for the practice itself, then every tool, grouped by what you
  // are working on.
  var PLACES=[['index.html','Home'],['session.html','Session'],['dashboard.html','Progress'],['coach.html','Instructor']];
  // [id, file, name, what it does, stats key (null = records nothing)]
  var AREAS=[
    {id:'time',name:'Tune and time',tools:[
      ['tuner','tuner.html','Tuner','Standard tuning, by ear or by eye','tuner','tune pitch strings drop d'],
      ['metronome','metronome.html','Metronome','Click, speed gate and timing check','metronome','bpm tempo click speed beat timing groove']]},
    {id:'neck',name:'Neck',tools:[
      ['fretboard','fretboard-trainer.html','Fretboard','Name and find every note','fretboard-trainer','notes neck names'],
      ['scales','scale-trainer.html','Scales','Shapes by heart, and how they join','scale-trainer','pentatonic modes major minor blues boxes shapes positions'],
      ['triads','triad-trainer.html','Triads','Three-note chords up the neck','triad-trainer','chords arpeggios inversions major minor diminished augmented'],
      ['chord-lab','chord-lab.html','Chord lab','Get the name of any chord you play','chord-lab','chords voicing name identify'],
      ['circle','circle-of-fifths.html','Circle of fifths','Keys, their chords and progressions','circle-of-fifths','keys chords progression relative']]},
    {id:'ear',name:'Ear',tools:[
      ['ear','ear-trainer.html','Ear trainer','Name what you hear','ear-trainer','intervals chords degrees listen'],
      ['intervals','intervals-reference.html','Interval chart','All twelve, each with a song',null,'songs steps thirds fifths'],
      ['transcribe','transcribe.html','Transcribe','Turn a recording into notes and tab','transcribe','record recording take tab notes mic']]},
    {id:'hands',name:'Hands',tools:[
      ['drills','technique-drills.html','Drills','Exercises for both hands','technique-drills','exercises warm-up warm up warmup technique spider legato picking arpeggios strumming string skipping'],
      ['bends','bend-lab.html','Bends','See whether a bend lands in tune','bend-lab','vibrato pitch bending'],
      ['target-tones','target-tone-trainer.html','Target tones','Solo over changes, chord by chord','target-tone','solo improvise chord tones backing guide'],
      ['licks','licks.html','Licks','Phrases you keep and drill','licks','phrases riffs vocabulary']]},
    {id:'songs',name:'Songs',tools:[
      ['repertoire','repertoire.html','Repertoire','Songs you are learning, in sections',null,'songs setlist pieces loop sections'],
      ['recital','recital.html','Recital','The songs that are ready, to share',null,'print programme share pdf'],
      ['resources','resource-library.html','Resources','Lessons, tabs and backing tracks',null,'youtube videos courses lessons backing tracks books']]},
    {id:'sound',name:'Sound',tools:[
      ['tone-studio','tone-studio.html','Tone studio','Build a tone on your own rig','tone','amp pedals settings presets sound'],
      ['gear','gear-library.html','Gear','Your guitars, amps and pedals',null,'guitars amps pedals strings'],
      ['my-sound','identity.html','My sound','The tone you are after, in words','identity','influences players identity tone']]}
  ];
  // what a player would want after each tool: [tool id, why]
  var NEXT={
    fretboard:[['scales','Put the notes into shapes'],['triads','Find the same notes as chords']],
    scales:[['licks','Turn a shape into phrases'],['target-tones','Use a shape over a chord change'],['metronome','Bring a clean shape up to speed']],
    triads:[['chord-lab','Name a chord you found by accident'],['target-tones','Aim for the same notes in a solo']],
    'chord-lab':[['circle','See which keys the chord belongs to'],['triads','Break it into small shapes']],
    circle:[['target-tones','Solo over a chord change'],['triads','Play the chords in small shapes']],
    ear:[['intervals','Find a song for the one you keep missing'],['transcribe','Check your ear against a recording']],
    intervals:[['fretboard','Find the notes on the neck'],['transcribe','Pick them out of a real recording']],
    transcribe:[['licks','Drill the phrases you keep'],['repertoire','Work through the whole song']],
    drills:[['metronome','Go faster only when it is clean'],['bends','Check your bends for pitch']],
    bends:[['licks','Put the bend into a phrase'],['drills','More work for the same fingers']],
    'target-tones':[['circle','Write a progression of your own'],['transcribe','Record a solo and see where you landed']],
    licks:[['transcribe','Lift a new phrase from a recording'],['target-tones','Fit a phrase to a chord change']],
    repertoire:[['transcribe','Work out a part from the recording'],['tone-studio','Dial in the sound for it'],['recital','See what is ready to play for someone']],
    recital:[['repertoire','Get the next song ready']],
    resources:[['repertoire','Put a song from here on your list']],
    'tone-studio':[['my-sound','Say what you are aiming for'],['gear','Add an amp or a pedal']],
    gear:[['tone-studio','Hook it up and find a tone']],
    'my-sound':[['tone-studio','Build that tone from your own gear'],['repertoire','Learn a song by one of these players']]
  };
  var page=location.pathname.split('/').pop()||'index.html';
  var root=document.documentElement;
  var area=null,here=null,byId={};
  AREAS.forEach(function(a){ a.tools.forEach(function(t){ byId[t[0]]=t; if(t[1]===page){ area=a; here=t; } }); });
  function nameOf(file){
    var hit=PLACES.filter(function(p){ return p[0]===file; })[0]; if(hit)return hit[1];
    for(var id in byId)if(byId[id][1]===file)return byId[id][2];
    return '';
  }
  function current(file){ return file===page?' aria-current="page"':''; }

  // the mark: a lit lantern (BRAND.md)
  var MARK='<svg viewBox="10 2 28 43" aria-hidden="true"><path fill="var(--bg)" fill-opacity=".75" d="M15.6 18.5c-2 3.6-3 7.2-3 10.7 0 3.7 1.3 7 3.9 10.1h15c2.6-3.1 3.9-6.4 3.9-10.1 0-3.5-1-7.1-3-10.7Z"/><path fill="none" stroke="currentColor" stroke-width="2.3" d="M17.3 14v-2.9a6.7 6.7 0 0 1 13.4 0V14M15.6 18.5c-2 3.6-3 7.2-3 10.7 0 3.7 1.3 7 3.9 10.1M32.4 18.5c2 3.6 3 7.2 3 10.7 0 3.7-1.3 7-3.9 10.1"/><path fill="currentColor" d="M17.3 12.8h13.4c.6 0 1.1.3 1.4.8.9 1.5 1.9 2.9 3.2 4.2.6.6.2 1.7-.7 1.7H13.4c-.9 0-1.3-1.1-.7-1.7 1.3-1.3 2.3-2.7 3.2-4.2.3-.5.8-.8 1.4-.8Z"/><rect x="12.2" y="37.4" width="23.6" height="6.8" rx="2" fill="currentColor"/><path class="flame" d="M25 21.3c.2 3 4 5.2 4 9.1a5 5 0 0 1-10 0c0-2.1 1-3.6 2.4-5 1.4-1.3 2.8-2.4 3.6-4.1Z"/></svg>';
  var IC={
    sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.900 4.900l1.400 1.400M17.700 17.700l1.400 1.400M2 12h2M20 12h2M4.900 19.100l1.400-1.400M17.700 6.300l1.400-1.400"/>',
    moon:'<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
    stage:'<path d="M9 2h6l2 6H7l2-6Z"/><path d="M8.500 8 5 21h14L15.500 8"/>',
    set:'<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.600"/><circle cx="8" cy="17" r="2.600"/>',
    on:'<path d="M11 5 6 9H2v6h4l5 4V5Z"/><path d="M15.500 8.500a5 5 0 0 1 0 7M18.400 5.600a9 9 0 0 1 0 12.800"/>',
    off:'<path d="M11 5 6 9H2v6h4l5 4V5Z"/><path d="m22 9-6 6M16 9l6 6"/>',
    find:'<circle cx="10.500" cy="10.500" r="6.500"/><path d="m15.500 15.500 5 5"/>',
    down:'<path d="m7 10 5 5 5-5"/>',
    chat:'<path d="M12 4c5 0 8.6 3 8.6 7.200S17 18.400 12 18.400c-.9 0-1.800-.1-2.600-.3L5 20.600l.9-4C4.300 15.300 3.400 13.400 3.400 11.200 3.400 7 7 4 12 4Z"/>',
    x:'<path d="M5 5l14 14M19 5 5 19"/>'
  };
  function svg(n){ return '<svg viewBox="0 0 24 24" aria-hidden="true">'+IC[n]+'</svg>'; }
  function store(k,v){ try{ localStorage.setItem(k,v); }catch(e){} }

  function headTags(){
    function add(rel,href,type){ if(document.querySelector('link[rel="'+rel+'"]'))return; var l=document.createElement('link'); l.rel=rel; l.href=href; if(type)l.type=type; document.head.appendChild(l); }
    add('icon','/woodshed-mark.svg','image/svg+xml');
    add('manifest','/manifest.webmanifest');
    if('serviceWorker' in navigator && (location.protocol==='https:'||/^(localhost|127\.0\.0\.1)$/.test(location.hostname))){
      // Vite serves live edits, so a caching worker would show stale pages: production only.
      try{
        if(document.querySelector('script[src*="@vite/client"]')) navigator.serviceWorker.getRegistrations().then(function(rs){ rs.forEach(function(r){ r.unregister(); }); }).catch(function(){});
        else navigator.serviceWorker.register('/sw.js').catch(function(){});
      }catch(e){}
    }
  }

  // ---- lighting: day, night, stage (stage always rides on dark) ----
  function lighting(){ return root.classList.contains('stage')?'stage':root.classList.contains('dark')?'night':'day'; }
  function setLighting(l){
    root.classList.toggle('dark',l!=='day'); root.classList.toggle('stage',l==='stage');
    store('theme',l==='day'?'light':'dark'); store('stageMode',l==='stage'?'1':'0');
    syncLamp(); document.dispatchEvent(new CustomEvent('lighting',{detail:l}));
  }
  function syncLamp(){ var l=lighting(); document.querySelectorAll('.lamp button').forEach(function(b){ b.setAttribute('aria-pressed',String(b.dataset.lamp===l)); }); }
  try{
    if(localStorage.getItem('stageMode')==='1'&&root.classList.contains('dark'))root.classList.add('stage');
    // keep room for what will stand beside the page, so nothing moves when it arrives
    if(localStorage.getItem('coachOpen')&&page!=='coach.html')root.classList.add('with-coach');
    if(localStorage.getItem('wscPracticeSession')&&page!=='session.html'&&page!=='index.html')root.classList.add('with-bar');
  }catch(e){}

  // ---- header ----
  var header=null,pop=null;
  function build(){
    if(document.querySelector('.site-header'))return;
    function link(file,cls){ return '<a class="hdr-btn'+(cls||'')+'" href="'+file+'"'+current(file)+'>'+nameOf(file)+'</a>'; }
    // tuner and metronome are needed from everywhere, so they stand on their own
    var menus=AREAS.filter(function(a){ return a.id!=='time'; }).map(function(a){
      return '<button type="button" class="hdr-btn hdr-area" popovertarget="menu-'+a.id+'"'+(a===area?' data-here':'')+'>'+a.name+(a===area?' <b>'+here[2]+'</b>':'')+svg('down')+'</button>'
        +'<div class="hdr-menu" id="menu-'+a.id+'" popover>'+a.tools.map(function(t){ return '<a href="'+t[1]+'"'+current(t[1])+'><b>'+t[2]+'</b><span>'+t[3]+'</span></a>'; }).join('')+'</div>';
    }).join('');
    // the Instructor opens beside the page; on its own page there is nothing to open
    var chat=svg('chat')+'<span>Instructor</span>';
    header=document.createElement('header'); header.className='site-header';
    header.innerHTML='<a class="hdr-home" href="index.html" aria-label="The Woodshed, home">'+MARK+'<span>The Woodshed</span></a>'
      +'<nav class="hdr-nav" aria-label="Main">'+link('session.html')+link('dashboard.html')+menus+'</nav>'
      +'<button type="button" class="hdr-btn hdr-now" data-wall aria-haspopup="dialog" aria-label="'+nameOf(page)+'. All pages"><span>'+nameOf(page)+'</span>'+svg('down')+'</button>'
      +'<span class="hdr-gap"></span>'
      +'<div class="hdr-actions">'+link('tuner.html',' hdr-quick')+link('metronome.html',' hdr-quick')
      +'<button type="button" class="hdr-btn hdr-find" data-wall aria-haspopup="dialog" aria-label="Find a tool" aria-keyshortcuts="/" title="Find a tool, or press /">'+svg('find')+'<kbd>/</kbd></button>'
      +'<button type="button" class="hdr-btn icon hdr-set" popovertarget="setpop" aria-label="Lighting and sound settings" title="Lighting and sound">'+svg('set')+'</button></div>'
      +(page==='coach.html'?'<a class="hdr-btn hdr-coach" href="coach.html" aria-label="Instructor" aria-current="page">'+chat+'</a>'
        :'<button type="button" class="hdr-btn hdr-coach" aria-label="Instructor" aria-expanded="false">'+chat+'</button>');
    // a menu hangs under its own button
    header.querySelectorAll('.hdr-menu').forEach(function(m){ m.addEventListener('beforetoggle',function(e){
      if(e.newState==='open')m.style.left=header.querySelector('[popovertarget="'+m.id+'"]').getBoundingClientRect().left+'px'; }); });
    pop=document.createElement('div'); pop.id='setpop'; pop.className='setpop'; pop.setAttribute('popover','');
    pop.innerHTML='<h2>Lighting</h2><div class="lamp" role="group" aria-label="Lighting">'
      +[['day','Day'],['night','Night'],['stage','Stage']].map(function(l){ return '<button type="button" data-lamp="'+l[0]+'"><i></i>'+l[1]+'</button>'; }).join('')+'</div>'
      +'<label class="set-row" data-slot="voice" hidden><span>Instrument voice</span></label>'
      +'<label class="set-row" data-slot="mic" hidden><span>Microphone</span></label>';
    document.body.insertBefore(header,document.body.firstChild); document.body.appendChild(pop);
    // .ink (ui.css) lifts an engraved portrait off its paper and draws it in the page's ink
    document.body.insertAdjacentHTML('beforeend','<svg class="sr" aria-hidden="true"><filter id="ink" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB"><feColorMatrix values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -.7 -1.4 -.25 1.55 0"/><feComponentTransfer result="lines"><feFuncA type="linear" slope="1.25"/></feComponentTransfer><feGaussianBlur stdDeviation="4" result="solid"/><feComposite in="lines" in2="solid" operator="arithmetic" k2="1" k3="-.75" result="drawn"/><feFlood style="flood-color:var(--ink)"/><feComposite operator="in" in2="drawn"/></filter><filter id="ink-small" x="0" y="0" width="1" height="1" color-interpolation-filters="sRGB"><feColorMatrix values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 -.9 -1.8 -.3 2.2 0" result="drawn"/><feFlood style="flood-color:var(--ink)"/><feComposite operator="in" in2="drawn"/></filter></svg>');
    var over=function(){ header.classList.toggle('over',scrollY>8); };
    addEventListener('scroll',over,{passive:true}); over();
    pop.querySelectorAll('.lamp button').forEach(function(b){ b.addEventListener('click',function(){ setLighting(b.dataset.lamp); }); });
    header.querySelectorAll('[data-wall]').forEach(function(b){ b.addEventListener('click',openWall); });
    var coach=header.querySelector('button.hdr-coach');
    if(coach)coach.addEventListener('click',function(){ if(window.WoodshedCoach)WoodshedCoach.toggle(); });
    syncLamp(); adopt();
  }
  // audio.js adds a voice picker to the page; it lives in settings, with mute beside it
  function adopt(){
    var v=document.getElementById('voicePick'),slot=pop&&pop.querySelector('[data-slot=voice]');
    if(v&&slot&&v.parentNode!==slot){ v.hidden=false; slot.appendChild(v); slot.hidden=false; }
    if(typeof getMuted!=='function'||!header||header.querySelector('.hdr-mute'))return;
    var b=document.createElement('button'); b.type='button'; b.className='hdr-btn icon hdr-mute';
    function sync(){ var m=getMuted(); b.innerHTML=svg(m?'off':'on'); b.setAttribute('aria-pressed',String(m)); b.title=m?'Sound is off':'Sound is on'; b.setAttribute('aria-label',m?'Turn sound on':'Turn sound off'); }
    b.addEventListener('click',function(){ setMuted(!getMuted()); sync(); }); sync();
    header.querySelector('.hdr-actions').insertBefore(b,header.querySelector('.hdr-set'));
  }

  // ---- the wall ----
  var wall=null;
  function loadSleeves(cb){
    if(window.WoodshedSleeves)return cb();
    var s=document.createElement('script'); s.src='sleeves.js'; s.onload=cb; document.head.appendChild(s);
  }
  // every tool under its area, with what it is for. mark(tool) may add a word at the end of a row.
  function index(areas,mark){
    return areas.map(function(a){ return '<section><h3>'+a.name+'</h3><ul>'+a.tools.map(function(t){
      return '<li><a data-area="'+a.id+'" href="'+t[1]+'"'+current(t[1])+'><i class="sleeve">'+WoodshedSleeves.art(t[0])+'</i><span><b>'+t[2]+'</b>'+t[3]+'</span>'+(mark?mark(t):'')+'</a></li>'; }).join('')+'</ul></section>'; }).join('');
  }
  window.WoodshedNav={areas:AREAS,nameOf:nameOf,index:index};
  function openWall(){
    loadSleeves(function(){
      if(!wall){
        wall=document.createElement('dialog'); wall.className='wall'; wall.setAttribute('aria-label','All pages');
        wall.innerHTML='<div class="wall-top"><input type="search" placeholder="Find a tool" aria-label="Find a tool" autocomplete="off" spellcheck="false"><button type="button" class="wall-x" aria-label="Close">'+svg('x')+'</button></div><div class="wall-body" tabindex="-1" autofocus></div>';
        document.body.appendChild(wall);
        var q=wall.querySelector('input');
        q.addEventListener('input',function(){ fill(q.value); });
        q.addEventListener('keydown',function(e){ if(e.key==='Enter'){ var a=wall.querySelector('.wall-body a'); if(a&&q.value.trim())location.href=a.href; } });
        wall.addEventListener('click',function(e){ if(e.target.closest('[data-settings]')){ wall.close(); pop.showPopover(); } });
        wall.querySelector('.wall-x').addEventListener('click',function(){ wall.close(); });
      }
      wall.querySelector('input').value=''; fill(''); wall.showModal(); wall.scrollTop=0;
      // on a touch screen the keyboard would cover the list, so wait until the box is tapped
      if(matchMedia('(hover:hover)').matches)wall.querySelector('input').focus({preventScroll:true});
    });
  }
  function fill(text){
    var q=text.trim().toLowerCase();
    var settings='';
    function hit(s){ return !q||s.toLowerCase().indexOf(q)>=0; }
    if(q&&'settings lighting dark light day night stage theme voice sound mute'.indexOf(q)>=0&&q.length>2)settings='<button type="button" class="btn" data-settings>Lighting and sound settings</button>';
    var lead=PLACES.filter(function(p){ return hit(p[1]); }).map(function(p){ return '<a href="'+p[0]+'"'+current(p[0])+'>'+p[1]+'</a>'; }).join('');
    var body=index(AREAS.map(function(a){ return {id:a.id,name:a.name,tools:a.tools.filter(function(t){ return hit(t[2]+' '+t[3]+' '+a.name+' '+t[5]); })}; }).filter(function(a){ return a.tools.length; }));
    wall.querySelector('.wall-body').innerHTML=settings+(lead?'<nav class="wall-lead" aria-label="Main pages">'+lead+'</nav>':'')+(body?'<nav class="tool-index" aria-label="Tools">'+body+'</nav>':lead||settings?'':'<p class="wall-none">No tool matches that. Try “chords”, “time” or “song”.</p>');
  }
  document.addEventListener('keydown',function(e){
    if(e.key!=='/'||e.metaKey||e.ctrlKey||e.altKey||(wall&&wall.open))return;
    if(e.target.closest&&e.target.closest('input,textarea,select,[contenteditable]'))return;
    e.preventDefault(); openWall();
  });

  // ---- keys for a hand that is holding a guitar ----
  // Space presses the page's main button, 1 to 9 the answers in the order they stand.
  document.addEventListener('keydown',function(e){
    if(e.defaultPrevented||e.metaKey||e.ctrlKey||e.altKey||e.repeat)return;
    var t=e.target.closest?e.target:document.body;
    if(t.closest('input:not([type=checkbox]):not([type=range]),select,textarea,[contenteditable],dialog,[popover],.coach')||document.querySelector('dialog[open],[popover]:popover-open'))return;
    function live(b){ return b&&!b.disabled&&b.offsetParent; }
    if(e.key===' '){
      if(t.closest('button,a,summary,[role=button],input'))return;
      var go=[].slice.call(document.querySelectorAll('.field .go,[data-main]')).filter(live)[0];
      if(go){ e.preventDefault(); go.click(); }
    }else if(/^[1-9]$/.test(e.key)){
      var answers=[].slice.call(document.querySelectorAll('.answers button')).filter(live), b=answers.some(function(x){ return /^\d$/.test(x.dataset.o||''); })?answers.filter(function(x){ return x.dataset.o===e.key; })[0]:answers[e.key-1];
      if(b){ e.preventDefault(); b.click(); }
    }
  });

  // ---- the one question before something is deleted: WoodshedAsk(question,note,yes) → promise of true or false ----
  window.WoodshedAsk=function(question,note,yes){
    var d=document.createElement('dialog'); d.className='sure'; d.setAttribute('aria-label',question);
    d.innerHTML='<h2></h2><p class="note"></p><form method="dialog" class="row"><button class="btn" value="">Keep it</button><button class="btn danger" value="yes"></button></form>';
    d.querySelector('h2').textContent=question; d.querySelector('p').textContent=note; d.querySelector('.danger').textContent=yes;
    document.body.appendChild(d); d.showModal();
    return new Promise(function(done){ d.addEventListener('close',function(){ done(d.returnValue==='yes'); d.remove(); }); });
  };

  // ---- where next: the last thing on a tool page ----
  function onward(){
    var next=here&&NEXT[here[0]],main=document.querySelector('main'); if(!next||!main)return;
    main.insertAdjacentHTML('beforeend','<nav class="onward" aria-labelledby="onward-h"><h2 id="onward-h">Where next</h2><div>'+next.map(function(n){ var t=byId[n[0]];
      return '<a href="'+t[1]+'"><b>'+t[2]+'</b><span>'+n[1]+'</span></a>'; }).join('')+'</div></nav>');
  }

  // ---- shared scripts every page gets ----
  function inject(){
    if(!window.WoodshedMic&&!document.querySelector('script[data-mic]')){ var m=document.createElement('script'); m.src='mic.js'; m.setAttribute('data-mic',''); document.head.appendChild(m); }
    // in this order: each uses the one before (async=false keeps it)
    [function(s){ s.src='markdown.js'; },function(s){ s.src='practice.js'; },function(s){ s.src='coach.js'; }].forEach(function(name){
      var s=document.createElement('script'); name(s); s.async=false; document.head.appendChild(s); });
  }

  // ---- collapsible sections ----
  // An element with data-collapse="<key>" toggles the ids in data-collapse-target
  // (comma-separated). Collapsed keys persist per page in localStorage 'collapsedSections'.
  function wireCollapse(){
    var all; try{ all=JSON.parse(localStorage.getItem('collapsedSections')||'{}'); }catch(e){ all={}; }
    var mine=all[page]=all[page]||{};
    document.querySelectorAll('[data-collapse]').forEach(function(h){
      if(h.dataset.collapseWired)return; h.dataset.collapseWired='1';
      var key=h.dataset.collapse;
      var targets=(h.dataset.collapseTarget||'').split(',').map(function(id){ return document.getElementById(id.trim()); }).filter(Boolean);
      if(!targets.length)return;
      h.classList.add('collapse'); h.setAttribute('role','button'); h.tabIndex=0;
      function apply(shut){ targets.forEach(function(t){ t.style.display=shut?'none':''; }); h.setAttribute('aria-expanded',String(!shut)); }
      function toggle(){ var shut=h.getAttribute('aria-expanded')!=='false'; apply(shut); if(shut)mine[key]=1; else delete mine[key]; store('collapsedSections',JSON.stringify(all)); }
      h.addEventListener('click',function(e){ if(!e.target.closest('a,button,select,input'))toggle(); });
      h.addEventListener('keydown',function(e){ if((e.key==='Enter'||e.key===' ')&&e.target===h){ e.preventDefault(); toggle(); } });
      apply(!!mine[key]);
    });
  }
  window.WoodshedCollapse={wire:wireCollapse};

  function init(){ headTags(); build(); onward(); inject(); wireCollapse(); document.addEventListener('DOMContentLoaded',function(){ adopt(); wireCollapse(); }); }
  if(document.body) init(); else document.addEventListener('DOMContentLoaded',init);
})();
