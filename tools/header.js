/* Shared navigation: the header on every page and the full-screen wall of tools.
   Classic script; load with `defer` after theme.css. Also wires lighting, the
   instrument-voice and microphone settings, mute, the installable-app plumbing and
   opt-in collapsible sections, and injects mic.js + coach.js.
   The inline script in each <head> applies the saved lighting before first paint. */
(function(){
  // ---- the catalogue: every page, grouped by what you are working on ----
  // [id, file, name, what it does, stats key (null = records nothing)]
  var AREAS=[
    {id:'time',name:'Tune and time',tools:[
      ['tuner','tuner.html','Tuner','Tune by ear or by eye, any tuning','tuner'],
      ['metronome','metronome.html','Metronome','Click, speed gate and timing check','metronome']]},
    {id:'neck',name:'The neck',tools:[
      ['fretboard','fretboard-trainer.html','Fretboard','Name and find every note','fretboard-trainer'],
      ['scales','scale-trainer.html','Scales','Shapes, positions and how they connect','scale-trainer'],
      ['triads','triad-trainer.html','Triads','Three-note chords on every string set','triad-trainer'],
      ['chord-lab','chord-lab.html','Chord lab','Fret or strum a chord and get its name','chord-lab'],
      ['circle','circle-of-fifths.html','Circle of fifths','Keys, chords and progressions','circle-of-fifths']]},
    {id:'ear',name:'Ear',tools:[
      ['ear','ear-trainer.html','Ear trainer','Intervals, chords and degrees by ear','ear-trainer'],
      ['intervals','intervals-reference.html','Intervals','All twelve, with songs you know',null],
      ['transcribe','transcribe.html','Transcribe','Turn a recording into notes and tab','transcribe']]},
    {id:'hands',name:'Hands and phrasing',tools:[
      ['drills','technique-drills.html','Drills','Technique exercises with instructions','technique-drills'],
      ['bends','bend-lab.html','Bends','See whether a bend lands in tune','bend-lab'],
      ['target-tones','target-tone-trainer.html','Target tones','Land on the notes of each chord','target-tone'],
      ['licks','licks.html','Licks','Phrases you are learning','licks']]},
    {id:'songs',name:'Songs and sound',tools:[
      ['repertoire','repertoire.html','Repertoire','Songs you are learning',null],
      ['tone-studio','tone-studio.html','Tone studio','Build a sound from your own gear','tone'],
      ['gear','gear-library.html','Gear','Guitars, amps and pedals',null],
      ['my-sound','identity.html','My sound','The tone you are chasing','identity'],
      ['resources','resource-library.html','Resources','Courses, tabs and backing tracks',null]]},
    {id:'progress',name:'Progress',tools:[
      ['progress','dashboard.html','Progress','What improved, and by how much',null],
      ['recital','recital.html','Recital','A page of your best work to share',null]]}
  ];
  var TODAY=[['','index.html','Home'],['','session.html','Session'],['','coach.html','Instructor']];
  var page=location.pathname.split('/').pop()||'index.html';
  var root=document.documentElement;
  var area=null,here=null;
  AREAS.forEach(function(a){ a.tools.forEach(function(t){ if(t[1]===page){ area=a; here=t; } }); });

  window.WoodshedNav={areas:AREAS,page:page};

  var PICK='<svg viewBox="0 0 46 52" aria-hidden="true"><path fill-rule="evenodd" d="M23 51C17 51 3.500 34 1.500 22-.5 9 8 1 23 1s23.500 8 21.500 21C42.500 34 29 51 23 51ZM16 14v6h6v-6ZM24 14v6h6v-6ZM16 22v6h6v-6ZM24 22v6h6v-6Z"/></svg>';
  var IC={
    sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.900 4.900l1.400 1.400M17.700 17.700l1.400 1.400M2 12h2M20 12h2M4.900 19.100l1.400-1.400M17.700 6.300l1.400-1.400"/>',
    moon:'<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
    stage:'<path d="M9 2h6l2 6H7l2-6Z"/><path d="M8.500 8 5 21h14L15.500 8"/>',
    set:'<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.600"/><circle cx="8" cy="17" r="2.600"/>',
    on:'<path d="M11 5 6 9H2v6h4l5 4V5Z"/><path d="M15.500 8.500a5 5 0 0 1 0 7M18.400 5.600a9 9 0 0 1 0 12.800"/>',
    off:'<path d="M11 5 6 9H2v6h4l5 4V5Z"/><path d="m22 9-6 6M16 9l6 6"/>',
    wall:'<rect x="3" y="3" width="7.500" height="7.500"/><rect x="13.500" y="3" width="7.500" height="7.500"/><rect x="3" y="13.500" width="7.500" height="7.500"/><rect x="13.500" y="13.500" width="7.500" height="7.500"/>',
    x:'<path d="M5 5l14 14M19 5 5 19"/>'
  };
  function svg(n){ return '<svg viewBox="0 0 24 24" aria-hidden="true">'+IC[n]+'</svg>'; }
  function store(k,v){ try{ localStorage.setItem(k,v); }catch(e){} }

  function headTags(){
    function add(rel,href,type){ if(document.querySelector('link[rel="'+rel+'"]'))return; var l=document.createElement('link'); l.rel=rel; l.href=href; if(type)l.type=type; document.head.appendChild(l); }
    add('icon','../assets/pick-mark.svg','image/svg+xml');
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
  try{ if(localStorage.getItem('stageMode')==='1'&&root.classList.contains('dark'))root.classList.add('stage'); }catch(e){}

  // ---- header ----
  var header=null,pop=null;
  function build(){
    if(document.querySelector('.site-header'))return;
    var tabs=area?area.tools.map(function(t){ return '<a href="'+t[1]+'"'+(t===here?' aria-current="page"':'')+'>'+t[2]+'</a>'; })
      :TODAY.slice(0,page==='index.html'?2:3).map(function(t){ return '<a href="'+t[1]+'"'+(t[1]===page?' aria-current="page"':'')+'>'+t[2]+'</a>'; });
    var name=here?here[2]:(TODAY.filter(function(t){return t[1]===page;})[0]||TODAY[0])[2];
    header=document.createElement('header'); header.className='site-header';
    header.innerHTML='<a class="hdr-home" href="index.html" aria-label="The Woodshed, home">'+PICK+'<span>The Woodshed</span></a>'
      +'<nav class="hdr-tabs" aria-label="'+(area?area.name:'Today')+'">'+tabs.join('')+'</nav>'
      +'<button type="button" class="hdr-btn hdr-now" data-wall>'+svg('wall')+name+'</button>'
      +'<span class="hdr-gap"></span>'
      +'<div class="hdr-actions"><button type="button" class="hdr-btn hdr-wall hdr-wall-lg" data-wall>'+svg('wall')+'All tools <kbd>/</kbd></button>'
      +(area&&area.id==='time'?'':'<a class="hdr-btn hdr-quick" href="tuner.html">Tuner</a><a class="hdr-btn hdr-quick" href="metronome.html">Metronome</a>')
      +'<button type="button" class="hdr-btn icon hdr-set" popovertarget="setpop" aria-label="Lighting and sound settings" title="Lighting and sound">'+svg('set')+'</button></div>'
      +(page==='coach.html'||page==='session.html'?'':'<button type="button" class="hdr-btn hdr-coach" aria-label="Open the Instructor">'+PICK+'<span>Instructor</span></button>');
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
    var coach=header.querySelector('.hdr-coach');
    if(coach)coach.addEventListener('click',function(){ if(window.WoodshedCoach)WoodshedCoach.open(); });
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
  function sleeve(a,t,extra){
    return '<a class="sleeve" data-area="'+a.id+'" href="'+t[1]+'" title="'+t[3]+'">'+WoodshedSleeves.art(t[0])+'<b>'+t[2]+'</b>'+(extra||'')+'</a>';
  }
  window.WoodshedNav.sleeve=sleeve; window.WoodshedNav.loadSleeves=loadSleeves;
  function openWall(){
    loadSleeves(function(){
      if(!wall){
        wall=document.createElement('dialog'); wall.className='wall'; wall.setAttribute('aria-label','All tools');
        wall.innerHTML='<div class="wall-top"><input type="search" placeholder="Find a tool" aria-label="Find a tool" autocomplete="off" spellcheck="false"><button type="button" class="wall-x" aria-label="Close">'+svg('x')+'</button></div><div class="wall-body"></div>';
        document.body.appendChild(wall);
        var q=wall.querySelector('input');
        q.addEventListener('input',function(){ fill(q.value); });
        q.addEventListener('keydown',function(e){ if(e.key==='Enter'){ var a=wall.querySelector('.wall-body a'); if(a&&q.value.trim())location.href=a.href; } });
        wall.querySelector('.wall-x').addEventListener('click',function(){ wall.close(); });
      }
      wall.querySelector('input').value=''; fill(''); wall.showModal(); wall.querySelector('input').focus();
    });
  }
  function fill(text){
    var q=text.trim().toLowerCase();
    function hit(s){ return !q||s.toLowerCase().indexOf(q)>=0; }
    var lead=TODAY.filter(function(t){ return hit(t[2]); }).map(function(t){ return '<a data-area="today" href="'+t[1]+'">'+t[2]+'</a>'; }).join('');
    var body=AREAS.map(function(a){
      var ts=a.tools.filter(function(t){ return hit(t[2]+' '+t[3]+' '+a.name); });
      return ts.length?'<section class="wall-area"><h2>'+a.name+'</h2><div>'+ts.map(function(t){ return sleeve(a,t); }).join('')+'</div></section>':'';
    }).join('');
    wall.querySelector('.wall-body').innerHTML=(lead?'<nav class="wall-lead" aria-label="Today">'+lead+'</nav>':'')+(body||(lead?'':'<p class="wall-none">No tool matches that. Try “chords”, “time” or “song”.</p>'));
  }
  document.addEventListener('keydown',function(e){
    if(e.key!=='/'||e.metaKey||e.ctrlKey||e.altKey||(wall&&wall.open))return;
    if(e.target.closest&&e.target.closest('input,textarea,select,[contenteditable]'))return;
    e.preventDefault(); openWall();
  });

  // ---- shared scripts every page gets ----
  function inject(){
    if(!window.WoodshedMic&&!document.querySelector('script[data-mic]')){ var m=document.createElement('script'); m.src='mic.js'; m.setAttribute('data-mic',''); document.head.appendChild(m); }
    if(!window.__coachInit&&!document.querySelector('script[data-coach]')){ var s=document.createElement('script'); s.src='coach.js'; s.defer=true; s.setAttribute('data-coach',''); document.head.appendChild(s); }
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

  function init(){ headTags(); build(); inject(); wireCollapse(); document.addEventListener('DOMContentLoaded',function(){ adopt(); wireCollapse(); }); }
  if(document.body) init(); else document.addEventListener('DOMContentLoaded',init);
})();
