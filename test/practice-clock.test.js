import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../tools/stats.js', import.meta.url), 'utf8');
const MIN = 60000;
const NOON = new Date(2026, 11, 24, 12).getTime();

// One browser: shared storage and one clock, with as many tabs as a test opens.
function browser(days = {}) {
  const store = { practiceStats: JSON.stringify({ version: 1, days }) };
  let now = NOON;
  class FakeDate extends Date {
    constructor(...a) { super(...(a.length ? a : [now])); }
    static now() { return now; }
  }
  return {
    wait: (ms) => { now += ms; },
    today: () => JSON.parse(store.practiceStats).days['2026-12-24'] || {},
    tab: () => vm.runInNewContext(`${source}\n;Stats`, {
      Date: FakeDate, setTimeout: () => 0, clearTimeout() {},
      localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; } },
    }),
  };
}

test('time in use counts, a long break does not', () => {
  const b = browser(), s = b.tab();
  s.activity('scale-trainer');
  for (let i = 0; i < 10; i++) { b.wait(MIN); s.use(); }
  b.wait(4 * 60 * MIN); s.use();                       // left it open, came back hours later
  for (let i = 0; i < 5; i++) { b.wait(MIN); s.use(); }
  s.flush();
  assert.equal(s.patternDays(1)[0].minutes, 15);
  assert.equal(s.totals('scale-trainer', 1).minutes, 15);
});

test('a tab left open adds nothing, even when it is finally closed', () => {
  const b = browser(), s = b.tab();
  s.activity('scale-trainer');
  b.wait(2 * MIN); s.use();
  b.wait(9 * 60 * MIN); s.flush();
  assert.equal(b.today()['scale-trainer'].activeMs, 2 * MIN);
  assert.equal(b.today()['scale-trainer'].lastTs, NOON + 2 * MIN);
});

test('playing without touching the screen counts up to five minutes at a time', () => {
  const b = browser(), s = b.tab();
  s.activity('scale-trainer');
  b.wait(5 * MIN); s.use();
  b.wait(5 * MIN + 1); s.use();
  s.flush();
  assert.equal(b.today()['scale-trainer'].activeMs, 5 * MIN);
});

test('looking at a page that records nothing is not practice', () => {
  const b = browser(), s = b.tab();
  s.use(); b.wait(MIN); s.use(); s.flush();
  assert.deepEqual(b.today(), {});
});

test('answers are kept and timed', () => {
  const b = browser(), s = b.tab();
  s.activity('ear-trainer');
  for (let i = 0; i < 6; i++) { b.wait(30000); s.record('ear-trainer', { correct: i % 2 === 0, key: 'P4' }); }
  const r = b.today()['ear-trainer'];
  assert.deepEqual([r.activeMs, r.answered, r.correct, r.events], [3 * MIN, 6, 3, 1]);
});

test('two open tabs keep each other’s practice', () => {
  const b = browser(), scales = b.tab(), ear = b.tab();
  scales.activity('scale-trainer');
  ear.activity('ear-trainer');
  b.wait(MIN); ear.record('ear-trainer', { correct: true });
  b.wait(MIN); scales.use(); scales.flush();
  assert.equal(b.today()['ear-trainer'].answered, 1);
  assert.equal(b.today()['ear-trainer'].activeMs, MIN);
  assert.equal(b.today()['scale-trainer'].activeMs, 2 * MIN);
});

test('days from before the clock have no minutes and are not compared', () => {
  const old = { 'scale-trainer': { events: 3, firstTs: 1, lastTs: 557 * MIN } };
  const b = browser({ '2026-12-15': old, '2026-12-22': old }), s = b.tab();
  s.activity('scale-trainer');
  for (let i = 0; i < 20; i++) { b.wait(MIN); s.use(); }
  s.flush();
  const days = s.patternDays(10);
  assert.equal(days.find((d) => d.date === '2026-12-22').minutes, null);
  assert.equal(days.find((d) => d.date === '2026-12-22').active, true);
  assert.equal(days.at(-1).minutes, 20);
  assert.equal(s.compare(7).minutes, null);
});

test('merging devices adds their time and keeps untimed days untimed', () => {
  const { _mergeRec: merge } = browser().tab();
  assert.equal(merge({ activeMs: 5 }, { activeMs: 7 }).activeMs, 12);
  assert.equal(merge({ activeMs: 0 }, { events: 1 }).activeMs, 0);
  assert.equal('activeMs' in merge({ events: 1 }, { events: 1 }), false);
});

test('looking in on a tool is not practice until it has been used for two minutes', () => {
  const b = browser(), s = b.tab();
  s.open('chord-lab');
  b.wait(MIN); s.use(); s.flush();
  assert.deepEqual(b.today(), {});
  b.wait(MIN); s.use(); s.flush();
  assert.equal(b.today()['chord-lab'].activeMs, 2 * MIN);
});

test('only what was measured both then and now is compared', () => {
  const day = (bpm, right, extra) => ({ metronome: { activeMs: MIN, tempos: [{ label: 'Spider', bpm, ts: bpm }, ...(extra || [])] }, 'ear-trainer': { activeMs: MIN, answered: 40, correct: right } });
  const b = browser({ '2026-11-10': day(72, 28), '2026-12-20': day(84, 32, [{ label: 'Gallop', bpm: 90, ts: 1 }]) });
  const c = JSON.parse(JSON.stringify(b.tab().compare(28)));
  assert.deepEqual(c.tempos, [{ label: 'Spider', from: 72, to: 84 }]);
  assert.deepEqual(c.accuracy, [{ tool: 'ear-trainer', from: 70, to: 80 }]);
  assert.deepEqual(c.firsts, [{ label: 'Gallop', bpm: 90 }]);      // a first tempo is not a gain
  assert.deepEqual([c.days, c.daysBefore, c.minutes], [1, 1, 2]);
});
