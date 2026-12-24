/* The Instructor's answers and briefings as HTML. Classic script; everything is escaped
   before any markup is added, and half-finished text (an answer still arriving) is fine.
     WoodshedMarkdown(text) → html
   Links to the app's own pages open in place, web links in a new tab, anything else is plain text. */
const WoodshedMarkdown=(function(){
  const esc=s=>String(s==null?'':s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  function link(words,url){
    if(/^https?:\/\//.test(url))return '<a href="'+url+'" target="_blank" rel="noopener">'+words+'</a>';
    const own=url.match(/^(?:\.{0,2}\/)*(?:tools\/)?([a-z0-9-]+\.html(?:[?#][^\s"]*)?)$/);
    return own?'<a href="'+own[1]+'">'+words+'</a>':words;
  }
  const strong=s=>s.replace(/\*\*([^*\n]+)\*\*/g,'<strong>$1</strong>').replace(/(^|[\s(])\*([^*\n]+)\*/g,'$1<em>$2</em>').replace(/(^|[\s(])_([^_\n]+)_(?![\w])/g,'$1<em>$2</em>');
  function inline(s){
    const kept=[], keep=h=>'\u0001'+(kept.push(h)-1)+'\u0001';
    s=s.replace(/`([^`\n]+)`/g,(_,c)=>keep('<code>'+c+'</code>'))
      .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g,(_,t,u)=>keep(link(strong(t),u)))
      .replace(/https?:\/\/[^\s<]+/g,u=>{ const end=(u.match(/(?:[.,;:!?)]|&quot;)+$/)||[''])[0]; u=u.slice(0,u.length-end.length); return keep(link(u,u))+end; });
    s=strong(s);
    while(/\u0001\d+\u0001/.test(s))s=s.replace(/\u0001(\d+)\u0001/g,(_,i)=>kept[i]);
    return s;
  }
  const cells=l=>l.trim().replace(/^\||\|$/g,'').split('|').map(c=>inline(c.trim()));
  const isRule=l=>l!=null&&/\|/.test(l)&&/-/.test(l)&&/^[\s|:-]+$/.test(l);
  function blocks(text){
    const lines=text.split('\n'); let html='',open=null,run=[];
    const close=()=>{ if(open==='p')html+='<p>'+run.join('<br>')+'</p>'; else if(open==='quote')html+='<blockquote>'+run.join('<br>')+'</blockquote>'; else if(open)html+='<'+open+'>'+run.map(x=>'<li>'+x+'</li>').join('')+'</'+open+'>'; open=null; run=[]; };
    const put=(kind,x)=>{ if(open!==kind){ close(); open=kind; } run.push(x); };
    for(let i=0;i<lines.length;i++){
      const l=lines[i]; let m;
      if(l.indexOf('|')>=0&&isRule(lines[i+1])){
        close(); const head=cells(l), rows=[]; i++;
        while(lines[i+1]&&lines[i+1].indexOf('|')>=0)rows.push(cells(lines[++i]));
        html+='<div class="md-table"><table><thead><tr>'+head.map(c=>'<th>'+c+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
      }
      else if(!l.trim()){ if(open==='p'||open==='quote')close(); }
      else if(m=l.match(/^\s*#{1,6}\s+(.*)$/)){ close(); html+='<p class="md-head">'+inline(m[1])+'</p>'; }
      else if(m=l.match(/^\s*(?:[-*•])\s+(.*)$/))put('ul',inline(m[1]));
      else if(m=l.match(/^\s*\d+[.)]\s+(.*)$/))put('ol',inline(m[1]));
      else if(m=l.match(/^\s*&gt;\s?(.*)$/))put('quote',inline(m[1]));
      else if(/^\s*(-{3,}|\*{3,})\s*$/.test(l))close();
      else if((open==='ul'||open==='ol')&&/^\s{2,}/.test(l))run[run.length-1]+='<br>'+inline(l.trim());
      else put('p',inline(l.trim()));
    }
    close(); return html;
  }
  return function(text){
    return esc(text).split(/^```/m).map((part,i)=>i%2?'<pre>'+part.replace(/^[^\n]*\n?/,'').replace(/\n$/,'')+'</pre>':blocks(part)).join('');
  };
})();
if(typeof window!=='undefined')window.WoodshedMarkdown=WoodshedMarkdown;
if(typeof module!=='undefined'&&module.exports)module.exports=WoodshedMarkdown;
