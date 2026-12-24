import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../tools/stats.js', import.meta.url), 'utf8');
const DAY = 86400000;
const ITEM = ['metronome', 'tempo:84'];

// Two devices and the server between them. Each keeps its own branch; a boot reads the others'.
function world() {
  const server = { devices: {} };
  let now = new Date(2026, 11, 24, 12).getTime();
  class FakeDate extends Date {
    constructor(...a) { super(...(a.length ? a : [now])); }
    static now() { return now; }
  }
  const device = (id) => {
    const store = { statsDeviceId: id };
    const fetch = async (url, o = {}) => {
      if (o.method === 'PUT') { const b = JSON.parse(o.body); server.devices[b.deviceId] = b; }
      return { ok: true, json: async () => JSON.parse(JSON.stringify(server)) };
    };
    return {
      // open the app, do something, and close it again
      async use(fn) {
        const window = { location: {}, addEventListener() {} };
        const s = vm.runInNewContext(`${source}\n;Stats`, {
          Date: FakeDate, setTimeout: () => 0, clearTimeout() {}, fetch, window,
          localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; } },
        });
        await new Promise((r) => setImmediate(r));
        const out = fn(s); s.flush(); return out;
      },
    };
  };
  return { device, sleep: () => { now += DAY; } };
}
const due = (s) => s.review.due().map((it) => it.key).join();

test('a re-test queued on one device can be passed on another, and is gone from both', async () => {
  const w = world(), laptop = w.device('laptop'), phone = w.device('phone');
  await laptop.use((s) => s.review.add(...ITEM));
  w.sleep();
  assert.equal(await phone.use(due), 'tempo:84');
  assert.equal(await phone.use((s) => { s.review.complete(...ITEM, true); return due(s); }), '');
  assert.equal(await laptop.use(due), '');
  assert.equal(await laptop.use((s) => s.confirmations(30).length), 1);
});

test('a miss on one device comes back tomorrow on both', async () => {
  const w = world(), laptop = w.device('laptop'), phone = w.device('phone');
  await laptop.use((s) => s.review.add(...ITEM));
  w.sleep();
  await phone.use((s) => s.review.complete(...ITEM, false));
  assert.equal(await phone.use(due), '');
  assert.equal(await laptop.use(due), '');
  w.sleep();
  assert.equal(await laptop.use(due), 'tempo:84');
});

test('something passed before can be queued again', async () => {
  const w = world(), laptop = w.device('laptop'), phone = w.device('phone');
  await laptop.use((s) => s.review.add(...ITEM));
  w.sleep();
  await phone.use((s) => s.review.complete(...ITEM, true));
  await laptop.use((s) => s.review.add(...ITEM));
  w.sleep();
  assert.equal(await laptop.use(due), 'tempo:84');
  assert.equal(await phone.use(due), 'tempo:84');
});
