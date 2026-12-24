// Checks licks.json beside this file.   node docs/plans/pentatonic-licks/check.mjs tools [--tab]
// The five shapes are written out here by hand, so this does not trust the app's own box code.
// Given a tools/ folder holding theory.js and scale-shapes.js, it also places every lick with the app's scaleBoxes().
import { readFileSync, existsSync } from 'node:fs'
import vm from 'node:vm'

const OPEN = [40, 45, 50, 55, 59, 64], NAMES = ['E', 'A', 'D', 'G', 'B', 'e']
const SCALE = { minPent: { in: [0, 3, 5, 7, 10], blue: 6 }, majPent: { in: [0, 2, 4, 7, 9], blue: 3 } }
// frets counted from the root on the low E string, strings low E to high e
const MINOR = {
  1: [[0, 3], [0, 2], [0, 2], [0, 2], [0, 3], [0, 3]],
  2: [[3, 5], [2, 5], [2, 5], [2, 4], [3, 5], [3, 5]],
  3: [[5, 7], [5, 7], [5, 7], [4, 7], [5, 8], [5, 7]],
  4: [[7, 10], [7, 10], [7, 9], [7, 9], [8, 10], [7, 10]],
  5: [[10, 12], [10, 12], [9, 12], [9, 12], [10, 12], [10, 12]],
}
// major box n is the relative minor's box n+1, seen from a root three frets higher
const SHAPE = { minPent: MINOR, majPent: Object.fromEntries([1, 2, 3, 4, 5].map((n) => [n, MINOR[n % 5 + 1].map((s) => s.map((f) => f - 3 + (n === 5 ? 12 : 0)))])) }
const NPS_LIMIT = { 1: 4, 2: 5.5, 3: 6.5 }          // most notes per second at the goal tempo, by level
const mod12 = (x) => ((x % 12) + 12) % 12, near = (a, b) => Math.abs(a - b) < 0.0015

