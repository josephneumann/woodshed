/* The tab of one loop, timed to its lesson video.
   Plain classic script. Provides the global WoodshedPhrase:
     parse(text)          {attacks, chords, cues, error}: see the format below
     at(list, t)          index of the last entry that has started by t, or -1
     shift(text, by)      the same tab, every time moved by that many seconds
     tab(phrase, loop)    the tab as SVG markup, laid out in time from loop.start to loop.end

   One attack to a line, at its second in the video:
     436.42 A9/11:3          string (E A D G B e), fret, then the finger after a colon (1 to 4, or T)
     439.50 D11:3 G9:1       notes struck together
     441.90 Gh6:3            h hammer, p pull, / and \ slide; after the fret, b bend, ~ vibrato, \ slide off
     438.50 x                a muted strum; Ax mutes one string
   Two more lines belong to the attack below them:
     [C#m]                   the chord from here
     > Bar both strings.     a short cue from here */
const WoodshedPhrase = (function () {
  const STRINGS = 'EADGBe';
  const NOTE = /^([EADGBe])([hp\/\\]?)(x|\d{1,2})(?:([hp\/\\])(\d{1,2})|([b~\\]))?(?::([1-4T]))?$/;
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function note(word) {
    const m = NOTE.exec(word);
    if (!m) return null;
    const fret = +(m[5] || m[3]);   // where the finger ends up
    if (fret > 24) return null;
    return { s: STRINGS.indexOf(m[1]), f: m[3] === 'x' ? null : fret, finger: m[7] || '', lead: !!m[2], text: m[2] + m[3] + (m[4] || '') + (m[5] || '') + (m[6] || '') };
  }
  function parse(text) {
    const attacks = [], chords = [], cues = [];
    let chord = '', cue = '', error = '';
    String(text || '').split('\n').forEach((raw, i) => {
      const line = raw.trim(), bad = why => { error = error || 'Line ' + (i + 1) + ': ' + why; };
      if (!line) return;
      if (line[0] === '>') { cue = line.slice(1).trim(); return; }
      const name = /^\[(.+)\]$/.exec(line);
      if (name) { chord = name[1].trim(); return; }
      const [time, ...words] = line.split(/\s+/), at = Number(time);
      if (!/^\d+(\.\d+)?$/.test(time)) { bad('start with a time in seconds.'); return; }
      if (attacks.length && at <= attacks[attacks.length - 1].at) { bad('this time is not after the one above.'); return; }
      const notes = words[0] === 'x' && words.length === 1 ? [...STRINGS].map((_, s) => ({ s, f: null, finger: '', lead: false, text: 'x' })) : words.map(note);
      if (!notes.length) { bad('add the notes, such as D11:3 G9:1.'); return; }
      if (notes.includes(null)) { bad('“' + words[notes.indexOf(null)] + '” is not a note. Write one like G9:1.'); return; }
      attacks.push({ at, notes });
      if (chord) { chords.push({ at, name: chord }); chord = ''; }
      if (cue) { cues.push({ at, text: cue }); cue = ''; }
    });
    return { attacks, chords, cues, error };
  }
  function at(list, t) {
    let i = list.length - 1;
    while (i >= 0 && list[i].at > t) i--;
    return i;
  }
  const shift = (text, by) => text.replace(/^([ \t]*)(\d+(?:\.\d+)?)(?=\s|$)/gm, (_, gap, t) => gap + Math.max(0, +t + by).toFixed(2));

  const TOP = 38, GAP = 21;
  function tab(phrase, loop) {
    const x = t => (100 * (t - loop.start) / (loop.end - loop.start)).toFixed(2) + '%';
    const y = s => TOP + (5 - s) * GAP, inside = e => e.at >= loop.start && e.at < loop.end;
    return [...STRINGS].map((_, s) => `<line class="string" x1="0" x2="100%" y1="${y(s)}" y2="${y(s)}"/>`).join('')
      + phrase.chords.filter(inside).map(c => `<text class="chord" x="${x(c.at)}" y="14">${esc(c.name)}</text>`).join('')
      + phrase.attacks.map((a, i) => inside(a) ? `<g data-attack="${i}">${a.notes.map(n => `<text${n.lead ? ' class="lead"' : ''} x="${x(a.at)}" y="${y(n.s)}">${esc(n.text)}</text>`).join('')}</g>` : '').join('')
      + `<line class="head" x1="0" x2="0" y1="${TOP - 12}" y2="${TOP + 5 * GAP + 12}"/>`;
  }
  return { parse, at, shift, tab, height: TOP + 5 * GAP + 16 };
})();
