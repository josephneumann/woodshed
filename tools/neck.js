/* The neck: one fretboard renderer for every page.
   Classic script; load in <head> before the page's inline script. Draws only;
   pages keep their own music logic. Styles are .nk-* in ui.css.

   var n = Neck.make({from:0, to:12});        // frets shown; from:0 includes the nut
   svg.setAttribute('viewBox', n.viewBox);
   svg.innerHTML = n.board() + n.dot(s, f, {kind:'root', label:'A'});

   Strings are numbered as in theory.js: 0 = low E … 5 = high e. High e draws on top.
   Options: from, to, names (string letters, default true), nums (fret numbers,
   default true), width, gap (px between strings).
   n.x(f)  centre of fret f (f=0: the open-string column)   n.y(s)  a string's height
   n.edge(f,-1|1)  left or right edge of a fret's column
   n.dot(s,f,{kind,label,cls,r,attrs})  kind: root third fifth seventh tone good bad
                                        ask ghost; cls adds dim / ring / playing
   Neck.show(svg,n,f)  scroll a narrow screen so fret f is visible
   n.hits(attrsFn)  one transparent target per position; attrsFn(s,f) → attributes */
(function(){
  var NAMES=['E','A','D','G','B','e'];
  var INLAY={3:1,5:1,7:1,9:1,12:2,15:1,17:1,19:1,21:1,24:2};
  function esc(s){ return String(s).replace(/[&<>"]/g,function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); }

  function make(o){
    o=o||{};
    var from=o.from==null?0:o.from, to=o.to==null?15:o.to;
    var names=o.names!==false, nums=o.nums!==false, open=from===0;
    var W=o.width||1440, gap=o.gap||42, top=34, left=names?46:16, right=18;
    var openW=open?58:0, H=top+gap*5+(nums?58:34);
    // Real frets close up towards the bridge. Full scale-length spacing makes the high
    // frets unreadable, so this keeps half of the taper.
    var first=open?1:from, count=to-first+1, w=[],sum=0,i;
    for(i=0;i<count;i++){ var real=Math.pow(2,-i/12); w.push(.5+.5*real); sum+=w[i]; }
    var x0=left+openW, span=W-right-x0, wire=[x0];
    for(i=0;i<count;i++)wire.push(wire[i]+span*w[i]/sum);
    function x(f){ return f===0&&open?left+openW/2-4:(wire[f-first]+wire[f-first+1])/2; }
    function y(s){ return top+(5-s)*gap; }
    // left or right edge of a fret's column
    function edge(f,side){ return f===0&&open?(side<0?left-6:x0):wire[f-first+(side<0?0:1)]; }
    function n1(v){ return Math.round(v*10)/10; }

    function board(){
      var h='',f,s;
      for(f=first;f<=to;f++)if(INLAY[f]){
        var c=x(f), m=top+gap*2.5;
        h+=INLAY[f]===2?'<circle class="nk-inlay" cx="'+n1(c)+'" cy="'+n1(top+gap*1.5)+'" r="8"/><circle class="nk-inlay" cx="'+n1(c)+'" cy="'+n1(top+gap*3.5)+'" r="8"/>'
          :'<circle class="nk-inlay" cx="'+n1(c)+'" cy="'+n1(m)+'" r="8"/>';
      }
      for(i=open?1:0;i<wire.length;i++)h+='<line class="nk-fret" x1="'+n1(wire[i])+'" x2="'+n1(wire[i])+'" y1="'+(top-16)+'" y2="'+(top+gap*5+16)+'"/>';
      if(open)h+='<rect class="nk-nut" x="'+n1(x0-9)+'" y="'+(top-16)+'" width="9" height="'+(gap*5+32)+'"/>';
      for(s=0;s<6;s++)h+='<line class="nk-str" x1="'+(names?left-14:0)+'" x2="'+W+'" y1="'+y(s)+'" y2="'+y(s)+'" stroke-width="'+(1.4+(5-s)*.62)+'"/>';
      if(names)for(s=0;s<6;s++)h+='<text class="nk-name" x="17" y="'+y(s)+'">'+NAMES[s]+'</text>';
      if(nums)for(f=first;f<=to;f++)h+='<text class="nk-num" x="'+n1(x(f))+'" y="'+(top+gap*5+40)+'">'+f+'</text>';
      return h;
    }
    function dot(s,f,d){
      d=d||{};
      return '<g class="nk-dot '+(d.kind||'tone')+(d.cls?' '+d.cls:'')+'" '+(d.attrs||'')+'><circle cx="'+n1(x(f))+'" cy="'+y(s)+'" r="'+(d.r||17)+'"/>'
        +(d.label!=null&&d.label!==''?'<text x="'+n1(x(f))+'" y="'+(y(s)+.5)+'">'+esc(d.label)+'</text>':'')+'</g>';
    }
    function hits(fn){
      var h='',s,f;
      for(s=0;s<6;s++)for(f=from;f<=to;f++){
        var l=f===0?left-6:wire[f-first], r=f===0?x0-9:wire[f-first+1];
        h+='<rect class="nk-hit" x="'+n1(l)+'" y="'+(y(s)-gap/2)+'" width="'+n1(r-l)+'" height="'+gap+'" '+(fn?fn(s,f):'data-s="'+s+'" data-f="'+f+'"')+'/>';
      }
      return h;
    }
    return {viewBox:'0 0 '+W+' '+H,width:W,height:H,gap:gap,from:from,to:to,x:x,y:y,edge:edge,board:board,dot:dot,hits:hits};
  }
  // On a narrow screen the neck scrolls sideways: bring a fret into view
  function show(svg,neck,f){
    var box=svg.parentNode, over=box.scrollWidth-box.clientWidth;
    if(over>0)box.scrollLeft=neck.x(f)/neck.width*box.scrollWidth-box.clientWidth/2;
  }
  window.Neck={make:make,show:show};
})();
