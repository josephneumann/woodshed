import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { middleware } from '../server/coach-plugin.js'

const listen = (handler) => new Promise((done) => {
  const s = http.createServer(handler)
  s.listen(0, '127.0.0.1', () => done({ s, url: `http://127.0.0.1:${s.address().port}` }))
})

// A stand-in for the Claude API: records each request and streams back the next reply.
async function coach(replies, seed) {
  const asked = []
  const api = await listen((req, res) => {
    let raw = ''
    req.on('data', (c) => { raw += c })
    req.on('end', () => {
      asked.push(JSON.parse(raw))
      const { content, stop_reason } = replies.shift()
      const send = (type, o) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...o })}\n\n`)
      res.writeHead(200, { 'Content-Type': 'text/event-stream' })
      send('message_start', { message: { id: 'm', type: 'message', role: 'assistant', model: 'x', content: [], stop_reason: null, usage: { input_tokens: 1, output_tokens: 1 } } })
      content.forEach((b, index) => {
        const start = { thinking: { type: 'thinking', thinking: '', signature: '' }, text: { type: 'text', text: '' }, tool_use: { ...b, input: {} } }[b.type]
        const delta = { thinking: { type: 'signature_delta', signature: b.signature }, text: { type: 'text_delta', text: b.text }, tool_use: { type: 'input_json_delta', partial_json: JSON.stringify(b.input) } }[b.type]
        send('content_block_start', { index, content_block: start })
        send('content_block_delta', { index, delta })
        send('content_block_stop', { index })
      })
      send('message_delta', { delta: { stop_reason, stop_sequence: null }, usage: { output_tokens: 1 } })
      send('message_stop', {})
      res.end()
    })
  })
  const root = mkdtempSync(join(tmpdir(), 'woodshed-coach-'))
  const dir = join(root, 'student', 'coach-sessions')
  mkdirSync(dir, { recursive: true })
  writeFileSync(join(root, 'student', 'PROFILE.md'), 'Plays guitar.')
  if (seed) writeFileSync(join(dir, 'seeded.json'), JSON.stringify({ id: 'seeded', title: 'Old', created: 1, updated: 1, messages: seed }))
  const mw = middleware({ root, apiKey: 'test', baseURL: api.url })
  const app = await listen((req, res) => mw(req, res, () => res.end()))
  return {
    asked,
    say: async (body) => (await (await fetch(app.url + '/api/coach', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })).text()),
    saved: () => JSON.parse(readFileSync(join(dir, readdirSync(dir).find((f) => /^[a-z0-9-]+\.json$/.test(f))), 'utf8')).messages,
    close: () => { app.s.close(); api.s.close() },
  }
}
const think = (signature) => ({ type: 'thinking', thinking: '', signature })
const read = (id) => ({ type: 'tool_use', id, name: 'read_file', input: { path: 'student/PROFILE.md' } })
const say = (text) => ({ type: 'text', text })
// nothing already sent may change when a request adds to it
const assertAppendOnly = (asked) => asked.slice(1).forEach((next, i) => {
  const { messages, system, tools } = asked[i]
  assert.deepEqual(next.messages.slice(0, messages.length), messages)
  assert.deepEqual([next.system, next.tools], [system, tools])
})

test('a turn with a photo and tools only ever adds to what was sent', async () => {
  const c = await coach([
    { content: [think('a'), read('t1')], stop_reason: 'tool_use' },
    { content: [think('b'), read('t2')], stop_reason: 'tool_use' },
    { content: [think('c'), say('Nice hand shape.')], stop_reason: 'end_turn' },
  ])
  try {
    const out = await c.say({ message: 'How is my hand?', model: 'claude-opus-5-6', image: { media_type: 'image/png', data: 'aGk=' } })
    assert.match(out, /Nice hand shape/)
    assert.deepEqual(c.asked.map((r) => r.model), Array(3).fill('claude-opus-5-6'))
    assert.equal(c.asked[2].messages[0].content[0].type, 'image')
    assert.equal(c.asked[2].messages[1].content[0].signature, 'a')
    assertAppendOnly(c.asked)
    assert.doesNotMatch(JSON.stringify(c.saved()), /"thinking"|aGk=/)
  } finally { c.close() }
})

test('a long conversation keeps one window for the whole turn and never starts on a stray tool result', async () => {
  const seed = []
  for (let i = 0; i < 20; i++) seed.push({ role: 'user', content: 'q' + i }, { role: 'assistant', content: [read('s' + i)] }, { role: 'user', content: [{ type: 'tool_result', tool_use_id: 's' + i, content: 'ok' }] }, { role: 'assistant', content: [say('a' + i)] })
  const c = await coach([
    { content: [think('a'), read('t1')], stop_reason: 'tool_use' },
    { content: [say('Done.')], stop_reason: 'end_turn' },
  ], seed)
  try {
    await c.say({ message: 'Again', sessionId: 'seeded' })
    assert.equal(c.asked[0].model, 'claude-sonnet-5-6')
    assert.equal(typeof c.asked[0].messages[0].content, 'string')
    assert.ok(c.asked[0].messages.length <= 40)
    assertAppendOnly(c.asked)
  } finally { c.close() }
})

test('a declined answer is reported and kept out of the transcript', async () => {
  const c = await coach([{ content: [think('a'), read('t1')], stop_reason: 'refusal' }])
  try {
    assert.match(await c.say({ message: 'Hm' }), /declined to answer/)
    assert.deepEqual(c.saved().map((m) => m.role), ['user'])
  } finally { c.close() }
})
