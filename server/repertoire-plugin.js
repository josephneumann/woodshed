// Repertoire queue API — GET/PUT /api/repertoire  +  POST /api/repertoire/upload
// Exports a default Vite plugin AND a named middleware(opts) per the shared
// middleware contract (standalone prod server mounts the named export).
// No auth here — the prod server layer adds it.

import { readFileSync, writeFileSync, mkdirSync, renameSync } from 'node:fs'
import { resolve, dirname, sep } from 'node:path'
import { createHash, randomBytes } from 'node:crypto'

const DATA_REL = 'student/repertoire.json'
const MAX_BYTES = 2 * 1024 * 1024   // cap the JSON PUT body so a huge post can't buffer unbounded
const ITEM_STATUSES = new Set(['learning', 'queued', 'paused', 'performing', 'retired'])
const SECTION_STATUSES = new Set(['queued', 'learning', 'done'])

function today() {
  const d = new Date()
  const p = n => String(n).padStart(2, '0')
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate())
}

function dataPath(root) {
  return resolve(root, DATA_REL)
}

export function computeRev(raw) {
  return createHash('sha256').update(String(raw || '')).digest('hex').slice(0, 16)
}

export function currentRev(root) {
  try { return computeRev(readFileSync(dataPath(root), 'utf8')) }
  catch (e) { return null }
}

function isObj(x) { return !!x && typeof x === 'object' && !Array.isArray(x) }
function cleanStr(x) { return String(x == null ? '' : x).trim() }
function numOrUndef(x) {
  const n = Number(x)
  return Number.isFinite(n) ? n : undefined
}
function validAssetPath(p, prefix) {
  if (!p) return true
  const s = String(p)
  return s.startsWith(prefix) && !s.includes('..') && !s.includes('\\') && !s.includes('\0')
}
function validHttpUrl(p) {
  if (!p) return true
  return /^https?:\/\//i.test(String(p))
}

function normalizeLadder(ladder) {
  if (!Array.isArray(ladder)) return []
  return ladder.filter(isObj).map((e) => {
    const bpm = numOrUndef(e.bpm)
    const out = { ...e }
    out.bpm = bpm == null ? 0 : Math.round(bpm)
    out.date = cleanStr(e.date || today())
    out.clean = e.clean !== false
    return out
  }).filter((e) => e.bpm > 0)
}

// saved loops of the lesson video: {name, start, end, video, tab}; tab is text, see tools/phrase.js
function normalizeLoops(loops) {
  if (!Array.isArray(loops)) return []
  return loops.filter(isObj).map((l) => ({
    ...l, name: cleanStr(l.name) || 'Loop', video: cleanStr(l.video),
    start: +Number(l.start).toFixed(2), end: +Number(l.end).toFixed(2),
  })).filter((l) => l.video && l.start >= 0 && l.end > l.start)
}

function normalizeSection(sec) {
  sec = isObj(sec) ? sec : {}
  const out = { ...sec }
  out.name = cleanStr(out.name)
  out.status = SECTION_STATUSES.has(out.status) ? out.status : 'queued'
  if (!out.name) out.name = 'Untitled section'
  const target = numOrUndef(out.targetBpm)
  if (target && target > 0) out.targetBpm = Math.round(target)
  else delete out.targetBpm
  for (const k of ['loopA', 'loopB']) {
    const n = numOrUndef(out[k])
    if (n != null && n >= 0) out[k] = +n.toFixed(2)
    else delete out[k]
  }
  if (out.loopA != null && out.loopB != null && out.loopB <= out.loopA) delete out.loopB
  out.ladder = normalizeLadder(out.ladder)
  if (out.loops != null) out.loops = normalizeLoops(out.loops)
  if (out.notes != null) out.notes = cleanStr(out.notes)
  return out
}

function normalizeItem(item) {
  item = isObj(item) ? item : {}
  const out = { ...item }
  out.id = cleanStr(out.id)
  out.title = cleanStr(out.title)
  out.artist = cleanStr(out.artist)
  out.url = cleanStr(out.url)
  out.backingUrl = cleanStr(out.backingUrl || out.backingTrackUrl)
  delete out.backingTrackUrl
  out.source = cleanStr(out.source)
  out.status = ITEM_STATUSES.has(out.status) ? out.status : 'queued'
  out.sections = Array.isArray(out.sections) ? out.sections.map(normalizeSection) : []
  out.why = cleanStr(out.why)
  out.notes = cleanStr(out.notes)
  out.added = cleanStr(out.added)
  if (out.audio != null) out.audio = cleanStr(out.audio)
  if (Array.isArray(out.charts)) {
    out.charts = out.charts.filter(isObj).map((c) => ({ ...c, name: cleanStr(c.name), path: cleanStr(c.path) })).filter((c) => c.path)
  } else {
    delete out.charts
  }
  return out
}

