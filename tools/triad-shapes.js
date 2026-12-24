/* The three close shapes of a triad on three neighbouring strings, each one a hand can
   play: no more than four frets from its lowest to its highest. Classic script; load
   after theory.js.
     triadShapes(0,[0,4,7],[3,4,5]) → [{inv:0|1|2, notes:[{str,fret,iv} low to high]}], up the neck */
const TRIAD_ORDER=[[0,1,2],[1,2,0],[2,0,1]], TRIAD_SPAN=4, TRIAD_TOP=15;
function triadShapes(rootPc,ints,strings){
  return TRIAD_ORDER.map((order,inv)=>{
    for(let low=0;low<=TRIAD_TOP;low++){
      if(pcAt(strings[0],low)!==(rootPc+ints[order[0]])%12)continue;
      const notes=[{str:strings[0],fret:low,iv:ints[order[0]]}];
      let midi=midiAt(strings[0],low);
      for(let i=1;i<3;i++){                       // the next chord tone up from the last note
        do midi++; while(midi%12!==(rootPc+ints[order[i]])%12);
        notes.push({str:strings[i],fret:midi-OPEN_MIDI[strings[i]],iv:ints[order[i]]});
      }
      const f=notes.map(n=>n.fret), span=Math.max(...f)-Math.min(...f);
      if(Math.min(...f)>=0&&Math.max(...f)<=TRIAD_TOP&&span<=TRIAD_SPAN)return {inv,notes};
    }
  }).sort((a,b)=>Math.min(...a.notes.map(n=>n.fret))-Math.min(...b.notes.map(n=>n.fret)));
}
