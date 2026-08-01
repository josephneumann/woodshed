import { defineConfig, loadEnv } from 'vite'
import { resolve } from 'node:path'
import { readdirSync, readFileSync, copyFileSync, mkdirSync } from 'node:fs'
import coachPlugin from './server/coach-plugin.js'
import repertoirePlugin from './server/repertoire-plugin.js'
import tonesPlugin from './server/tones-plugin.js'
import gearPlugin from './server/gear-plugin.js'
import identityPlugin from './server/identity-plugin.js'
import statsPlugin from './server/stats-plugin.js'
import licksPlugin from './server/licks-plugin.js'
import sessionsPlugin from './server/sessions-plugin.js'

// The shared layer is CLASSIC scripts referenced by <script src> (by design — see
// theory.js header). Vite leaves those references untouched and does NOT copy the
// files, so a production build must carry them over verbatim.
function discoverClassicScripts(root) {
  const toolsDir = resolve(root, 'tools')
  const scripts = new Set()
  const add = (src) => {
    if (/^[a-z0-9._-]+\.js$/i.test(src)) scripts.add(src)
  }
  for (const f of readdirSync(toolsDir).filter((name) => name.endsWith('.html'))) {
    const html = readFileSync(resolve(toolsDir, f), 'utf8')
    const re = /<script\b([^>]*)\bsrc=["']([^"']+)["']([^>]*)>/gi
    let m
    while ((m = re.exec(html))) {
      const attrs = (m[1] + ' ' + m[3]).toLowerCase()
      if (!/\btype=["']module["']/.test(attrs)) add(m[2])
    }
  }
  // Runtime-loaded classic scripts, e.g. header.js injects coach.js and mic.js.
  for (const f of Array.from(scripts)) {
    const js = readFileSync(resolve(toolsDir, f), 'utf8')
    const re = /\bsrc\s*=\s*["']([^"']+\.js)["']/gi
    let m
    while ((m = re.exec(js))) add(m[1])
  }
  return Array.from(scripts).sort()
}
function copyClassicScripts(root) {
  return {
    name: 'woodshed-copy-classic-scripts',
    apply: 'build',
    closeBundle() {
      const out = resolve(root, 'dist', 'tools')
      mkdirSync(out, { recursive: true })
      for (const f of discoverClassicScripts(root)) copyFileSync(resolve(root, 'tools', f), resolve(out, f))
    },
  }
}

// Project root is the web root (tools/ fetch ../student/*.json, ../reference/*.json, etc.),
// so we serve the whole repo and treat each tools/*.html as a multi-page entry point.
const root = import.meta.dirname
const toolPages = Object.fromEntries(
  readdirSync(resolve(root, 'tools'))
    .filter((f) => f.endsWith('.html'))
    .map((f) => [f.replace(/\.html$/, ''), resolve(root, 'tools', f)]),
)

export default defineConfig(({ mode }) => {
  // Read .env (all keys, no VITE_ prefix filter) so ANTHROPIC_API_KEY stays server-side.
  const env = loadEnv(mode, root, '')
  return {
    appType: 'mpa', // multi-page: no SPA history fallback
    plugins: [coachPlugin({ apiKey: env.ANTHROPIC_API_KEY, root }), repertoirePlugin({ root }), tonesPlugin({ root }), gearPlugin({ root }), identityPlugin({ root }), statsPlugin({ root }), licksPlugin({ root }), sessionsPlugin({ root }), copyClassicScripts(root)],
    server: {
      port: Number(process.env.PORT) || 5173,
      strictPort: !process.env.PORT, // pinned to 5173 by default; preview/CI can override via PORT
    },
    build: {
      rollupOptions: {
        // analyze.js is dynamically imported by coach.js (a classic script the
        // bundler can't see through), so emit it as a stable-named ESM entry —
        // its heavy deps (Basic Pitch / TF.js) become ordinary hashed chunks.
        input: { ...toolPages, analyze: resolve(root, 'tools', 'analyze.js') },
        output: {
          entryFileNames: (chunk) => (chunk.name === 'analyze' ? 'tools/analyze.js' : 'assets/[name]-[hash].js'),
        },
      },
      outDir: 'dist',
    },
  }
})