export function normalizeData(body) {
  body = isObj(body) ? body : {}
  const out = { ...body }
  delete out._rev
  out.version = Number.isFinite(Number(out.version)) ? Number(out.version) : 1
  out.updated = cleanStr(out.updated)
  out.items = Array.isArray(out.items) ? out.items.map(normalizeItem) : []
  return out
}

function withRev(data, rev) {
  return rev ? { ...data, _rev: rev } : data
}

function loadData(root) {
  try {
    const raw = readFileSync(dataPath(root), 'utf8')
    return withRev(normalizeData(JSON.parse(raw)), computeRev(raw))
  } catch (e) {
    return { version: 1, updated: today(), items: [] }
  }
}

export function validate(body) {
  if (!isObj(body)) return 'object body required'
  if (!Array.isArray(body.items)) return 'items array required'
  for (const item of body.items) {
    if (!isObj(item)) return 'each item must be an object'
    if (!cleanStr(item.id) || !cleanStr(item.title)) return 'each item must have id and title'
    if (item.status != null && !ITEM_STATUSES.has(item.status)) return `invalid item status: ${item.status}`
    if (item.backingUrl && !validHttpUrl(item.backingUrl)) return 'backingUrl must be an http(s) URL'
    if (item.audio && !validAssetPath(item.audio, 'student/song-audio/')) return 'audio path must live under student/song-audio/'
    if (item.charts != null && !Array.isArray(item.charts)) return 'charts must be an array'
    for (const c of item.charts || []) {
      if (!isObj(c) || !validAssetPath(c.path, 'student/charts/')) return 'chart paths must live under student/charts/'
    }
    if (item.sections != null && !Array.isArray(item.sections)) return 'sections must be an array'
    for (const sec of item.sections || []) {
      if (!isObj(sec)) return 'each section must be an object'
      if (!cleanStr(sec.name)) return 'each section must have a name'
      if (sec.status != null && !SECTION_STATUSES.has(sec.status)) return `invalid section status: ${sec.status}`
      if (sec.targetBpm != null) {
        const bpm = numOrUndef(sec.targetBpm)
        if (!bpm || bpm < 20 || bpm > 320) return 'section targetBpm must be 20-320'
      }
      for (const k of ['loopA', 'loopB']) {
        if (sec[k] != null) {
          const n = numOrUndef(sec[k])
          if (n == null || n < 0) return `${k} must be a non-negative number`
        }
      }
      if (sec.loopA != null && sec.loopB != null && Number(sec.loopB) <= Number(sec.loopA)) return 'section loopB must be after loopA'
      if (sec.loops != null && !Array.isArray(sec.loops)) return 'section loops must be an array'
      for (const l of sec.loops || []) {
        if (!isObj(l) || !cleanStr(l.video)) return 'each loop must name its video'
        if (!(numOrUndef(l.start) >= 0) || !(numOrUndef(l.end) > numOrUndef(l.start))) return 'each loop must end after it starts'
        if (l.tab != null && typeof l.tab !== 'string') return 'a loop tab must be text'
      }
      if (sec.ladder != null && !Array.isArray(sec.ladder)) return 'section ladder must be an array'
      for (const e of sec.ladder || []) {
        if (!isObj(e) || !(numOrUndef(e.bpm) > 0)) return 'ladder entries need a positive bpm'
      }
    }
  }
  return null
}

function saveData(root, data) {
  data = normalizeData(data)
  data.updated = today()
  const abs = dataPath(root)
  mkdirSync(dirname(abs), { recursive: true })
  const tmp = abs + '.tmp-' + process.pid + '-' + randomBytes(3).toString('hex')
  writeFileSync(tmp, JSON.stringify(data, null, 2))
  renameSync(tmp, abs)
  return loadData(root)
}

function json(res, obj, status) {
  res.statusCode = status || 200
  res.setHeader('Content-Type', 'application/json')
  res.end(JSON.stringify(obj))
}

// ---------- upload ----------
// Accepts JSON {name, mime, data(base64)}. Audio → student/song-audio/, charts
// (image/pdf) → student/charts/. Filenames are stripped to [a-z0-9-_.] (traversal-proof)
// and stamped with the local date. Mirrors coach-plugin's acceptImage/handleUpload style,
// including a body-size cap enforced on the request stream so a huge post can't buffer.
const AUDIO_MIME = {
  'audio/mpeg': 'mp3', 'audio/mp3': 'mp3',
  'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/wave': 'wav',
  'audio/webm': 'webm',
  'audio/ogg': 'ogg',
  'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/aac': 'aac', 'audio/flac': 'flac',
}
const CHART_MIME = {
  'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif',
  'application/pdf': 'pdf',
}
// ~25MB decoded → base64 inflates ~4/3, so cap the raw request body a bit above that.
const DECODED_CAP = 25 * 1024 * 1024
const BODY_CAP = Math.ceil(DECODED_CAP * 4 / 3) + (1 << 20)  // base64 overhead + JSON envelope slack

