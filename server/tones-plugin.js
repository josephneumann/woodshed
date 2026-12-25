// Saved tones: student/tone-presets.json
//   GET    /api/tones        every saved tone
//   POST   /api/tones        save one: a board (tools/rig.js) with a name
//   DELETE /api/tones/<id>   forget one
// One tone at a time, so that a page left open can never write over what the Instructor
// saved since. The Instructor saves through addTone() below (server/tone-tools.js).
// Exports a Vite plugin and a named middleware(opts) for server/serve.js, which adds sign-in.

import { readFileSync, writeFileSync, mkdirSync, renameSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { randomBytes } from 'node:crypto'

const DATA_REL = 'student/tone-presets.json'
const MAX_BYTES = 64 * 1024

export function today() {
  const d = new Date(), p = n => String(n).padStart(2, '0')
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate())
}

// no file yet is an empty shelf; a file that cannot be read is an error, never a reason to start over
export function readTones(root) {
  let raw
  try { raw = readFileSync(resolve(root, DATA_REL), 'utf8') } catch (e) { if (e.code === 'ENOENT') return { version: 1, presets: [] }; throw e }
  const data = JSON.parse(raw)
  if (validate(data)) throw new Error(DATA_REL + ': ' + validate(data))
  return data
}
function writeTones(root, data) {
  const abs = resolve(root, DATA_REL), tmp = abs + '.' + randomBytes(3).toString('hex') + '.tmp'
  mkdirSync(dirname(abs), { recursive: true })
  writeFileSync(tmp, JSON.stringify({ ...data, updated: today() }, null, 2))
  renameSync(tmp, abs)
}
export function validate(data) {
  if (!data || !Array.isArray(data.presets)) return 'presets array required'
  if (data.presets.some(p => !p || !p.id || !p.name)) return 'each preset must have id and name'
  return null
}

// a tone with the name of a saved one takes its place
export function addTone(root, board, createdBy) {
  const name = String((board && board.name) || '').trim()
  if (!name) throw new Error('a tone needs a name')
  const data = readTones(root), at = data.presets.findIndex(p => p.name.trim().toLowerCase() === name.toLowerCase())
  const { guitarId, pickup, volume, tone, chain, ampId, amp, desc } = board
  const preset = { id: at < 0 ? randomBytes(5).toString('hex') : data.presets[at].id, name, desc: String(desc || '').trim(), guitarId, pickup, volume, tone, chain: Array.isArray(chain) ? chain : [], ampId, amp: amp || {}, createdBy, added: today() }
  if (at < 0) data.presets.push(preset); else data.presets[at] = preset
  writeTones(root, data)
  return { preset, replaced: at >= 0 }
}

function json(res, obj, status) {
  res.statusCode = status || 200
  res.setHeader('Content-Type', 'application/json')
  res.end(JSON.stringify(obj))
}

export function middleware(opts) {
  const root = (opts && opts.root) || process.cwd()
  return function tonesMiddleware(req, res, next) {
    const path = (req.url || '').split('?')[0]
    if (path !== '/api/tones' && !path.startsWith('/api/tones/')) return next()
    const answer = work => { try { const out = work(); json(res, out.body, out.status) } catch (e) { json(res, { error: e.message }, 500) } }

    if (path === '/api/tones' && req.method === 'GET') return answer(() => ({ body: readTones(root) }))
    if (path !== '/api/tones' && req.method === 'DELETE') return answer(() => {
      const data = readTones(root), id = path.slice('/api/tones/'.length), presets = data.presets.filter(p => p.id !== id)
      if (presets.length === data.presets.length) return { body: { error: 'No such tone.' }, status: 404 }
      writeTones(root, { ...data, presets })
      return { body: { ok: true } }
    })
    if (path === '/api/tones' && req.method === 'POST') {
      let raw = '', over = false
      req.on('data', c => { if (over) return; raw += c; if (raw.length > MAX_BYTES) { over = true; json(res, { error: 'That is too large for a tone.' }, 413); req.destroy() } })
      req.on('end', () => {
        if (over) return
        let board
        try { board = JSON.parse(raw) } catch (e) { return json(res, { error: 'invalid JSON' }, 400) }
        if (!board || !String(board.name || '').trim()) return json(res, { error: 'A tone needs a name.' }, 400)
        answer(() => ({ body: addTone(root, board, board.createdBy === 'coach' ? 'coach' : 'user') }))
      })
      return
    }
    next()
  }
}

export default function tonesPlugin(opts) {
  return { name: 'woodshed-tones', configureServer(server) { server.middlewares.use(middleware(opts)) } }
}
