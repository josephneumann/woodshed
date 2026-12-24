# Pentatonic licks in the scale trainer

A plan, not built yet. The trainer calls the boxes "shapes" on screen; the numbers are the same.

## 1. Recommendation

Add a **Licks** mode to the scale trainer. It lists short phrases for the key and box on screen, draws the chosen one on the neck over the dimmed shape, and walks the player from hearing it to playing it from memory in a new key.

The built-in licks ship as one tracked script, `tools/pentatonic-licks.js`, the way `DRILLS` ships inside `technique-drills.html`. Lick Library (`licks.html`) stays the one list of all vocabulary: it shows the built-in licks beside the ones lifted in Transcribe, and opens a built-in lick on the neck. Both kinds record under the same `licks` tool id in Stats, so there is one history and one re-test queue.

**Rejected: seeding them into `student/licks.json`.** Those licks store only MIDI pitch and seconds, so they cannot be drawn on a string, tied to a box or moved to another key. `init-student.mjs` also never overwrites an existing file, so the owner's copy would never receive them.

## 2. Data shape

```json
{ "id": "min-1-2-slide-connector", "name": "Box 1 to 2 slide",
  "scale": "minPent", "boxes": [1, 2], "root": { "string": 2 },
  "level": 2, "feel": "shuffle", "tempo": { "start": 60, "goal": 100 }, "beats": 4,
  "over": "the i chord, or the I7 in a blues",
  "listen": "The slide on the B string lands on the root. That note is your new home base in box 2, so look at it as you arrive.",
  "notes": [
    { "s": 3, "off": 0,  "at": 0,     "len": 0.667, "box": 1 },
    { "s": 4, "off": -2, "at": 0.667, "len": 0.333, "box": 1 },
    { "s": 4, "off": 1,  "at": 1,     "len": 0.667, "box": 1 },
    { "s": 4, "off": 3,  "at": 1.667, "len": 0.333, "box": 2, "how": "slide" },
    { "s": 5, "off": 1,  "at": 2,     "len": 0.667, "box": 2 },
    { "s": 4, "off": 3,  "at": 2.667, "len": 1.333, "box": 2, "vib": true } ] }
```

| Field | Meaning |
|---|---|
| `scale` | `minPent` or `majPent`, the ids already in `scale-shapes.js`. This is the minor or major flag. |
| `boxes` | Shapes visited, in order, using the trainer's numbering: box 1 starts on the root on the low E string. |
| `root.string` | The string holding the home root inside the first box. This is the note to find first. 0 is low E, 5 is high e, as in `theory.js`. |
| `off` | Frets from that home root's fret. |
| `at`, `len` | Start and length in beats, as they sound. Shuffle is stored as 0.667 + 0.333, so playback needs no swing setting. |
| `beats` | Loop length, including any silence at the end. |
| `how` | How the note starts. Absent means picked; otherwise `hammer`, `pull`, `slide` (from the previous note on that string) or `release` (a held bend coming down). |
| `bend` | `[from, to]` in semitones: `[0, 2]` bends up a whole step, `[2, 0]` lets it down, `[0, 0.5]` is a quarter-tone curl. |
| `vib`, `blue` | Vibrato; a deliberate note outside the pentatonic. |

Placing a lick in a key uses the trainer's own `scaleBoxes()`. This version ran in the check below:

```js
function placeLick(lick, rootPC){
  const boxes=scaleBoxes(lick.scale==='minPent'?'blues':'majBlues',rootPC);   // same boxes, blue notes included
  const home=boxes.find(b=>b.number===lick.boxes[0]).cells.find(c=>c.s===lick.root.string&&c.rel===0).f;
  const lowest=home+Math.min(...lick.notes.map(n=>n.off));
  const at=home-12*Math.floor((lowest-1)/12);                                 // lowest octave with no open strings
  const notes=lick.notes.map(n=>({...n,f:at+n.off,midi:OPEN_MIDI[n.s]+at+n.off}));
  return {notes,boxes:lick.boxes.map(number=>{                                // move each box to the lick's octave
    const {cells}=boxes.find(b=>b.number===number), mine=notes.filter(n=>n.box===number);
    const up=[-12,0,12].find(k=>mine.every(n=>cells.some(c=>c.s===n.s&&c.f+k===n.f)));
    return {number,cells:cells.map(c=>({...c,f:c.f+up,midi:c.midi+up}))};
  })};
}
```

## 3. Starter set: 23 licks

