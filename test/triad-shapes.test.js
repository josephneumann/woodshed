import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = (f) => readFileSync(new URL(`../tools/${f}`, import.meta.url), 'utf8');
const lib = vm.runInNewContext(`${read('theory.js')}\n${read('triad-shapes.js')}\n;({triadShapes,chordNames,QUAL,pcAt,midiAt})`);

test('every triad has three shapes a hand can play, spelled low to high', () => {
  for (let root = 0; root < 12; root++) for (const q of ['maj', 'min', 'dim', 'aug']) for (const set of [[0, 1, 2], [1, 2, 3], [2, 3, 4], [3, 4, 5]]) {
    const shapes = lib.triadShapes(root, lib.QUAL[q], set);
    assert.equal(shapes.length, 3);
    assert.deepEqual([...shapes.map((s) => s.inv)].sort(), [0, 1, 2]);
    for (const s of shapes) {
      const f = [...s.notes.map((n) => n.fret)];
      assert.ok(Math.max(...f) - Math.min(...f) <= 4 && Math.min(...f) >= 0 && Math.max(...f) <= 15, `${root} ${q} ${set} ${f}`);
      s.notes.forEach((n, i) => {
        assert.equal(lib.pcAt(n.str, n.fret), (root + n.iv) % 12);
        if (i) assert.ok(lib.midiAt(n.str, n.fret) > lib.midiAt(s.notes[i - 1].str, s.notes[i - 1].fret));
      });
    }
  }
});

test('chords are spelled one letter per note', () => {
  const say = (r, q) => [...lib.chordNames(r, lib.QUAL[q])].join(' ');
  assert.equal(say(3, 'maj'), 'E♭ G B♭');
  assert.equal(say(8, 'min'), 'G♯ B D♯');
  assert.equal(say(6, 'maj'), 'F♯ A♯ C♯');
  assert.equal(say(10, '7'), 'B♭ D F A♭');
});
