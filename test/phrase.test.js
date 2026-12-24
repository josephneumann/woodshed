import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const source = readFileSync(new URL('../tools/phrase.js', import.meta.url), 'utf8')
const { parse, at, shift, tab } = vm.runInNewContext(`${source}\n;WoodshedPhrase`)
const plain = (x) => JSON.parse(JSON.stringify(x))
const text = '[Am]\n> Slide in.\n1.50 A5/7:3\n2.00 x\n\n[G]\n2.50 D5:3 G4:1\n2.70 Gh5:2'

test('a line gives the string, where the finger lands, the finger and what to print', () => {
  const p = parse(text)
  assert.equal(p.error, '')
  assert.deepEqual(plain(p.attacks[0]), { at: 1.5, notes: [{ s: 1, f: 7, finger: '3', lead: false, text: '5/7' }] })
  assert.equal(p.attacks[1].notes.length, 6)
  assert.ok(p.attacks[1].notes.every((n) => n.f === null))
  assert.deepEqual(plain(p.attacks[3].notes), [{ s: 3, f: 5, finger: '2', lead: true, text: 'h5' }])
})

test('a slide off the note needs no fret to land on', () => {
  assert.deepEqual(plain(parse('1 G12\\:1').attacks[0].notes), [{ s: 3, f: 12, finger: '1', lead: false, text: '12\\' }])
})

test('low E and high e are different strings', () => {
  assert.deepEqual(plain(parse('1 E0 e0').attacks[0].notes.map((n) => n.s)), [0, 5])
})

test('chords and cues start with the attack below them', () => {
  const p = parse(text)
  assert.deepEqual(plain(p.chords), [{ at: 1.5, name: 'Am' }, { at: 2.5, name: 'G' }])
  assert.deepEqual(plain(p.cues), [{ at: 1.5, text: 'Slide in.' }])
})

test('a bad line is named, and the good ones still count', () => {
  for (const bad of ['G9', '1', '1 H9', '1 G99', '1 G9:7']) {
    const p = parse(bad + '\n5 G9')
    assert.match(p.error, /^Line 1:/, bad)
    assert.equal(p.attacks.length, 1, bad)
  }
  assert.match(parse('5 G9\n4 G9').error, /^Line 2:/)
})

test('the current entry is the last one that has started', () => {
  const { attacks } = parse(text)
  assert.deepEqual([1, 1.5, 2.6, 9].map((t) => at(attacks, t)), [-1, 0, 2, 3])
})

test('shifting moves the times and nothing else', () => {
  assert.equal(shift('> 12 bar feel\n[A7]\n1.50 A5/7:3\n2 x', 0.05), '> 12 bar feel\n[A7]\n1.55 A5/7:3\n2.05 x')
})

test('the drawing keeps to the loop and escapes what was typed', () => {
  const svg = tab(parse('1 G9\n[<b>]\n5 G7\n20 G5'), { start: 4, end: 8 })
  assert.equal(svg.match(/data-attack/g).length, 1)
  assert.match(svg, /x="25\.00%"/)
  assert.ok(!svg.includes('<b>'))
})