function check(lick) {
  const bad = [], say = (i, m) => bad.push(`note ${i + 1}: ${m}`), sc = SCALE[lick.scale], N = lick.notes
  const facts = { shifts: 0, span: 0, nps: 0 }
  const need = { id: 'string', name: 'string', scale: 'string', feel: 'string', over: 'string', listen: 'string', level: 'number', beats: 'number' }
  for (const k in need) if (typeof lick[k] !== need[k]) bad.push(`missing ${k}`)
  if (![1, 2, 3].includes(lick.level)) bad.push('level')
  if (!(lick.tempo.start < lick.tempo.goal)) bad.push('tempo')

  // where the home root sits, in frets from the low-E root
  const rootFrame = mod12(OPEN[0] - OPEN[lick.root.string])
  const homes = [-12, 0, 12].map((k) => rootFrame + k).filter((f) => SHAPE[lick.scale][lick.boxes[0]][lick.root.string].includes(f))
  if (homes.length !== 1) { bad.push('the home root is not in the first box'); return { bad, facts } }
  const frame = homes[0]
  const inBox = (n, box, shift) => {
    const f = frame + n.off, s = SHAPE[lick.scale][box][n.s].map((x) => x + shift)
    if (s.includes(f)) return true
    return n.blue === true && mod12(OPEN[n.s] + f - OPEN[0]) === sc.blue && f >= Math.min(...SHAPE[lick.scale][box].flat()) + shift && f <= Math.max(...SHAPE[lick.scale][box].flat()) + shift
  }
  for (const box of lick.boxes) {
    const mine = N.filter((n) => n.box === box)
    if (!mine.length) bad.push(`no note in box ${box}`)
    if (![-12, 0, 12].some((k) => mine.every((n) => inBox(n, box, k)))) bad.push(`box ${box}: a fret is outside the shape`)
  }
  for (let i = 1; i < lick.boxes.length; i++) {
    const [a, b] = [lick.boxes[i - 1], lick.boxes[i]]
    if (![1, 4].includes(Math.abs(a - b))) bad.push(`boxes ${a} and ${b} are not neighbours`)
    const only = (x, y) => N.some((n) => n.box === x && ![-12, 0, 12].some((k) => inBox(n, y, k)))
    if (!only(a, b) || !only(b, a)) bad.push(`does not really cross ${a} to ${b}`)
  }

  // pitch
  const fretted = (n) => mod12(OPEN[n.s] + frame + n.off - OPEN[0])
  N.forEach((n, i) => {
    if (!lick.boxes.includes(n.box)) say(i, 'box not listed')
    const rel = fretted(n), isBlue = rel === sc.blue
    if (!sc.in.includes(rel) && !(isBlue && n.blue)) say(i, `pitch ${rel} is outside ${lick.scale}`)
    if (n.blue && !isBlue) say(i, 'flagged blue but is not the blue note')
    for (const amount of n.bend || []) {
      if (Number.isInteger(amount)) { if (!sc.in.includes(mod12(rel + amount))) say(i, `bend of ${amount} leaves the scale`) }
      else if (amount !== 0.5) say(i, 'only the quarter-tone curl may stop between notes')
    }
  })

  // rhythm
  N.forEach((n, i) => {
    for (const t of [n.at, n.len]) if (!near(t * 12, Math.round(t * 12)) && !near(t, Math.round(t * 12) / 12)) say(i, `${t} is off the grid`)
    if (n.len <= 0 || n.at + n.len > lick.beats + 0.002) say(i, 'runs past the end')
    if (i && n.at < N[i - 1].at) say(i, 'out of order')
    N.slice(0, i).forEach((m) => {
      if (near(m.at, n.at) ? m.s === n.s : m.at + m.len > n.at + 0.002) say(i, 'overlaps an earlier note')
    })
    if (n.vib && n.len < 0.99) say(i, 'too short for vibrato')
  })

  // articulation: legato and slides need the previous note on the same string, still sounding
  N.forEach((n, i) => {
    const prev = N.slice(0, i).reverse().find((m) => m.s === n.s && near(m.at + m.len, n.at)), move = prev ? n.off - prev.off : null
    if (n.how && !['hammer', 'pull', 'slide', 'release'].includes(n.how)) say(i, 'unknown how')
    if (n.how && !prev) say(i, `${n.how} has no note to come from`)
    if (!prev) return
    if (n.how === 'hammer' && !(move > 0 && move <= 3)) say(i, 'bad hammer')
    if (n.how === 'pull' && !(move < 0 && move >= -3)) say(i, 'bad pull')
    if (n.how === 'slide' && !(move !== 0 && Math.abs(move) <= 4)) say(i, 'bad slide')
    if (n.how === 'release' && !(move === 0 && n.bend && prev.bend && n.bend[0] === prev.bend[1])) say(i, 'release does not continue a bend')
  })

  // hands: split into hand positions of four frets; a new position needs a slide or 0.3 s at the goal tempo
  const sec = 60 / lick.tempo.goal
  let lo = Infinity, hi = -Infinity, start = 0
  N.forEach((n, i) => {
    const a = Math.min(lo, n.off), b = Math.max(hi, n.off)
    if (n.how === 'slide' || b - a > 3) {
      if (n.how !== 'slide' && (n.at - N[i - 1].at) * sec < 0.3) say(i, 'hand jump without time to make it')
      if (n.how !== 'slide' && n.how) say(i, `${n.how} needs a stretch of more than four frets`)
      facts.shifts++; checkBends(start, i, lo); lo = hi = n.off; start = i
    } else { lo = a; hi = b }
    facts.span = Math.max(facts.span, hi - lo)
  })
  checkBends(start, N.length, lo)
  // a whole-step bend needs at least one finger behind it
  function checkBends(from, to, low) {
    for (let i = from; i < to; i++) {
      const top = Math.max(...(N[i].bend || [0]))
      if (top > 2) say(i, 'bend wider than a whole step')
      if (top >= 1 && N[i].s < 3) say(i, 'whole-step bend on a wound string')
      if (top >= 1 && N[i].off - low < 1) say(i, 'bend with no supporting finger')
    }
  }
  const starts = [...new Set(N.map((n) => n.at))]
  starts.forEach((t, i) => { if (i) facts.nps = Math.max(facts.nps, 1 / ((t - starts[i - 1]) * sec)) })
  if (facts.nps > NPS_LIMIT[lick.level] + 0.05) bad.push(`${facts.nps.toFixed(1)} notes a second is too fast for level ${lick.level}`)
  facts.ends = fretted(N.at(-1))
  return { bad, facts }
}

const licks = JSON.parse(readFileSync(new URL('./licks.json', import.meta.url), 'utf8'))
let errors = 0, notes = 0, blue = 0, curls = 0
const pairs = { minPent: new Set(), majPent: new Set() }, ends = {}
if (new Set(licks.map((l) => l.id)).size !== licks.length) { errors++; console.log('duplicate id') }
for (const l of licks) {
  const { bad, facts } = check(l)
  errors += bad.length; notes += l.notes.length; blue += l.notes.filter((n) => n.blue).length; curls += l.notes.filter((n) => n.bend && n.bend.includes(0.5)).length
  l.boxes.slice(1).forEach((b, i) => pairs[l.scale].add([l.boxes[i], b].sort().join('-')))
  ends[facts.ends] = (ends[facts.ends] || 0) + 1
  console.log(`${bad.length ? 'FAIL' : 'ok  '} ${l.id.padEnd(30)} boxes ${l.boxes.join('+').padEnd(6)} span ${facts.span + 1} frets, ${facts.shifts} shift(s), ${facts.nps.toFixed(1)} notes/s`)
  bad.forEach((m) => console.log('       ' + m))
}
console.log(`\n${licks.length} licks, ${notes} notes, ${blue} flagged blue, ${curls} quarter-tone curl, ${errors} errors`)
for (const s in pairs) console.log(`${s} joins: ${[...pairs[s]].sort().join(', ')}`)
for (const p of ['1-2', '2-3', '3-4', '4-5', '1-5']) if (!pairs.minPent.has(p) && !pairs.majPent.has(p)) { errors++; console.log('no lick joins ' + p) }
console.log('last note, semitones above the root:', ends)

