import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const C = vm.runInNewContext(readFileSync(new URL('../tools/practice.js', import.meta.url), 'utf8') + '\n;PracticeCore');
const plain = (v) => JSON.parse(JSON.stringify(v));
const MIN = 60000, NOON = new Date(2026, 11, 24, 12).getTime();
const items = [
  { id: 'warm', name: 'Spider', minutes: 4, tool: 'technique-drills.html' },
  { id: 'box1', name: 'Box 1', minutes: 5, tool: 'scale-trainer.html', success: 'Four clean' },
  { id: 'box2', name: 'Join the boxes', minutes: 7, tool: 'scale-trainer.html' },
];
const session = (o) => ({ steps: items.map(C.stepOf), cur: 0, startedAt: NOON, stepStartedAt: NOON, seenAt: NOON, running: true, ...o });

test('a short session keeps the first steps that fit, and always one', () => {
  const ids = (m) => plain(C.fit(items, m).map((i) => i.id));
  assert.deepEqual(ids(10), ['warm', 'box1']);
  assert.deepEqual(ids(2), ['warm']);
  assert.deepEqual(ids(0), ['warm', 'box1', 'box2']);
});

test('the Instructor’s steps are tied to the plan, two with one tool each to their own', () => {
  const steps = [{ tool: 'scale-trainer.html', title: 'Join the boxes' }, { tool: 'scale-trainer.html', title: 'First box' }, { tool: 'chat', title: 'Talk' }].map(C.stepOf);
  assert.deepEqual(plain(C.tie(steps, items).map((s) => s.id)), ['box2', 'box1', '']);
});

test('a pause stops the clock and is not counted', () => {
  let s = C.pause(session(), NOON + 3 * MIN);
  assert.equal(C.stepMs(s, NOON + 60 * MIN), 3 * MIN);
  s = C.resume(s, NOON + 60 * MIN);
  assert.equal(C.stepMs(s, NOON + 61 * MIN), 4 * MIN);
  assert.equal(C.activeMs(s, NOON + 61 * MIN), 4 * MIN);
});

test('walking away stops the clock where they left', () => {
  assert.equal(C.notice(session(), NOON + 4 * MIN, 0).paused, undefined);
  const closed = C.notice(session({ seenAt: NOON + 2 * MIN }), NOON + 600 * MIN, 0);          // page closed
  assert.equal(C.activeMs(closed, NOON + 600 * MIN), 2 * MIN);
  const open = C.notice(session({ seenAt: NOON + 30 * MIN }), NOON + 30 * MIN, NOON + MIN);    // left open past the end of the step
  assert.equal(C.activeMs(open, NOON + 30 * MIN), 4 * MIN);
  const playing = session({ seenAt: NOON + 30 * MIN });
  assert.equal(C.notice(playing, NOON + 30 * MIN, NOON + 29 * MIN), playing);                  // still at it
});

test('the record says what was done and which plan steps it was', () => {
  const s = session({ pausedMs: 2 * MIN, phase: 'Boxes' }); s.steps[0].done = true;
  const r = plain(C.record(s, NOON + 12 * MIN, {}));
  assert.deepEqual([r.id, r.date, r.minutes, r.phase], ['s-20261224-1200', '2026-12-24', 10, 'Boxes']);
  assert.deepEqual(r.steps[0], { tool: 'technique-drills.html', title: 'Spider', minutes: 4, completed: true, planItemId: 'warm' });
  assert.equal(r.steps[1].completed, false);
});

test('moving on ticks a step only when it was given a fair try', () => {
  const st = { cur: 0, stepStartedAt: 0, steps: [{ title: 'A', minutes: 5 }, { title: 'B', minutes: 5 }] };
  const done = (now, skipped) => !!C.leave(st, now, skipped)[0].done;
  assert.equal(done(1000), false);
  assert.equal(done(3 * 60000), true);
  assert.equal(done(3 * 60000, true), false);
  assert.equal(!!C.leave({ ...st, steps: [{ ...st.steps[0], done: true }, st.steps[1]] }, 1000)[0].done, true);
});
