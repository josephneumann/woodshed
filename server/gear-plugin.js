// Gear inventory API — GET/PUT /api/gear, and PATCH {currentGuitarId} to change only the
// guitar in hand, so a page that knows just the guitar never writes back an old gear list
// Exports a default Vite plugin AND a named middleware(opts) per the shared
// middleware contract (standalone prod server mounts the named export).
// Mirrors server/tones-plugin.js exactly so serve.js can mount it the same way.
// No auth here — the prod server layer adds it.

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { resolve, dirname } from 'node:path'

const DATA_REL = 'student/gear.json'
const MAX_BYTES = 2 * 1024 * 1024   // cap the JSON PUT body so a huge post can't buffer unbounded

function today() {
  const d = new Date()
  const p = n => String(n).padStart(2, '0')
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate())
}

// no file yet is an empty rig; a file that cannot be read is an error, never a reason to start over
export function loadData(root) {
  let raw
  try { raw = readFileSync(resolve(root, DATA_REL), 'utf8') }
  catch (e) { if (e.code === 'ENOENT') return { updated: today(), currentGuitarId: '', gear: [] }; throw e }
  return JSON.parse(raw)
}

export function validate(body) {
  if (!body || !Array.isArray(body.gear)) return 'gear array required'
  for (const item of body.gear) {
    if (!item.id || !item.name || !item.kind) return 'each item must have id, name and kind'
  }
  return null
}

function saveData(root, data) {
  data.updated = today()
  const abs = resolve(root, DATA_REL)
  mkdirSync(dirname(abs), { recursive: true })
  writeFileSync(abs, JSON.stringify(data, null, 2))
}

function json(res, obj, status) {
  res.statusCode = status || 200
  res.setHeader('Content-Type', 'application/json')
  res.end(JSON.stringify(obj))
}

// Named export — connect-style middleware, full path check (no prefix stripping).
export function middleware(opts) {
  opts = opts || {}
  const root = opts.root || process.cwd()

  return function gearMiddleware(req, res, next) {
    const url = (req.url || '').split('?')[0]
    if (url !== '/api/gear') return next()

    if (req.method === 'GET') {
      try { json(res, loadData(root)) } catch (e) { json(res, { error: DATA_REL + ' cannot be read: ' + e.message }, 500) }
      return
    }

    if (req.method === 'PUT' || req.method === 'PATCH') {
      let raw = ''
      let over = false
      req.on('data', c => {
        if (over) return
        raw += c
        if (raw.length > MAX_BYTES) { over = true; json(res, { error: 'payload too large (max ~2MB)' }, 413); try { req.destroy() } catch (_) {} }
      })
      req.on('end', () => {
        if (over) return
        let body
        try { body = JSON.parse(raw || '{}') } catch (e) { json(res, { error: 'invalid JSON' }, 400); return }
        try {
          if (req.method === 'PATCH') body = { ...loadData(root), currentGuitarId: String(body.currentGuitarId || '') }
          const err = validate(body)
          if (err) { json(res, { error: err }, 400); return }
          saveData(root, body)
          json(res, { ok: true, updated: body.updated })
        } catch (e) {
          json(res, { error: 'write failed: ' + (e && e.message ? e.message : String(e)) }, 500)
        }
      })
      req.on('error', () => { if (!over) { over = true; try { req.destroy() } catch (_) {} } })
      return
    }

    next()
  }
}

// Default export — Vite plugin that mounts the middleware on the dev server.
export default function gearPlugin(opts) {
  opts = opts || {}
  const root = opts.root || process.cwd()
  return {
    name: 'woodshed-gear',
    configureServer(server) {
      server.middlewares.use(middleware({ root }))
    },
  }
}
