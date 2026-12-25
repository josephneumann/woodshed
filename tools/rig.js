/* What the gear can do: the real controls of every amp and pedal, the pickups of every guitar,
   and what makes a board a board. An ES module, so that Tone studio and the server
   (server/tone-tools.js) hold the same idea of the rig.

     controlsFor(item)      the panel of an amp or pedal, in the order you see it
     startSettings(item)    where each control stands before anyone touches it
     pickupsFor(guitar)     the positions of its selector, [] with no pickup
     canSplit(guitar)       whether its humbuckers split
     checkBoard(board,gear) {board, problems}: the board with only what exists, and what was wrong with it
     sameBoard(a,b)         whether two boards sound the same: names and reasons do not count

   A control is {key, kind, …}
     knob    min to max, 0 to 10 unless the real one is marked otherwise
     slider  the same, drawn as a fader
     switch  one of options
     toggle  on or off

   A board is {guitarId, pickup, volume, tone, chain:[{gearId, settings, why}], ampId, amp}
   and may carry a name and a desc. chain runs from the guitar to the amp. pickup may end in " (split)". */

const knob = (key, more) => ({ key, kind: 'knob', min: 0, max: 10, ...more });
const knobs = (...keys) => keys.map(key => knob(key));
const pick = (key, ...options) => ({ key, kind: 'switch', options });
const toggle = key => ({ key, kind: 'toggle' });
const slider = key => ({ key, kind: 'slider', min: -15, max: 15 });

// The first match wins. Read from the makers' own panels, left to right and top to bottom.
const PANELS = [
  // amps
  [/blues\s*(jr|junior)/i, [knob('volume'), toggle('fat'), knob('treble'), knob('bass'), knob('middle'), knob('master'), knob('reverb', { start: 3 })]],
  [/'?57.*champ|champ.*'?57|tweed champ|champ.*(tweed|5f1)/i, [knob('volume', { min: 1, max: 12, start: 4 }), pick('input', '1', '2')]],
  // pedals
  [/polytune|\btu-?\d/i, []],
  [/keeley.*compressor|compressor plus/i, [...knobs('Sustain', 'Level', 'Blend', 'Tone'), pick('Pickups', 'Single coil', 'Humbucker')]],
  [/philosopher/i, knobs('Blend', 'Sustain', 'Volume', 'Grit')],
  [/morning glory/i, [...knobs('Volume', 'Drive', 'Tone'), toggle('Gain')]],
  [/big muff/i, knobs('Volume', 'Tone', 'Sustain')],
  [/uni-?vibe/i, [...knobs('Speed', 'Level', 'Depth'), pick('Voice', 'Chorus', 'Vibrato')]],
  [/boonar/i, [...knobs('Volume', 'Bass to treble', 'Swell', 'Drum speed'), toggle('Head 1'), toggle('Head 2'), toggle('Head 3'), toggle('Head 4')]],
  [/carbon copy/i, [...knobs('Regen', 'Mix', 'Delay'), toggle('Mod')]],
  [/\brv-?6\b/i, [...knobs('E.Level', 'Tone', 'Time'), pick('Mode', 'Room', 'Hall', 'Plate', 'Spring', 'Modulate', 'Dynamic', 'Shimmer', '+Delay')]],
  [/\bge-?7\b/i, ['100', '200', '400', '800', '1.6k', '3.2k', '6.4k', 'Level'].map(slider)],
  [/smart gate/i, [knob('Trigger level'), pick('Band', 'Hiss', 'Mid', 'Full')]],
  [/plumes/i, [...knobs('Level', 'Tone', 'Gain'), pick('Mode', '1 LED', '2 Clean', '3 Silicon')]],
  [/dark star/i, [...knobs('Ctrl 1', 'Ctrl 2', 'Mix', 'Reverb'), pick('Mode', 'Pitch', 'Delay', 'Crush')]],
  [/\brc-?\d/i, []],
  [/cry\s?baby/i, []],
  [/tube screamer|\bts-?9\b/i, knobs('Drive', 'Tone', 'Level')],
  [/crosstown/i, knobs('Tone', 'Gain', 'Vol', 'Body')],
  [/duke of tone/i, [...knobs('Volume', 'Drive', 'Tone'), pick('Mode', 'OD', 'Boost', 'Dist')]],
];
// gear nobody has looked up: what its kind usually has
const USUAL = {
  tuner: [], looper: [], wah: [], compressor: ['Sustain', 'Level'], boost: ['Level'], overdrive: ['Drive', 'Tone', 'Level'], distortion: ['Drive', 'Tone', 'Level'],
  fuzz: ['Fuzz', 'Volume'], modulation: ['Speed', 'Depth'], delay: ['Time', 'Repeats', 'Mix'], reverb: ['Decay', 'Tone', 'Mix'], eq: ['Low', 'Mid', 'High'], gate: ['Threshold'], octave: ['Octave', 'Dry'],
};
const OTHER_AMP = ['volume', 'bass', 'middle', 'treble', 'reverb'];

