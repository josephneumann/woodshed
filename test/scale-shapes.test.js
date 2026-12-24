import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// The tools' shared layer is classic scripts, so load them the way a page does.
const read = (f) => readFileSync(new URL(`../tools/${f}`, import.meta.url), 'utf8');
const lib = vm.runInNewContext(
  `${read('theory.js')}\n${read('scale-shapes.js')}\n;({SCALES,scaleBoxes,neckBoxes,rootJoins,relativeOf,diatonicChords,spell,mod12})`,
);
const plain = (v) => JSON.parse(JSON.stringify(v));
const A = 9;
const C = 0;
const G = 7;

const frets = (box) => {
  const out = [[], [], [], [], [], []];
  box.cells.forEach((c) => out[c.s].push(c.f));
  return out.map((s) => s.sort((a, b) => a - b).join(' '));
};
const box = (scale, root, number) => lib.scaleBoxes(scale, root).find((b) => b.number === number);

test('A minor pentatonic boxes match the standard shapes', () => {
  assert.deepEqual(frets(box('minPent', A, 1)), ['5 8', '5 7', '5 7', '5 7', '5 8', '5 8']);
  assert.deepEqual(frets(box('minPent', A, 2)), ['8 10', '7 10', '7 10', '7 9', '8 10', '8 10']);
  assert.deepEqual(frets(box('minPent', A, 3)), ['10 12', '10 12', '10 12', '9 12', '10 13', '10 12']);
});

test('seven-note and blues scales fill in the same boxes', () => {
  assert.deepEqual(frets(box('major', G, 1)), ['2 3 5', '2 3 5', '2 4 5', '2 4 5', '3 5', '2 3 5']);
  assert.deepEqual(frets(box('minor', A, 1)), ['5 7 8', '5 7 8', '5 7', '4 5 7', '5 6 8', '5 7 8']);
  assert.deepEqual(frets(box('blues', A, 1)), ['5 8', '5 6 7', '5 7', '5 7 8', '5 8', '5 8']);
});

test('no box in any key skips, repeats or misplaces a scale note', () => {
  for (const scale of Object.keys(lib.SCALES)) {
    for (let root = 0; root < 12; root++) {
      const boxes = lib.scaleBoxes(scale, root);
      assert.equal(boxes.length, 5);
      for (const b of boxes) {
        const where = `${scale} root ${root} box ${b.number}`;
        const midis = b.cells.map((c) => c.midi).sort((x, y) => x - y);
        const expected = [];
        for (let m = midis[0]; m <= midis.at(-1); m++) {
          if (lib.SCALES[scale].ints.includes(lib.mod12(m - root))) expected.push(m);
        }
        assert.deepEqual(plain(midis), plain(expected), where);
        assert.ok(b.min >= 0 && b.max <= 15, `${where}: frets ${b.min}-${b.max}`);
        assert.ok(b.max - b.min <= 5, `${where}: spans ${b.min}-${b.max}`);
        assert.equal(new Set(b.cells.map((c) => c.s)).size, 6, where);
      }
    }
  }
});

test('relative keys share the same boxes on the neck', () => {
  assert.deepEqual(plain(lib.relativeOf('minPent', A)), { scale: 'majPent', root: C });
  for (const scale of Object.keys(lib.SCALES)) {
    for (let root = 0; root < 12; root++) {
      const rel = lib.relativeOf(scale, root);
      assert.deepEqual(plain(lib.relativeOf(rel.scale, rel.root)), { scale, root });
      const shape = (s, r) => lib.scaleBoxes(s, r).map((b) => [b.start, frets(b)]);
      assert.deepEqual(plain(shape(scale, root)), plain(shape(rel.scale, rel.root)));
    }
  }
});

test('diatonic chords have the right names and tones', () => {
  const names = (scale, root, size) =>
    lib.diatonicChords(scale, root, size).map((c) => lib.spell(c.root, scale, root) + c.suffix).join(' ');
  assert.equal(names('majPent', C, 3), 'C Dm Em F G Am B°');
  assert.equal(names('minPent', A, 4), 'Am7 Bm7♭5 Cmaj7 Dm7 Em7 Fmaj7 G7');
  assert.equal(lib.diatonicChords('minor', A, 3).map((c) => c.numeral).join(' '), 'i ii° ♭III iv v ♭VI ♭VII');
  assert.deepEqual(plain(lib.diatonicChords('minor', A, 4)[6].tones), { 7: 'R', 11: '3', 2: '5', 5: '♭7' });
});

test('notes are spelled for the key', () => {
  assert.equal(lib.spell(8, 'minPent', 5), 'A♭'); // relative major of F minor
  assert.equal(lib.spell(6, 'major', G), 'F♯');
  assert.equal(lib.spell(3, 'blues', A), 'E♭'); // the blue note
});

test('neighbouring shapes on the neck overlap on every string', () => {
  for (const scale of Object.keys(lib.SCALES)) {
    for (let root = 0; root < 12; root++) {
      const list = lib.neckBoxes(scale, root);
      assert.ok(list.length >= 5);
      list.slice(1).forEach((b, i) => {
        const a = list[i];
        const where = `${scale} root ${root}: box ${a.number} to ${b.number}`;
        assert.equal(b.number, (a.number % 5) + 1, where);
        const here = new Set(a.cells.map((c) => `${c.s},${c.f}`));
        const shared = b.cells.filter((c) => here.has(`${c.s},${c.f}`));
        assert.equal(new Set(shared.map((c) => c.s)).size, 6, where);
      });
    }
  }
});

test('each root joins two neighbouring shapes, the same two in every key', () => {
  const minor = [[1, 5], [4, 3], [2, 1], [5, 4], [3, 2], [1, 5]];
  for (let root = 0; root < 12; root++) {
    assert.deepEqual(plain(lib.rootJoins('minPent', root).map((j) => [j.up, j.down])), minor);
    for (const scale of Object.keys(lib.SCALES)) {
      for (const { s, up, down } of lib.rootJoins(scale, root)) {
        assert.equal(up, (down % 5) + 1);
        for (const n of [up, down]) {
          const b = lib.neckBoxes(scale, root).find((x) => x.number === n);
          assert.ok(b.cells.some((c) => c.s === s && c.rel === 0), `${scale} ${root} string ${s} box ${n}`);
        }
      }
    }
  }
});
