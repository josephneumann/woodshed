import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, copyFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { controlsFor, startSettings, pickupsFor, canSplit, checkBoard, sameBoard } from '../tools/rig.js'
import { runToneTool } from '../server/tone-tools.js'
import { middleware, addTone } from '../server/tones-plugin.js'

const pedal = (id, name, type, settings) => ({ id, kind: 'pedal', name, specs: { type, settings } })
const GEAR = [
  { id: 'g-594', kind: 'guitar', name: 'PRS McCarty 594', specs: { pickups: 'Two humbuckers, coil-split' } },
  { id: 'g-sss', kind: 'guitar', name: 'Suhr Classic S', specs: { pickups: 'SSS' } },
  { id: 'g-d18', kind: 'guitar', name: 'Martin D-18', specs: { pickups: 'None' } },
  { id: 'a-jr', kind: 'amp', name: 'Fender Blues Junior IV', specs: {} },
  { id: 'a-champ', kind: 'amp', name: 'Fender ’57 Custom Champ', brand: 'Fender', model: "'57 Custom Champ", specs: {}, notes: 'One knob.' },
  pedal('p-ts9', 'Ibanez Tube Screamer', 'overdrive'), pedal('p-ge7', 'Boss GE-7', 'eq'), pedal('p-tuner', 'TC Electronic PolyTune', 'tuner'), pedal('p-odd', 'Homemade box', 'delay', 'Time: 7, Mix: 3'),
]
const JR = { volume: 4, fat: true, treble: 5, bass: 4, middle: 6, master: 6, reverb: 3 }
const BOARD = { name: 'Lead', desc: 'Round and singing.', guitarId: 'g-594', pickup: 'Neck (split)', volume: 8, tone: 6, ampId: 'a-jr', amp: JR, chain: [{ gearId: 'p-ts9', settings: { Drive: 3, Tone: 5, Level: 7 }, why: 'Pushes the middle' }] }

test('gear has the controls of the real thing, then those it was noted with, then the usual ones', () => {
  const keys = (id) => controlsFor(GEAR.find((g) => g.id === id)).map((c) => c.key)
  assert.deepEqual(keys('a-champ'), ['volume', 'input'])
  assert.equal(controlsFor(GEAR[4])[0].max, 12)
  assert.equal(keys('p-ge7').length, 8)
  assert.deepEqual(keys('p-tuner'), [])
  assert.deepEqual(startSettings(GEAR.at(-1)), { Time: 7, Mix: 3 })
  assert.deepEqual(controlsFor(pedal('x', 'Unknown', 'reverb')).map((c) => c.key), ['Decay', 'Tone', 'Mix'])
})

test('a guitar offers the pickup positions it has', () => {
  assert.deepEqual(pickupsFor(GEAR[0]), ['Neck', 'Both', 'Bridge'])
  assert.equal(pickupsFor(GEAR[1]).length, 5)
  assert.deepEqual(pickupsFor(GEAR[2]), [])
  assert.deepEqual([canSplit(GEAR[0]), canSplit(GEAR[1])], [true, false])
})

test('a good board passes unchanged and a wrong one says everything that is wrong', () => {
  const ok = checkBoard(BOARD, GEAR)
  assert.deepEqual(ok.problems, [])
  assert.ok(sameBoard(ok.board, BOARD))
  const bad = checkBoard({ ...BOARD, guitarId: 'g-sss', pickup: 'Neck (split)', ampId: 'a-champ', amp: { volume: 13, treble: 4, input: 1 }, chain: [{ gearId: 'p-klon', settings: {} }, { gearId: 'p-ts9', settings: { Drive: 3 } }, BOARD.chain[0]] }, GEAR).problems.join('\n')
  for (const said of [/cannot split/, /volume: 13/, /no "treble"/, /no pedal "p-klon"/, /missing a setting for Tone, Level/, /on the board twice/]) assert.match(bad, said)
  assert.match(checkBoard({ ...BOARD, guitarId: 'g-d18' }, GEAR).problems[0], /no pickup/)
})