// Strip a client-supplied filename to a safe stem: lowercase, only [a-z0-9-_.],
// no leading dots (so ".." / hidden files are impossible), length-capped. Never
// keeps a client-supplied extension — the caller appends the mime-derived one.
function safeStem(name) {
  let base = String(name || '').split(/[\\/]/).pop()   // drop any path portion
  base = base.replace(/\.[^.]*$/, '')                  // drop the extension
  base = base.toLowerCase().replace(/[^a-z0-9-_.]+/g, '-').replace(/^[.\-_]+|[.\-_]+$/g, '')
  base = base.slice(0, 48)
  return base || 'clip'
}

function stamp() {
  const d = new Date(), p = n => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`
}

function handleUpload(root, req, res) {
  let raw = ''
  let size = 0
  let aborted = false
  req.on('data', (c) => {
    if (aborted) return
    size += c.length
    if (size > BODY_CAP) {
      aborted = true
      json(res, { ok: false, error: 'upload exceeds ~25MB cap' }, 413)
      try { req.destroy() } catch (_) {}
      return
    }
    raw += c
  })
  req.on('end', () => {
    if (aborted) return
    let body
    try { body = JSON.parse(raw || '{}') } catch (e) { json(res, { ok: false, error: 'invalid JSON' }, 400); return }
    const mime = String(body.mime || '').toLowerCase()
    const b64 = typeof body.data === 'string' ? body.data : ''
    if (!b64) { json(res, { ok: false, error: 'no data' }, 400); return }

    let subdir, ext
    if (AUDIO_MIME[mime]) { subdir = 'song-audio'; ext = AUDIO_MIME[mime] }
    else if (CHART_MIME[mime]) { subdir = 'charts'; ext = CHART_MIME[mime] }
    else { json(res, { ok: false, error: 'unsupported mime: ' + (mime || 'unknown') }, 415); return }

    let buf
    try { buf = Buffer.from(b64, 'base64') } catch (e) { json(res, { ok: false, error: 'could not decode data' }, 400); return }
    if (!buf.length) { json(res, { ok: false, error: 'empty file' }, 400); return }
    if (buf.length > DECODED_CAP) { json(res, { ok: false, error: 'file exceeds ~25MB decoded' }, 413); return }

    try {
      const dir = resolve(root, 'student', subdir)
      mkdirSync(dir, { recursive: true })
      // random suffix so two uploads in the SAME second (same stem) don't overwrite each other
      const fname = stamp() + '-' + safeStem(body.name) + '-' + randomBytes(3).toString('hex') + '.' + ext
      const abs = resolve(dir, fname)
      // defence-in-depth: confirm the resolved path is still inside the target dir
      const dirWithSep = dir.endsWith(sep) ? dir : dir + sep
      if (abs !== dir && !abs.startsWith(dirWithSep)) { json(res, { ok: false, error: 'bad path' }, 400); return }
      writeFileSync(abs, buf)
      json(res, { ok: true, path: 'student/' + subdir + '/' + fname })
    } catch (e) {
      json(res, { ok: false, error: 'save failed: ' + (e && e.message ? e.message : String(e)) }, 500)
    }
  })
}

// Named export — connect-style middleware, full path check (no prefix stripping).
export function middleware(opts) {
  opts = opts || {}
  const root = opts.root || process.cwd()

  return function repertoireMiddleware(req, res, next) {
    const url = (req.url || '').split('?')[0]

    // upload endpoint (audio + charts)
    if (url === '/api/repertoire/upload') {
      if (req.method === 'POST') { handleUpload(root, req, res); return }
      json(res, { ok: false, error: 'method not allowed' }, 405)
      return
    }

    if (url !== '/api/repertoire') return next()

    if (req.method === 'GET') {
      json(res, loadData(root))
      return
    }

    if (req.method === 'PUT' || req.method === 'POST') {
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
        const rev = currentRev(root)
        if (rev && body._rev !== rev) {
          json(res, { error: 'repertoire changed elsewhere; reload before saving', currentRev: rev }, 409)
          return
        }
        const err = validate(body)
        if (err) { json(res, { error: err }, 400); return }
        try {
          const saved = saveData(root, body)
          json(res, { ok: true, updated: saved.updated, _rev: saved._rev })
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
export default function repertoirePlugin(opts) {
  opts = opts || {}
  const root = opts.root || process.cwd()
  return {
    name: 'woodshed-repertoire',
    configureServer(server) {
      server.middlewares.use(middleware({ root }))
    },
  }
}