const specs = item => (item && item.specs) || {};
const nameOf = item => item.name || item.model || item.id;
const same = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();

// "Drive: 4, Tone: 6", as the settings of a pedal are noted in Gear
function noted(item) {
  const out = {};
  if (item.kind === 'amp') { for (const k in specs(item)) out[k] = specs(item)[k]; return out; }
  String(specs(item).settings || '').split(/[,;\n]/).forEach(part => { const m = part.match(/^\s*([^:=]+?)\s*[:=]\s*(.+?)\s*$/); if (m) out[m[1]] = m[2]; });
  return out;
}

export function controlsFor(item) {
  if (!item) return [];
  const text = [item.name, item.brand, item.model].join(' '), known = PANELS.find(([like]) => like.test(text));
  if (known) return known[1];
  if (item.kind === 'amp') return knobs(...OTHER_AMP);
  const own = Object.keys(noted(item));
  return knobs(...(own.length ? own : USUAL[specs(item).type] || ['Level', 'Tone', 'Drive']));
}

const start = c => c.kind === 'toggle' ? false : c.kind === 'switch' ? c.options[0] : c.kind === 'slider' ? 0 : c.start ?? 5;

// one control's value, or undefined if it cannot stand there
function fit(c, value) {
  if (c.kind === 'toggle') return value === true || same(value, 'on') || same(value, 'true') ? true : value === false || same(value, 'off') || same(value, 'false') ? false : undefined;
  if (c.kind === 'switch') return c.options.find(o => same(o, value));
  const n = value === '' || value == null || typeof value === 'boolean' ? NaN : Number(value);
  return n >= c.min && n <= c.max ? Math.round(n * 10) / 10 : undefined;
}

export function startSettings(item) {
  const was = noted(item), out = {};
  controlsFor(item).forEach(c => { const k = Object.keys(was).find(n => same(n, c.key)); out[c.key] = (k && fit(c, was[k])) ?? start(c); });
  return out;
}

export function pickupsFor(guitar) {
  const text = String(specs(guitar).pickups || '').toLowerCase();
  if (!text || /^none\b/.test(text)) return [];
  const layout = text.match(/\b[hs]{1,3}\b/), word = text.match(/\b(one|two|three)\b/);
  const n = layout ? layout[0].length : word ? ['one', 'two', 'three'].indexOf(word[0]) + 1 : 1;
  return [['Neck'], ['Neck', 'Both', 'Bridge'], ['Neck', 'Neck and middle', 'Middle', 'Middle and bridge', 'Bridge']][n - 1];
}
export const canSplit = guitar => /coil.?split|split.?coil/i.test([specs(guitar).pickups, guitar && guitar.notes].join(' '));

