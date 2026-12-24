/* Sleeve art: one flat record cover per tool, drawn from what the tool does.
   Classic script. Loaded by header.js when the tool wall opens, and directly by
   the home page. Colours come from the finish the sleeve sits in:
     .f ink  .s spark  .t tint   (fills)      .fl .sl .tl  (strokes)
   Provides: WoodshedSleeves.art(id) → svg string on a 200×200 grid. */
(function(){
  var P=Math.PI;
  function pt(cx,cy,r,deg){ var a=(deg-90)*P/180; return (cx+r*Math.cos(a)).toFixed(1)+' '+(cy+r*Math.sin(a)).toFixed(1); }
  function line(a,b,cls,w){ a=a.split(' '); b=b.split(' '); return '<line x1="'+a[0]+'" y1="'+a[1]+'" x2="'+b[0]+'" y2="'+b[1]+'" class="'+cls+'" stroke-width="'+w+'"/>'; }
  function dot(x,y,r,cls){ return '<circle cx="'+x+'" cy="'+y+'" r="'+r+'" class="'+cls+'"/>'; }
  function bar(x,y,w,h,cls,rx){ return '<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" rx="'+(rx||0)+'" class="'+cls+'"/>'; }
  function each(n,fn){ var s=''; for(var i=0;i<n;i++)s+=fn(i); return s; }
  function wedge(cx,cy,r0,r1,a0,a1,cls){
    var big=(a1-a0)>180?1:0;
    return '<path class="'+cls+'" d="M'+pt(cx,cy,r1,a0)+' A'+r1+' '+r1+' 0 '+big+' 1 '+pt(cx,cy,r1,a1)+' L'+pt(cx,cy,r0,a1)+' A'+r0+' '+r0+' 0 '+big+' 0 '+pt(cx,cy,r0,a0)+'Z"/>';
  }
  function strings(y0,gap){ return each(6,function(i){ return bar(0,y0+i*gap-(1+i*.5)/2,200,1+i*.5,'f'); }); }

  var ART={
    tuner:function(){ return each(13,function(i){ var a=-60+i*10; return line(pt(100,214,96,a),pt(100,214,150,a),'fl',a===0?0:3.4); })
      +'<path class="s" d="M94 214 98.500 58h3L106 214Z"/>'+dot(100,200,17,'f'); },
    metronome:function(){ return '<path class="t" d="M78 62h44l44 138H34Z"/>'
      +each(4,function(i){ return line(pt(100,206,0,0),pt(100,206,146,-34+i*13),'fl',2.4); })
      +line(pt(100,206,0,0),pt(100,206,152,22),'sl',7)+'<g transform="rotate(22 100 206)">'+bar(86,96,28,24,'s',2)+'</g>'; },
    ear:function(){ return each(6,function(i){ return '<circle cx="0" cy="200" r="'+(30+i*23)+'" class="fl" stroke-width="'+(12-i*1.600)+'"/>'; })+dot(0,200,17,'f')+dot(103,97,17,'s'); },
    intervals:function(){ return each(13,function(i){ return bar(18+i*13.500,122,i%12?2:4,i%12?18:34,'f'); })+dot(45,104,24,'f')+dot(139,104,24,'s'); },
    transcribe:function(){ var b=[[10,96,52],[40,112,30],[74,84,44],[66,128,70],[122,100,34],[20,144,38],[106,160,58],[150,116,50],[142,144,28],[36,176,62],[164,84,36],[120,182,40]];
      return b.map(function(r,i){ return bar(r[0],r[1],r[2],11,i===6?'s':'f',0); }).join(''); },
    fretboard:function(){ return each(6,function(i){ return bar(0,84+i*20,200,1.400+i*.9,'f'); })+[22,88,148].map(function(x){return bar(x,84,3,108,'f');}).join('')+dot(119,145,22,'s'); },
    scales:function(){ var o='',p=[[0,3],[0,2],[0,2],[0,2],[0,3],[0,3]];
      p.forEach(function(f,s){ f.forEach(function(x){ var root=(s===0&&x===0)||(s===3&&x===2)||(s===5&&x===0); o+=dot(38+x*42,190-s*20.500,8.600,root?'s':'f'); }); });
      return o; },
    triads:function(){ return '<path class="t" d="M42 172 100 82 160 148Z"/><path class="fl" stroke-width="5" d="M42 172 100 82 160 148Z"/>'+dot(42,172,19,'s')+dot(100,82,19,'f')+dot(160,148,19,'f'); },
    'chord-lab':function(){ return bar(48,76,104,8,'f')+each(6,function(i){return bar(48+i*20.200,76,2.600,124,'f');})+each(3,function(i){return bar(48,114+i*32,104,2.600,'f');})
      +dot(130,100,11,'f')+dot(89,131,11,'f')+dot(69,163,11,'s'); },
    circle:function(){ return each(12,function(i){ return wedge(100,142,36,74,i*30-14,i*30+14,i===0?'s':(i===1||i===11?'f':'t')); })+each(12,function(i){ return wedge(100,142,15,32,i*30-13,i*30+13,i===0||i===1||i===11?'f':'t'); }); },
    drills:function(){ return each(4,function(i){ return bar(20+i*42,78+i*26,34,130,i===2?'s':'f',17); }); },
    bends:function(){ return line('0 92','200 92','fl',2)+'<path class="sl" stroke-width="11" d="M0 178H58C104 178 96 92 140 92H200"/>'+each(4,function(i){return line('0 '+(118+i*20),'200 '+(118+i*20),'tl',2);}); },
    'target-tones':function(){ return [82,64,46].map(function(r,i){ return dot(128,148,r,i%2?'t':'f'); }).join('')+dot(128,148,13,'s'); },
    licks:function(){ return each(3,function(i){return bar(0,108+i*26,200,2,'f');})+'<path class="fl" stroke-width="5" d="M38 132Q96 62 164 104"/>'
      +[[38,160,'f'],[80,134,'f'],[122,147,'f'],[164,121,'s']].map(function(n){ return '<ellipse cx="'+n[0]+'" cy="'+n[1]+'" rx="16" ry="11.500" transform="rotate(-20 '+n[0]+' '+n[1]+')" class="'+n[2]+'"/>'; }).join(''); },
    repertoire:function(){ return dot(128,150,96,'f')+[84,72,60,48].map(function(r){return '<circle cx="128" cy="150" r="'+r+'" class="tl" stroke-width="1.400"/>';}).join('')+dot(128,150,32,'s')+dot(128,150,5,'f'); },
    'tone-studio':function(){ return [[46,140,-120],[100,140,30],[154,140,-50]].map(function(k,i){ return dot(k[0],k[1],23,i===1?'s':'f')+line(pt(k[0],k[1],6,k[2]),pt(k[0],k[1],21,k[2]),i===1?'fl':'tl',5)
      +each(11,function(j){return line(pt(k[0],k[1],27,-140+j*28),pt(k[0],k[1],32,-140+j*28),'fl',1.800);}); }).join(''); },
    gear:function(){ return '<g transform="rotate(38 100 130)"><path class="f" d="M100 92c20 0 34 14 32 32-1 9-7 13-7 21 0 10 13 15 13 34 0 24-18 38-38 38s-38-14-38-38c0-19 13-24 13-34 0-8-6-12-7-21-2-18 12-32 32-32Z"/>'+bar(94,-20,12,150,'f')+bar(84,150,32,7,'t')+bar(84,176,32,7,'s')+bar(96.500,-20,1.200,205,'t')+bar(102,-20,1.200,205,'t')+'</g>'; },
    'my-sound':function(){ var h=[18,34,58,30,72,96,64,110,80,48,88,56,28,44,16]; return h.map(function(v,i){ return bar(14+i*11.800,140-v/2,7,v,i===7?'s':'f',3.500); }).join(''); },
    resources:function(){ return bar(24,92,24,108,'f')+bar(52,78,16,122,'t')+bar(72,104,30,96,'f')+bar(106,86,18,114,'s')+'<g transform="rotate(14 150 200)">'+bar(138,84,24,116,'f')+'</g>'; },
    progress:function(){ return [34,52,44,70,86,112].map(function(v,i){ return bar(16+i*29,200-v,23,v,i===5?'s':'f'); }).join(''); },
    recital:function(){ return '<path class="t" d="M112 60h20l62 140H34Z"/><ellipse cx="114" cy="186" rx="66" ry="17" class="f"/>'+dot(114,150,20,'s')+bar(111,168,6,20,'s'); }
  };
  window.WoodshedSleeves={ art:function(id){ return '<svg viewBox="0 0 200 200" preserveAspectRatio="xMidYMax slice" aria-hidden="true">'+(ART[id]?ART[id]():'')+'</svg>'; }, strings:strings };
})();
