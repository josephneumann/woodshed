/* What a stats or re-test key means, in words, and the page that opens on it.
   Classic script; load after theory.js.
     itemName('ear-trainer','iv:m6')  → 'Minor 6th by ear'
     itemLink('ear-trainer','iv:m6')  → 'ear-trainer.html?item=iv%3Am6'   (each tool reads ?item=)
   note is what the tool wrote beside the key, used where the key alone says nothing. */
const ITEM_PAGE={'target-tone':'target-tone-trainer','tone':'tone-studio'};
function itemLink(tool,key){ return (ITEM_PAGE[tool]||tool)+'.html?item='+encodeURIComponent(key); }
function itemName(tool,key,note){
  const nice=s=>String(s).replace(/([A-G])#/g,'$1\u266f').replace(/([A-G])b(?![a-z])/g,'$1\u266d').replace(/(^|[^a-z])b(?=\d)/gi,'$1\u266d').replace(/#(?=\d)/g,'\u266f');
  const cap=s=>s.charAt(0).toUpperCase()+s.slice(1);
  const scale=id=>(SCALE_DEFS[id]||{name:id}).name, CHORD={maj:'Major',min:'Minor',dim:'Diminished',aug:'Augmented'};
  const [a,b,c]=String(key).split(':'); let m;
  if(tool==='ear-trainer'){
    if(a==='iv')return cap(INTERVAL_LONG[b]||b)+' by ear';
    if(a==='ch')return nice(CHORD[b]||b)+' chord by ear';
    if(a==='deg')return nice(b)+' in a key, by ear';
  }
  if(tool==='fretboard-trainer')return nice(key)+' on the neck';
  if(tool==='metronome'&&a==='tempo')return 'Clean at '+b+' bpm';
  if(tool==='metronome'&&a==='groove')return 'Playing in time';
  if(tool==='triad-trainer'&&b)return (CHORD[a.split(' ').pop()]||nice(a))+' triad, '+b.toLowerCase();
  if(tool==='scale-trainer'){
    if(a==='shape')return scale(b)+', shape '+c;
    if(a==='join')return scale(b)+', shape '+String(c).replace('-',' into ');
    if(a==='jump')return scale(b)+', jumping from a root';
    if(a==='roots')return b==='home'?'Finding every root':'Finding the relative root';
    if(/^\d+$/.test(b)&&c!=null)return nice(NOTES[+b])+' '+scale(a).toLowerCase()+((m=/(?:box|shape) (\d)/.exec(note||''))?', shape '+m[1]:'');
    if(b)return 'The '+nice(b)+' in '+scale(a).toLowerCase();
  }
  return nice(note||key);
}