const scale = c => c.kind === 'switch' ? c.options.join(' | ') : c.kind === 'toggle' ? 'true | false' : c.min + ' to ' + c.max;
/** The controls as a line of text: "Level 0 to 10, Tone 0 to 10, Mode: 1 LED | 2 Clean | 3 Silicon". */
export const panelText = item => controlsFor(item).map(c => c.key + (c.kind === 'switch' || c.kind === 'toggle' ? ': ' : ' ') + scale(c)).join(', ') || 'no controls to set';

function settle(item, given, problems) {
  given = given && typeof given === 'object' ? given : {};
  const out = startSettings(item), controls = controlsFor(item), missing = [];
  for (const k in given) if (!controls.some(c => same(c.key, k))) problems.push(nameOf(item) + ' has no "' + k + '". It has: ' + panelText(item) + '.');
  controls.forEach(c => {
    const k = Object.keys(given).find(n => same(n, c.key));
    if (k == null) { missing.push(c.key); return; }
    const v = fit(c, given[k]);
    if (v === undefined) problems.push(nameOf(item) + ', ' + c.key + ': ' + JSON.stringify(given[k]) + ' is not possible, it goes ' + scale(c) + '.'); else out[c.key] = v;
  });
  if (missing.length) problems.push(nameOf(item) + ' is missing a setting for ' + missing.join(', ') + '.');
  return out;
}

export function checkBoard(board, gear) {
  const b = board || {}, problems = [], of = kind => gear.filter(g => g.kind === kind), list = kind => of(kind).map(g => g.id).join(', ') || 'none';
  const find = (kind, id) => { const hit = of(kind).find(g => g.id === id); if (!hit) problems.push('There is no ' + kind + ' "' + (id || '') + '". There is: ' + list(kind) + '.'); return hit; };

  const guitar = find('guitar', b.guitarId) || of('guitar')[0], positions = pickupsFor(guitar);
  const split = /\(split\)\s*$/i.test(b.pickup || ''), wanted = String(b.pickup || '').replace(/\s*\(split\)\s*$/i, '');
  const position = positions.find(p => same(p, wanted));
  if (guitar && !positions.length) problems.push(nameOf(guitar) + ' has no pickup, so it cannot run through a board. Pick an electric.');
  else if (guitar && !position) problems.push(nameOf(guitar) + ' has no pickup position "' + wanted + '". It has: ' + positions.join(', ') + '.');
  if (split && !canSplit(guitar)) problems.push((guitar ? nameOf(guitar) : 'This guitar') + ' cannot split its coils.');
  const roll = key => { const v = fit(knob(key), b[key]); if (v === undefined) problems.push('The guitar’s ' + key + ' goes 0 to 10.'); return v ?? (key === 'volume' ? 8 : 7); };

  const chain = [];
  (Array.isArray(b.chain) ? b.chain : []).forEach(c => {
    const pedal = find('pedal', c && c.gearId); if (!pedal) return;
    if (chain.some(x => x.gearId === pedal.id)) { problems.push(nameOf(pedal) + ' is on the board twice, and there is only one.'); return; }
    chain.push({ gearId: pedal.id, settings: settle(pedal, c.settings, problems), ...(c.why && { why: String(c.why).slice(0, 140) }) });
  });
  const amp = find('amp', b.ampId) || of('amp')[0];
  return {
    problems,
    board: {
      ...(b.name && { name: String(b.name).slice(0, 80) }), ...(b.desc && { desc: String(b.desc).slice(0, 280) }), ...(b.createdBy && { createdBy: b.createdBy }),
      guitarId: guitar ? guitar.id : '', pickup: (position || positions[0] || '') + (split && canSplit(guitar) ? ' (split)' : ''), volume: roll('volume'), tone: roll('tone'),
      chain, ampId: amp ? amp.id : '', amp: amp ? settle(amp, b.amp, problems) : {},
    },
  };
}

const sound = b => JSON.stringify([b.guitarId, b.pickup, b.volume, b.tone, b.ampId, Object.entries(b.amp || {}).sort(), (b.chain || []).map(c => [c.gearId, Object.entries(c.settings || {}).sort()])]);
export const sameBoard = (a, b) => sound(a) === sound(b);