test('a board kept from before the gear changed still opens', () => {
  const { board } = checkBoard({ guitarId: 'gone', chain: [{ gearId: 'gone' }, { gearId: 'p-ts9', settings: { Old: 1 } }], amp: { volume: 7 } }, GEAR)
  assert.equal(board.guitarId, 'g-594'); assert.equal(board.ampId, 'a-jr'); assert.equal(board.amp.volume, 7)
  assert.deepEqual(board.chain, [{ gearId: 'p-ts9', settings: { Drive: 5, Tone: 5, Level: 5 } }])
  assert.doesNotThrow(() => checkBoard(null, []))
})

function shed() {
  const root = mkdtempSync(join(tmpdir(), 'woodshed-tone-'))
  mkdirSync(join(root, 'student')); mkdirSync(join(root, 'reference'))
  writeFileSync(join(root, 'student/gear.json'), JSON.stringify({ currentGuitarId: 'g-594', gear: GEAR }))
  copyFileSync(new URL('../reference/tone-consulting.md', import.meta.url), join(root, 'reference/tone-consulting.md'))
  const sent = []
  return { root, sent, file: join(root, 'student/tone-presets.json'), run: (name, input) => runToneTool(name, input, { root, emit: (e) => sent.push(e) }) }
}

test('the bench holds the method, the real controls and the guitar in hand', () => {
  const said = shed().run('open_tone_bench', {})
  for (const part of [/# Consulting on a tone/, /g-594: PRS McCarty 594\. IN THEIR HANDS NOW/, /volume 1 to 12, input: 1 \| 2/, /g-d18.*cannot run through the board/, /Saved tones\n\nNone yet/]) assert.match(said, part)
})

test('the Instructor can put a sound board on the page, and never a wrong one', () => {
  const s = shed()
  s.run('set_tone_board', BOARD)
  assert.equal(s.sent[0].action, 'toneBoard'); assert.equal(s.sent[0].board.createdBy, 'coach'); assert.equal(s.sent[0].board.chain[0].why, 'Pushes the middle')
  assert.throws(() => s.run('set_tone_board', { ...BOARD, chain: [{ gearId: 'p-klon', settings: {} }] }), /Nothing changed[\s\S]*p-klon/)
  assert.throws(() => s.run('set_tone_board', { ...BOARD, name: '' }), /needs a name/)
  assert.equal(s.sent.length, 1)
})

test('a saved tone is added, replaced by name, and never costs the others', () => {
  const s = shed()
  addTone(s.root, { ...BOARD, name: 'Mine' }, 'user')
  s.run('save_tone', BOARD); s.run('save_tone', { ...BOARD, name: 'LEAD', volume: 5 })
  const { presets } = JSON.parse(readFileSync(s.file, 'utf8'))
  assert.deepEqual(presets.map((p) => [p.name, p.volume, p.createdBy]), [['Mine', 8, 'user'], ['LEAD', 5, 'coach']])
  assert.equal(s.sent.at(-1).path, 'student/tone-presets.json')
  writeFileSync(s.file, '{"presets":[')
  assert.throws(() => s.run('save_tone', BOARD)); assert.equal(readFileSync(s.file, 'utf8'), '{"presets":[')
})

test('the page adds and deletes one tone at a time', async () => {
  const s = shed(), mw = middleware({ root: s.root }), app = http.createServer((q, r) => mw(q, r, () => r.end()))
  await new Promise((done) => app.listen(0, '127.0.0.1', done))
  const call = async (method, path = '', body) => { const r = await fetch(`http://127.0.0.1:${app.address().port}/api/tones${path}`, { method, body: body && JSON.stringify(body) }); return [r.status, await r.json()] }
  assert.deepEqual((await call('GET'))[1].presets, [])
  const [, { preset }] = await call('POST', '', BOARD); await call('POST', '', { ...BOARD, name: 'Two' })
  assert.equal((await call('POST', '', { volume: 1 }))[0], 400)
  assert.equal((await call('DELETE', '/nope'))[0], 404)
  assert.equal((await call('DELETE', '/' + preset.id))[0], 200)
  assert.deepEqual((await call('GET'))[1].presets.map((p) => p.name), ['Two'])
  writeFileSync(s.file, 'broken'); assert.equal((await call('GET'))[0], 500)
  app.close()
})
