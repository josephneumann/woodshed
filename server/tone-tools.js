// The Instructor's tone bench: the three tools it consults on a sound with.
//   open_tone_bench   how to do this well (reference/tone-consulting.md) and the rig as it really is
//   set_tone_board    puts a board on Tone studio, where the student sees it being built
//   save_tone         keeps a board in the saved tones
// A board is checked against the gear before anyone sees it (tools/rig.js), so a pedal the
// student does not own or a knob it does not have goes back to the Instructor, not on the page.

import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { checkBoard, panelText, pickupsFor, canSplit } from '../tools/rig.js'
import { loadData as readGear } from './gear-plugin.js'
import { readTones, addTone } from './tones-plugin.js'

const SETTINGS = { type: 'object', description: 'Every control the bench lists for it, by the same name: numbers for knobs and sliders, one of the options for a switch, true or false for a toggle.', additionalProperties: { type: ['number', 'string', 'boolean'] } }
const BOARD = {
  name: { type: 'string', description: 'What to call it, 2 to 5 words, such as "Slow Dancing lead". Keep the name while you refine the same tone.' },
  desc: { type: 'string', description: 'One sentence for the page, under 160 characters: what this sounds like and what it is for.' },
  guitarId: { type: 'string', description: 'Id of the guitar.' },
  pickup: { type: 'string', description: 'A pickup position the bench lists for that guitar. Add " (split)" for split coils.' },
  volume: { type: 'number', description: 'The guitar’s volume, 0 to 10.' },
  tone: { type: 'number', description: 'The guitar’s tone, 0 to 10.' },
  chain: {
    type: 'array', description: 'The pedals in signal order, guitar first, amp last. [] is straight into the amp.',
    items: { type: 'object', properties: { gearId: { type: 'string' }, settings: SETTINGS, why: { type: 'string', description: 'What it adds to this sound, in under 60 characters. Shown under the pedal.' } }, required: ['gearId', 'settings', 'why'] },
  },
  ampId: { type: 'string', description: 'Id of the amp.' },
  amp: SETTINGS,
}
const board = (required) => ({ type: 'object', properties: BOARD, required })

export const TONE_TOOLS = [
  {
    name: 'open_tone_bench',
    description: 'Call this first whenever the talk turns to tone, sound, amp or pedal settings, or a board, on any page. Returns how to consult on a tone, plus the student’s guitars, amps and pedals with their real controls and ids, the sound they are after, and their saved tones. Once in a conversation is enough, unless the gear changed. The board as it stands now is in context.tone.',
    input_schema: { type: 'object', properties: {} },
  },
  {
    name: 'set_tone_board',
    description: 'Build a board in Tone studio. The student watches the pedals land, the cable connect and the knobs turn, and can put their own board back with one button, so do this without asking first. Always pass the whole board, also when you change one knob. A board that does not match the gear is refused with the reasons and nothing changes on the page.',
    input_schema: board(['name', 'desc', 'guitarId', 'pickup', 'volume', 'tone', 'chain', 'ampId', 'amp']),
  },
  {
    name: 'save_tone',
    description: 'Keep a board in the saved tones, only once the student says to keep it. Pass the board to keep: context.tone if they have turned knobs since you built it. A name that is already saved is replaced, so use a new name unless they want that.',
    input_schema: board(['name', 'desc', 'guitarId', 'pickup', 'volume', 'tone', 'chain', 'ampId', 'amp']),
  },
]

const read = (root, path) => { try { return readFileSync(resolve(root, path), 'utf8') } catch (e) { return '' } }

function bench(root) {
  const data = readGear(root), of = (kind) => data.gear.filter((g) => g.kind === kind)
  const about = (g) => [[g.brand, g.model].filter(Boolean).join(' '), g.notes || g.blurb].filter(Boolean).join('. ')
  const lines = (kind, detail) => of(kind).map((g) => `- ${g.id}: ${g.name || g.model}. ${detail(g)}\n  ${about(g)}`).join('\n') || '- none in the gear list'
  let mine = {}
  try { mine = JSON.parse(read(root, 'student/sound-identity.json')) } catch (e) { /* not written yet */ }
  const saved = readTones(root).presets
  return [
    read(root, 'reference/tone-consulting.md').trim(),
    '# The rig\n\n## Guitars\n' + lines('guitar', (g) => (g.id === data.currentGuitarId ? 'IN THEIR HANDS NOW. ' : '') + (pickupsFor(g).length ? 'Pickup: ' + pickupsFor(g).join(' | ') + (canSplit(g) ? ', each can take " (split)"' : '') + '.' : 'No pickup: cannot run through the board.')),
    '## Amps\n' + lines('amp', (g) => 'Controls: ' + panelText(g) + '.'),
    '## Pedals\n' + lines('pedal', (g) => `(${(g.specs && g.specs.type) || 'other'}) Controls: ${panelText(g)}.`),
    '# The sound they are after\n\n' + ([mine.statement, (mine.tonewords || []).length && 'Words: ' + mine.tonewords.join(', '), (mine.influences || []).length && 'Players: ' + mine.influences.map((i) => i.artist + (i.why ? ' (' + i.why + ')' : '')).join('; ')].filter(Boolean).join('\n') || 'Not written down yet.'),
    '# Saved tones\n\n' + (saved.map((p) => `- ${p.name}${p.desc ? ': ' + p.desc : ''}`).join('\n') || 'None yet.'),
  ].join('\n\n')
}

function checked(root, input) {
  const out = checkBoard(input, readGear(root).gear)
  for (const k of ['name', 'desc']) if (!String((input && input[k]) || '').trim()) out.problems.push('The board needs a ' + k + '.')
  if (out.problems.length) throw new Error('Nothing changed. Fix this and send the whole board again:\n- ' + out.problems.join('\n- '))
  return out.board
}

export function runToneTool(name, input, { root, emit }) {
  if (name === 'open_tone_bench') return bench(root)
  if (name === 'set_tone_board') {
    const b = checked(root, input)
    emit && emit({ type: 'client', action: 'toneBoard', board: { ...b, createdBy: 'coach' } })
    return '"' + b.name + '" is on the board in Tone studio: ' + (b.chain.map((c) => c.gearId).join(', ') || 'no pedals') + ', into ' + b.ampId + '. It is not saved. The page shows every setting, so do not list them all again.'
  }
  if (name === 'save_tone') {
    const { preset, replaced } = addTone(root, checked(root, input), 'coach')
    emit && emit({ type: 'client', action: 'fileChanged', path: 'student/tone-presets.json' })
    return (replaced ? 'Saved over the tone already called "' : 'Saved "') + preset.name + '". It is in the list on Tone studio.'
  }
  throw new Error('unknown tool: ' + name)
}