The full JSON is in [licks.json](pentatonic-licks/licks.json). This is the set in A. `B8` is the B string at fret 8 and `e` is the high string. Before a note, `h` is hammer, `p` pull and `/` slide. After it, `b` is a whole-step bend, `r` release, `¼` a curl and `~` vibrato. `+` means played together.

| Lick | Boxes | Level | Goal BPM | In A |
|---|---|---|---|---|
| Four steps home | minor 1 | 1 | 80 | `B8 B5 G7 G5 D7~` |
| Question and answer | minor 1 | 1 | 80 | `D7 G5 G7 B5~ D7 G5 G7 G5 D7~` |
| Match the bend | minor 1 | 2 | 90 | `G7b B5 B8 e5~` |
| Bend, release, pull, root | minor 1 | 2 | 90 | `G7b G7r pG5 D7~` |
| Repeating triplet | minor 1 | 3 | 105 | `G7b B5 e5 G7b B5 e5 G7b B5 e5 e5~` |
| Turnaround into the root | minor 1 | 2 | 110 | `D5 A7 A6 A5 E8¼ E5~` |
| Low-string hammer riff | minor 1 | 2 | 80 | `E5 A5 hA7 D5 D7 pD5 A7 E5~` |
| Two strings at once | minor 1 | 2 | 110 | `B5+e5 B5+e5 B8+e8 B5+e5 G7+B8 G5+B5 D7~` |
| The high corner | minor 2 | 2 | 90 | `B8 hB10 e10b e8 B10~` |
| Bend the third | minor 3 | 3 | 80 | `G12 B10 B13b B13r pB10~` |
| Wait, then answer | minor 4 | 1 | 80 | `B15 B13 G14 G12 D14 G12 hG14~` |
| Two pulls home | minor 5 | 1 | 80 | `G5 pG2 D5 pD2 hD5 G2~` |
| Box 1 to 2 slide | minor 1 → 2 | 2 | 100 | `G7 B5 B8 /B10 e8 B10~` |
| Box 2 to 3 on the top string | minor 2 → 3 | 2 | 100 | `B8 hB10 e8 e10 /e12 B13 pB10~` |
| Box 3 to 4, one root in two places | minor 3 → 4 | 3 | 85 | `B10 hB13 G12 /G14 B15b e12~` |
| Box 4 to 5, up to the high root | minor 4 → 5 | 2 | 95 | `e15 pe12 B15 /B17 e15 he17~` |
| Box 5 to 1, climbing in from below | minor 5 → 1 | 2 | 100 | `A3 hA5 D2 hD5 /D7 G5 D7~` |
| The diagonal, three boxes | minor 5 → 1 → 2 | 3 | 100 | `E5 A3 hA5 /A7 D5 hD7 G5 hG7 /G9 B8 hB10 e8 B10~` |
| Two hammers home | major 1 | 1 | 100 | `G4 hG6 B5 hB7 e5~` |
| Flat third into third | major 1 | 2 | 110 | `G5 hG6 e5 B7 B5 G6 D7~` |
| Country bend | major 5 | 2 | 90 | `G4b B5 e5 B5 G4 pG2~` |
| Major box 1 to 2 slide | major 1 → 2 | 2 | 95 | `G4 hG6 /G9 B7 hB10~` |
| Major walk-up, box 5 to 1 | major 5 → 1 | 2 | 105 | `E5 A2 hA4 /A7 D4 hD7~` |
All are generic vocabulary written for this set, not taken from recordings. Eight cross shapes. The minor licks cover all five joins (1–2, 2–3, 3–4, 4–5, 5–1); the major licks cover 1–2 and 5–1 only.

### What the check found

Run `node docs/plans/pentatonic-licks/check.mjs tools --tab`. It passes: 23 licks, 156 notes, 0 errors.

- **Pitch:** every fretted and bent pitch is in the stated scale, apart from two flagged blue notes and one quarter-tone curl.
- **Shape:** every note sits in its stated box. The checker holds its own hand-written shapes, then repeats the test with the app's `scaleBoxes()` in all 12 keys (276 placements).
- **Hands:** no hand position covers more than four frets, and every change of position in the set is a slide. Whole-step bends stay on the top three strings, with a finger free behind them.
- **Fixed on the way:** the first run failed five licks for being too fast for their level, so their goal tempos came down.
- **The checker can fail:** eight deliberately broken licks were all caught.
- **Neck length:** 19 of the 276 placements go past fret 15, up to fret 19. The trainer's neck stops at 15 today.

No one has played these yet. The check proves they are correct and reachable, not that they sound good. Play all 23 through once before shipping, and cut any that feel like an exercise. 22 of the 23 end on the root, which suits a first set but should loosen as it grows.

