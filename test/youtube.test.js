import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const source = readFileSync(new URL('../tools/youtube.js', import.meta.url), 'utf8')
const { parse, wrap } = vm.runInNewContext(`${source}\n;WoodshedYouTube`, { URL })
const id = 'M7lc1UVf-VE'
const read = (url) => { const v = parse(url); return v && { ...v } }

test('every common YouTube link gives the video and where it starts', () => {
  for (const url of [`https://www.youtube.com/watch?v=${id}`, `https://m.youtube.com/watch?list=PL1&v=${id}`, `https://youtu.be/${id}?si=abc`,
    `https://www.youtube.com/shorts/${id}`, `https://www.youtube.com/live/${id}`, `https://www.youtube.com/embed/${id}`]) {
    assert.deepEqual(read(url), { id, start: 0 }, url)
  }
  assert.equal(read(`https://youtu.be/${id}?t=95`).start, 95)
  assert.equal(read(`https://www.youtube.com/watch?v=${id}&t=1m30s`).start, 90)
  assert.equal(read(`https://www.youtube.com/watch?v=${id}&t=1h2m3s`).start, 3723)
})

test('anything else is not a video to embed', () => {
  for (const url of ['', undefined, 'my notes', 'https://vimeo.com/123', 'https://youtube.com.evil.test/watch?v=' + id,
    'https://www.youtube.com/@channel', 'https://www.youtube.com/playlist?list=PL1', `javascript:alert("${id}")`, 'https://youtu.be/"><b>']) {
    assert.equal(parse(url), null, String(url))
  }
})

test('a loop pulls playback back to its start, and leaves the middle alone', () => {
  const loop = { start: 10, end: 14 }
  assert.equal(wrap(12, loop), null)
  assert.equal(wrap(14, loop), 10)
  assert.equal(wrap(3, loop), 10)
  assert.equal(wrap(9.8, loop), null)   // YouTube may land a little early
  assert.equal(wrap(40, null), null)
})
