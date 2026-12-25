/* The controls of a pedal or an amp, drawn in fine lines. An ES module for Tone studio.

     makeControl(control, value, onChange)   control is one of controlsFor() in rig.js
   returns the element, with
     .turn(from)   show it moving from an earlier value to the one it has now

   A knob or fader: drag up and down (Shift for fine), scroll, arrow keys, or click the number and type. */

const NS = 'http://www.w3.org/2000/svg', A0 = -120, A1 = 120;   // the sweep of a knob, in degrees from the top
const tenth = v => Math.round(v * 10) / 10;
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const text = v => Number.isInteger(v) ? String(v) : v.toFixed(1);
const node = (tag, cls, words) => { const n = document.createElement(tag); if (cls) n.className = cls; if (words != null) n.textContent = words; return n; };
const polar = (deg, r) => { const a = (deg - 90) * Math.PI / 180; return [50 + r * Math.cos(a), 50 + r * Math.sin(a)].map(n => n.toFixed(1)); };
const arc = (from, to, r) => `M${polar(from, r)}A${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${polar(to, r)}`;

const FACES = {
  knob: {
    box: '0 0 100 100', px: 150,
    html: `<circle class="body" cx="50" cy="50" r="31"/><path class="track" d="${arc(A0, A1, 45)}"/><path class="fill"/><line class="ptr"/>`,
    draw(svg, part) {
      const at = A0 + part * (A1 - A0), [x1, y1] = polar(at, 14), [x2, y2] = polar(at, 28), ptr = svg.querySelector('.ptr');
      svg.querySelector('.fill').setAttribute('d', arc(A0, at, 45));
      for (const [k, v] of Object.entries({ x1, y1, x2, y2 })) ptr.setAttribute(k, v);
    },
  },
  slider: {
    box: '0 0 24 84', px: 76,
    html: '<path class="track" d="M12 4V80M7 42H17"/><rect class="body" x="4" width="16" height="10" rx="2.5"/>',
    draw(svg, part) { svg.querySelector('.body').setAttribute('y', (74 - part * 74).toFixed(1)); },
  },
};

function dial(c, value, onChange) {
  const { min, max, kind } = c, face = FACES[kind], label = cap(c.key), wrap = node('div', 'knob-wrap as-' + kind);
  const svg = document.createElementNS(NS, 'svg'), number = node('div', 'knob-val');
  for (const [k, v] of Object.entries({ viewBox: face.box, class: 'knob', role: 'slider', tabindex: 0, 'aria-label': label, 'aria-valuemin': min, 'aria-valuemax': max })) svg.setAttribute(k, v);
  svg.innerHTML = face.html; number.title = 'Click to type a value';
  wrap.append(svg, number, node('div', 'knob-name', label));

  let val = value, moving = 0;
  const show = v => { face.draw(svg, (v - min) / (max - min)); number.textContent = text(tenth(v)); };
  const draw = () => { cancelAnimationFrame(moving); show(val); svg.setAttribute('aria-valuenow', val); };
  const set = v => { const to = Math.max(min, Math.min(max, tenth(v))); if (to === val || Number.isNaN(to)) return; val = to; wrap.classList.remove('moved'); draw(); onChange(val); };

  let from = null;
  svg.addEventListener('pointerdown', e => { from = { y: e.clientY, v: val }; svg.setPointerCapture(e.pointerId); svg.classList.add('dragging'); svg.focus({ preventScroll: true }); e.preventDefault(); });
  svg.addEventListener('pointermove', e => { if (from) set(from.v + (from.y - e.clientY) / face.px * (max - min) / (e.shiftKey ? 5 : 1)); });
  for (const t of ['pointerup', 'pointercancel']) svg.addEventListener(t, () => { from = null; svg.classList.remove('dragging'); });
  // the wheel turns only the knob you hold or have picked, so a page scrolls past the rest
  svg.addEventListener('wheel', e => { if (document.activeElement !== svg) return; e.preventDefault(); set(val + (e.deltaY < 0 ? 1 : -1) * (e.shiftKey ? .1 : .5)); }, { passive: false });
  svg.addEventListener('keydown', e => {
    const by = e.shiftKey ? .1 : .5, to = { ArrowUp: val + by, ArrowRight: val + by, ArrowDown: val - by, ArrowLeft: val - by, Home: min, End: max }[e.key];
    if (to != null) { set(to); e.preventDefault(); }
  });
  number.addEventListener('click', () => {
    const box = node('input', 'knob-val-input'); Object.assign(box, { type: 'number', min, max, step: .1, value: val }); box.setAttribute('aria-label', label);
    number.replaceWith(box); box.focus(); box.select();
    const done = keep => { if (!box.isConnected || box.over) return; box.over = true; if (keep && box.value !== '') set(+box.value); box.replaceWith(number); };
    box.addEventListener('keydown', e => { if (e.key === 'Enter') { done(true); svg.focus({ preventScroll: true }); } else if (e.key === 'Escape') done(false); e.stopPropagation(); });
    box.addEventListener('blur', () => done(true));
  });

  wrap.turn = was => {
    if (typeof was !== 'number' || was === val) return;
    const t0 = performance.now();
    (function step(now) { const k = Math.min(1, Math.max(0, now - t0) / 700), ease = 1 - (1 - k) ** 3; if (k < 1) { show(was + (val - was) * ease); moving = requestAnimationFrame(step); } else draw(); })(t0);
  };
  draw();
  return wrap;
}

function toggle(c, value, onChange) {
  const b = node('button', 'flip'), word = node('span', 'knob-val'); b.type = 'button'; b.setAttribute('role', 'switch'); b.setAttribute('aria-label', cap(c.key));
  const draw = () => { b.setAttribute('aria-checked', value); word.textContent = value ? 'on' : 'off'; };
  b.append(node('i'), word, node('span', 'knob-name', cap(c.key)));
  b.onclick = () => { value = !value; b.classList.remove('moved'); draw(); onChange(value); };
  b.turn = () => {}; draw();
  return b;
}

function choice(c, value, onChange) {
  const l = node('label', 'pick'), s = node('select'); c.options.forEach(o => s.add(new Option(o))); s.value = value;
  s.onchange = () => { l.classList.remove('moved'); onChange(s.value); };
  l.append(s, node('span', 'knob-name', cap(c.key))); l.turn = () => {};
  return l;
}

export const makeControl = (c, value, onChange) => (c.kind === 'toggle' ? toggle : c.kind === 'switch' ? choice : dial)(c, value, onChange);