// the checker must be able to fail: break good licks and expect a complaint
const copy = (id) => structuredClone(licks.find((l) => l.id === id))
const broken = {
  'wrong pitch': () => { const l = copy('min-1-four-steps-home'); l.notes[0].off++; return l },
  'in scale, outside the box': () => { const l = copy('min-1-four-steps-home'); l.notes[0].off += 2; return l },
  'blue note not flagged': () => { const l = copy('min-1-turnaround-to-root'); delete l.notes[2].blue; return l },
  'bend out of scale': () => { const l = copy('min-1-match-the-bend'); l.notes[0].bend = [0, 1]; return l },
  'overlapping notes': () => { const l = copy('min-1-four-steps-home'); l.notes[0].len = 1; return l },
  'pull-off that goes up': () => { const l = copy('maj-1-two-hammers-home'); l.notes[1].how = 'pull'; return l },
  'jump with no slide': () => { const l = copy('min-5-1-2-diagonal'); delete l.notes[8].how; l.tempo.goal = 140; return l },
  'wrong home string': () => { const l = copy('min-1-four-steps-home'); l.root.string = 3; return l },
}
for (const k in broken) { const caught = check(broken[k]()).bad.length > 0; if (!caught) errors++; console.log(`${caught ? 'caught' : 'MISSED'}: ${k}`) }

// place every lick in every key with the app's own boxes
const tools = process.argv[2]
if (tools && existsSync(`${tools}/scale-shapes.js`)) {
  const read = (f) => readFileSync(`${tools}/${f}`, 'utf8')
  const app = vm.runInNewContext(`${read('theory.js')}\n${read('scale-shapes.js')}\n;({scaleBoxes,SCALES,mod12})`)
  let placed = 0, over15 = new Set(), top = 0, low = 99
  for (const l of licks) for (let root = 0; root < 12; root++) {
    const p = placeLick(app, l, root); placed++
    p.notes.forEach((n) => {
      if (!n.blue && !app.SCALES[l.scale].ints.includes(app.mod12(n.midi - root))) { errors++; console.log(l.id, root, 'pitch') }
      const cells = p.boxes.find((b) => b.number === n.box).cells
      if (!cells.some((c) => c.s === n.s && c.f === n.f)) { errors++; console.log(l.id, root, `box ${n.box} has no string ${n.s} fret ${n.f}`) }
    })
    const hi = Math.max(...p.notes.map((n) => n.f)); top = Math.max(top, hi); low = Math.min(low, ...p.notes.map((n) => n.f))
    if (hi > 15) over15.add(`${l.id}@${root}`)
  }
  console.log(`\nplaced with the app's scaleBoxes(): ${placed} lick and key pairs, frets ${low} to ${top}, ${over15.size} go past fret 15`)
}
// the function the app needs (see the document)
function placeLick({ scaleBoxes, mod12 }, lick, rootPC) {
  const blues = lick.scale === 'minPent' ? 'blues' : 'majBlues'
  const boxes = scaleBoxes(blues, rootPC)
  const home = boxes.find((b) => b.number === lick.boxes[0]).cells.find((c) => c.s === lick.root.string && c.rel === 0).f
  const lowest = home + Math.min(...lick.notes.map((n) => n.off))
  const at = home - 12 * Math.floor((lowest - 1) / 12)          // lowest octave that avoids open strings
  const notes = lick.notes.map((n) => ({ ...n, f: at + n.off, midi: OPEN[n.s] + at + n.off }))
  return { notes, boxes: lick.boxes.map((number) => {
    const { cells } = boxes.find((b) => b.number === number), mine = notes.filter((n) => n.box === number)
    const up = [-12, 0, 12].find((k) => mine.every((n) => cells.some((c) => c.s === n.s && c.f + k === n.f)))
    return { number, cells: up === undefined ? [] : cells.map((c) => ({ ...c, f: c.f + up, midi: c.midi + up })) }
  }) }
}

// tab in A, to read against a guitar
if (process.argv.includes('--tab')) {
  const mark = { hammer: 'h', pull: 'p', slide: '/', release: 'r' }
  for (const l of licks) {
    const A = l.boxes[0] === 5 ? -12 : 0
    const rf = [-12, 0, 12].map((k) => mod12(OPEN[0] - OPEN[l.root.string]) + k).find((f) => SHAPE[l.scale][l.boxes[0]][l.root.string].includes(f)) + 5 + A
    console.log(`${l.id}: ` + l.notes.map((n, i) => (i && near(l.notes[i - 1].at, n.at) ? '+' : ' ') + (n.how && n.how !== 'release' ? mark[n.how] : '') + NAMES[n.s] + (rf + n.off) + (n.bend ? (n.bend[1] === 0 ? 'r' : n.bend[1] === 0.5 ? '¼' : 'b') : '') + (n.vib ? '~' : '')).join('').trim())
  }
}
console.log(errors ? `\nFAILED: ${errors}` : '\nPASSED')
process.exit(errors ? 1 : 0)
