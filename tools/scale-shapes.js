/* Scale positions ("boxes"), relative keys and diatonic arpeggios for the fretboard.
   Pure logic, no DOM. Classic script: load after theory.js (uses OPEN_MIDI/OPEN_SEMI).

   Every scale here is built on the same five pentatonic boxes. A box is two notes per
   string, so it is a run of twelve consecutive pentatonic notes with none missing. The
   blues and seven-note scales add their extra notes to that same box, which keeps box
   shapes identical between relative major and minor and lets arpeggios sit inside them. */

const SCALES={
  majPent:{name:'major pentatonic',family:'major',relative:'minPent',ints:[0,2,4,7,9],deg:{0:'1',2:'2',4:'3',7:'5',9:'6'}},
  minPent:{name:'minor pentatonic',family:'minor',relative:'majPent',ints:[0,3,5,7,10],deg:{0:'1',3:'♭3',5:'4',7:'5',10:'♭7'}},
  majBlues:{name:'major blues',family:'major',relative:'blues',ints:[0,2,3,4,7,9],deg:{0:'1',2:'2',3:'♭3',4:'3',7:'5',9:'6'}},
  blues:{name:'minor blues',family:'minor',relative:'majBlues',ints:[0,3,5,6,7,10],deg:{0:'1',3:'♭3',5:'4',6:'♭5',7:'5',10:'♭7'}},
  major:{name:'major',family:'major',relative:'minor',ints:[0,2,4,5,7,9,11],deg:{0:'1',2:'2',4:'3',5:'4',7:'5',9:'6',11:'7'}},
  minor:{name:'natural minor',family:'minor',relative:'major',ints:[0,2,3,5,7,8,10],deg:{0:'1',2:'2',3:'♭3',5:'4',7:'5',8:'♭6',10:'♭7'}},
};
const PENT_OF={major:'majPent',minor:'minPent'};

const mod12=n=>((n%12)+12)%12;

// semitones from this scale's root up to its relative key's root
function relativeOffset(scaleId){return SCALES[scaleId].family==='minor'?3:9;}
function relativeOf(scaleId,rootPC){return {scale:SCALES[scaleId].relative,root:mod12(rootPC+relativeOffset(scaleId))};}

/* The five boxes of a scale, lowest on the neck first.
   {number, start, min, max, cells:[{s,f,midi,rel}]}
   number 1 starts on the root on the low E string. start is the low-E fret (0–11) of the
   box's first pentatonic note: relative keys share it, and it identifies the box. */
function scaleBoxes(scaleId,rootPC){
  const pent=SCALES[PENT_OF[SCALES[scaleId].family]].ints, ints=SCALES[scaleId].ints;
  const cell=(s,f)=>({s,f,midi:OPEN_MIDI[s]+f,rel:mod12(OPEN_SEMI[s]+f-rootPC)});
  return pent.map((iv,k)=>{
    const start=mod12(rootPC+iv-OPEN_SEMI[0]);
    let core=[];
    for(let j=0,midi=OPEN_MIDI[0]+start;j<12;j++){
      const s=j>>1; core.push(cell(s,midi-OPEN_MIDI[s]));
      midi+=mod12(pent[(k+j+1)%5]-pent[(k+j)%5]);
    }
    // a box that would hang off the nut is played an octave up
    if(core.some(c=>c.f<0)) core=core.map(c=>cell(c.s,c.f+12));
    const lo=Math.min(...core.map(c=>c.f)), hi=Math.max(...core.map(c=>c.f));
    const stretch=f=>f<0?Infinity:Math.max(lo-f,f-hi,0);
    const cells=[];
    const first=core[0], last=core[11];
    for(let f=lo;f<first.f;f++) cells.push(cell(0,f));
    core.forEach((a,i)=>{
      cells.push(a);
      const b=core[i+1]; if(!b) return;
      // notes between two box notes go on whichever string keeps the hand in position
      for(let midi=a.midi+1;midi<b.midi;midi++){
        const onA=midi-OPEN_MIDI[a.s], onB=midi-OPEN_MIDI[b.s];
        cells.push(stretch(onB)<=stretch(onA)?cell(b.s,onB):cell(a.s,onA));
      }
    });
    for(let f=last.f+1;f<=hi;f++) cells.push(cell(5,f));
    const inScale=cells.filter(c=>ints.includes(c.rel));
    return {number:k+1,start,cells:inScale,min:Math.min(...inScale.map(c=>c.f)),max:Math.max(...inScale.map(c=>c.f))};
  }).sort((a,b)=>a.min-b.min||a.start-b.start);
}

/* Every place a box fits on the neck, lowest first: the five boxes plus any that fit
   again an octave up. Neighbours in this list are neighbouring shapes that overlap. */
function neckBoxes(scaleId,rootPC,maxFret=15){
  return scaleBoxes(scaleId,rootPC).flatMap(b=>[0,12].map(up=>({...b,up,min:b.min+up,max:b.max+up,
    cells:b.cells.map(c=>({...c,f:c.f+up,midi:c.midi+up}))}))).filter(b=>b.max<=maxFret).sort((a,b)=>a.min-b.min||a.start+a.up-b.start-b.up);
}

/* A root sits where two shapes overlap. For each string (low E first): the box that runs
   up the neck from the root, and the box that runs down from it. */
function rootJoins(scaleId,rootPC){
  const boxes=scaleBoxes(PENT_OF[SCALES[scaleId].family],rootPC);
  return OPEN_MIDI.map((_,s)=>{
    const withRoot=i=>boxes.find(b=>b.cells.filter(c=>c.s===s).sort((x,y)=>x.f-y.f)[i].rel===0).number;
    return {s,up:withRoot(0),down:withRoot(1)};
  });
}

/* The seven chords of the key, as pitch classes with their role in the chord.
   size 3 = triads, 4 = seventh chords. */
const CHORD_TYPES={
  '0,4,7':['','M'],'0,3,7':['m','m'],'0,3,6':['°','d'],
  '0,4,7,11':['maj7','M'],'0,3,7,10':['m7','m'],'0,4,7,10':['7','M'],'0,3,6,10':['m7♭5','d'],
};
const CHORD_TONE={0:'R',3:'♭3',4:'3',6:'♭5',7:'5',10:'♭7',11:'7'};
const ROMAN=['I','II','III','IV','V','VI','VII'];
function diatonicChords(scaleId,rootPC,size){
  const full=SCALES[SCALES[scaleId].family];
  return full.ints.map((iv,i)=>{
    const tones={}, shape=[];
    for(let n=0;n<size;n++){
      const semi=mod12(full.ints[(i+2*n)%7]-iv);
      shape.push(semi); tones[mod12(rootPC+iv+semi)]=CHORD_TONE[semi];
    }
    const [suffix,quality]=CHORD_TYPES[shape.join()];
    const accidental=full.deg[iv].startsWith('♭')?'♭':'';
    const numeral=accidental+(quality==='M'?ROMAN[i]:ROMAN[i].toLowerCase())+(quality==='d'?'°':'');
    return {root:mod12(rootPC+iv),suffix,numeral,tones};
  });
}

// note names spelled for the key: flat keys get flats, and the blue note is always a flat
const FLAT_NAMES=['C','D♭','D','E♭','E','F','G♭','G','A♭','A','B♭','B'];
const SHARP_NAMES=['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'];
function spell(pc,scaleId,rootPC){
  const major=SCALES[scaleId].family==='major'?rootPC:mod12(rootPC+3);
  const flat=[1,3,5,8,10].includes(major)||pc===mod12(major+3);
  return (flat?FLAT_NAMES:SHARP_NAMES)[pc];
}