## 4. Seeing and learning one

**On the neck.** The box is drawn dim, with its roots ringed. Lick notes are solid and labelled by degree. A thin line joins them in playing order. Slides are a straight line along the string, hammers and pulls a small arc marked `h` or `p`, and bends an upward arrow marked `full` or `¼`. A lick that crosses boxes shows both, and the shared root is ringed in both.

**Under the neck.** A six-line tab strip spaced by beat. The neck shows where; the strip shows when, and stays readable when a note repeats. Selecting a note in either place highlights it in both.

**Stages.** The player can move between them freely:

1. **Hear it** at the start tempo, with the current note lit.
2. **Step** with the arrow keys. Each press sounds one note and shows its degree and how it is played.
3. **Loop** from the start tempo to the goal tempo, with a click. The player raises the tempo.
4. **From memory.** The lick notes disappear; the home root stays. One bar of count-in, then only the click. Afterwards **Show me** reveals and plays the lick, and the player picks **Had it** or **Not yet**. *Not yet* asks which note broke, then loops from the note before it. Nothing is scored while playing (design law 2).
5. **New key.** The trainer picks a different root and shows only its name and string: "Same lick in D. Find the root on the D string." The player finds the root and plays from there. This is the shape-from-a-root skill the owner asked for.

**Sound.** `tone()` already returns `{src, gain}`, so bends and slides can move the pitch of a sounding note without a new synth. Add one helper to `audio.js` that ramps `src.playbackRate` (plucked, piano) or `src.frequency` (synth). Ask for about 13% more length on a bent note, because raising the rate uses up the buffer sooner. Play hammers and pulls as a quieter `tone()`. Schedule each loop pass ahead on the audio clock; use timers only for the highlight, as the trainer does now.

**Fix first: the plucked voice is out of tune.** I ran its algorithm and measured it at 0 to 23 cents sharp, depending on the note, because the delay line is rounded to whole samples. Bend Lab only counts a bend as nailed within 10 cents, so this would teach wrong bends. In `voicePluck`, set `s.playbackRate.value = freq*(N-0.5)/sr`, and have the helper ramp from that value.

**Recording a result.** The key is `lickId:rootPC`, matching the trainer's `scale:root:start`.

```js
function gradeLick(lick,rootPC,ok,bpm){
  const key=lick.id+':'+rootPC;
  Stats.record('licks',{correct:ok,key});
  if(ok) Stats.tempo('licks',{bpm,label:lick.name});
  if(Stats.review.due().some(it=>it.tool==='licks'&&it.key===key)) Stats.review.complete('licks',key,ok);
  else if(ok) Stats.review.add('licks',key,{note:lick.name+' in '+NOTES[rootPC]});   // due tomorrow
}
```

A re-test opens straight at stage 4. Show progress the way the trainer's by-heart table does: from memory, passed the next day, passed in a second key.

**Existing bug to fix with this.** `licks.html` adds re-tests but never calls `Stats.review.complete`. A due lick answered *Yes* moves to tomorrow for ever and is never confirmed. It should follow the same rule as above.

## 5. Build order

The scale trainer's Jump mode already teaches the shape-from-a-root step this builds on. Each step leaves a working app.

1. **Data and test.** Add `tools/pentatonic-licks.js` (the array and `placeLick`) and turn the checker into `test/pentatonic-licks.test.js`. Use a script, not a JSON file: the build copies classic scripts from `tools/` but not JSON.
2. **See and hear one.** Add `tools/lick-mode.js`, plus the mode button and script tags in `tools/scale-trainer.html`: lick list, neck drawing, tab strip, play and step. Draw with the redesign's `Neck.make({from, to})` in `tools/neck.js`, which takes any fret range and so solves the fret 15 limit.
3. **Bends in tune.** Fix the plucked voice and add the pitch helper in `tools/audio.js`; add looping, click and tempo in `lick-mode.js`.
4. **Memory and re-test.** Stages 4 and 5, grading and progress in `lick-mode.js`.
5. **One library.** In `tools/licks.html`, list the built-in licks with a Minor / Major / Mine filter, link each to `scale-trainer.html?lick=<id>&root=<n>`, put due re-tests first, and fix the review bug. In `tools/index.html`, add `licks` to `TOOL_META` so Tomorrow's bench names it properly.

**Later, not now:** licks lifted in Transcribe could use the same view once the sketchbook plan's saved fretting exists (Phase 0 in `docs/plans/sketchbook.md`).

**Open questions:** none that block the build.
