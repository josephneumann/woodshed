import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs'
import http from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { computeRev, currentRev, middleware, normalizeData, validate } from '../server/repertoire-plugin.js'

test('normalizeData fills defaults without dropping known repertoire fields', () => {
  const doc = normalizeData({
    version: '2',
    _rev: 'client-token',
    items: [{
      id: ' song-1 ',
      title: ' Test Song ',
      status: 'unknown',
      backingTrackUrl: ' https://youtube.com/watch?v=abc ',
      sections: [{
        name: ' Intro ',
        status: 'weird',
        targetBpm: '96.4',
        loopA: '2.345',
        loopB: '1',
        ladder: [{ bpm: '72', clean: true }],
        notes: ' isolate bars 1-2 ',
      }],
      charts: [{ name: ' chart ', path: 'student/charts/chart.pdf' }],
    }],
  })

  assert.equal(doc.version, 2)
  assert.equal(doc._rev, undefined)
  assert.equal(doc.items[0].id, 'song-1')
  assert.equal(doc.items[0].title, 'Test Song')
  assert.equal(doc.items[0].status, 'queued')
  assert.equal(doc.items[0].backingUrl, 'https://youtube.com/watch?v=abc')
  assert.equal(doc.items[0].backingTrackUrl, undefined)
  assert.equal(doc.items[0].sections[0].status, 'queued')
  assert.equal(doc.items[0].sections[0].targetBpm, 96)
  assert.equal(doc.items[0].sections[0].loopA, 2.35)
  assert.equal(doc.items[0].sections[0].loopB, undefined)
  assert.equal(doc.items[0].sections[0].ladder[0].bpm, 72)
  assert.equal(doc.items[0].sections[0].notes, 'isolate bars 1-2')
  assert.deepEqual(doc.items[0].charts, [{ name: 'chart', path: 'student/charts/chart.pdf' }])
})

test('validate rejects unsafe or malformed repertoire writes', () => {
  assert.equal(validate({ items: [{ id: 'x', title: 'Song', status: 'learning', sections: [] }] }), null)
  assert.match(validate({ items: [{ id: 'x', title: 'Song', status: 'bad' }] }), /invalid item status/)
  assert.match(validate({ items: [{ id: 'x', title: 'Song', backingUrl: 'youtube.com/watch' }] }), /backingUrl/)
  assert.match(validate({ items: [{ id: 'x', title: 'Song', audio: 'student/charts/not-audio.pdf' }] }), /audio path/)
  assert.match(validate({ items: [{ id: 'x', title: 'Song', sections: [{ name: 'Intro', targetBpm: 500 }] }] }), /targetBpm/)
  assert.match(validate({ items: [{ id: 'x', title: 'Song', sections: [{ name: 'Intro', loopA: 8, loopB: 4 }] }] }), /loopB/)
})

test('currentRev changes when the repertoire file changes', () => {
  const root = mkdtempSync(join(tmpdir(), 'woodshed-rep-'))
  mkdirSync(join(root, 'student'), { recursive: true })
  const file = join(root, 'student', 'repertoire.json')

  writeFileSync(file, JSON.stringify({ version: 1, items: [] }))
  const first = currentRev(root)
  assert.equal(first, computeRev(JSON.stringify({ version: 1, items: [] })))

  writeFileSync(file, JSON.stringify({ version: 1, items: [{ id: 'a', title: 'A' }] }))
  assert.notEqual(currentRev(root), first)
})

test('middleware rejects stale repertoire saves', async () => {
  const root = mkdtempSync(join(tmpdir(), 'woodshed-rep-'))
  mkdirSync(join(root, 'student'), { recursive: true })
  const file = join(root, 'student', 'repertoire.json')
  writeFileSync(file, JSON.stringify({ version: 1, items: [{ id: 'a', title: 'A' }] }))

  const mw = middleware({ root })
  const server = http.createServer((req, res) => mw(req, res, () => {
    res.statusCode = 404
    res.end('not found')
  }))
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  const base = `http://127.0.0.1:${server.address().port}`
  const reqJson = async (path, opts) => {
    const r = await fetch(base + path, opts)
    return { status: r.status, body: await r.json() }
  }

  try {
    const first = await reqJson('/api/repertoire')
    assert.equal(first.status, 200)
    assert.ok(first.body._rev)

    writeFileSync(file, JSON.stringify({ version: 1, items: [{ id: 'b', title: 'B' }] }))
    const stale = await reqJson('/api/repertoire', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ version: 1, _rev: first.body._rev, items: [{ id: 'c', title: 'C' }] }),
    })
    assert.equal(stale.status, 409)
    assert.match(stale.body.error, /changed elsewhere/)

    const fresh = await reqJson('/api/repertoire')
    const saved = await reqJson('/api/repertoire', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ version: 1, _rev: fresh.body._rev, items: [{ id: 'd', title: 'D' }] }),
    })
    assert.equal(saved.status, 200)
    assert.ok(saved.body._rev)
    assert.notEqual(saved.body._rev, fresh.body._rev)
  } finally {
    await new Promise(resolve => server.close(resolve))
  }
})

test('saved video loops are kept, tidied and checked', () => {
  const loop = { name: ' Turnaround ', start: '12.345', end: 18, video: 'M7lc1UVf-VE' }
  const song = (loops) => ({ items: [{ id: 'x', title: 'Song', sections: [{ name: 'Intro', loops }] }] })
  assert.equal(validate(song([loop])), null)
  assert.match(validate(song([{ ...loop, end: 12 }])), /end after it starts/)
  assert.match(validate(song([{ ...loop, video: '' }])), /name its video/)
  assert.match(validate(song('all')), /must be an array/)
  const loops = normalizeData(song([loop, { name: 'Backwards', start: 9, end: 3, video: 'M7lc1UVf-VE' }])).items[0].sections[0].loops
  assert.deepEqual(loops, [{ name: 'Turnaround', start: 12.35, end: 18, video: 'M7lc1UVf-VE' }])
})
