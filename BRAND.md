# The Woodshed: look and voice

The Woodshed is a personal guitar practice app. The coach inside it is **the Instructor**.
"Woodshedding" is jazz slang for going off alone to practice until it is right, and the whole
look comes from that: **a shed in the pines with one window lit.** We call it Lamplight.

## Three kinds of light

| | What you see | When |
|---|---|---|
| **Night** | the shed after dark, grey-green mist, one warm window | default in the evening |
| **Day** | the same place in white mist | bright rooms |
| **Stage** | black, no scene, larger type | reading from a music stand in the dark |

All three are designed; none is an inversion of another. The setting lives in the header.

## The scene

The same woods stand behind every page. `<html data-area="…">` picks which part:

| Area | Scene | Pages |
|---|---|---|
| `today`, `songs`, `sound` | the shed | home, session, Instructor, repertoire, recital, resources, tone studio, gear, my sound |
| `neck`, `hands` | pines | fretboard, scales, triads, chords, circle, drills, bends, targets, licks |
| `time` | trunks close up | metronome, tuner |
| `ear`, `progress` | ridges | ear trainer, interval chart, transcribe, progress |

The pictures are drawn in code by `scripts/draw-scenes.html` (open it from the dev server and
click a picture to save it) and stored as `public/scenes/<place>-<night|day>.webp`. To change
one, change the script, not the file. The scene sits behind the first screen of a page and
fades out below it. Instruments are fine lines laid over it, so it always shows through.

It is winter at the shed: snow on the roof, the boughs and the ground. On home it also moves.
Fine snow drifts past and the lamp in the window flickers (`tools/winter.js`), using
`shed-lamp.webp`, the lamp's light alone, laid over the scene at the same size and place. It stays
quiet enough to read over, and holds still for reduced motion.

## Colour

One palette for the whole app, in `tools/theme.css`. Everything else is mixed from it.

| Token | Night | Day | Job |
|---|---|---|---|
| `--bg` | `#12191a` | `#e9ece9` | the ground |
| `--ink` | `#e6e8e2` | `#1f2b2a` | text and lines |
| `--panel` | `#1b2425` | `#f6f7f5` | the dock, dialogs |
| `--lamp` | `#efc98c` | `#e2a94f` | a fill that means "this one, now" |
| `--spark` | `#efc98c` | `#2c4441` | the one main action |
| `--accent` | `#efc98c` | `#8a4f0c` | lamplight as text or a thin mark |
| `--good` / `--bad` | `#8cc4a6` / `#e09a86` | `#356b4d` / `#a04434` | right and wrong |

**The lamp is rare.** The next step, the live beat, the string in tune, the root of the chord.
Once or twice on a screen, never as decoration.

Notes keep the same colours on every page: root lamplight, third blue, fifth moss, seventh
mauve, other tones plain. The label always says the same thing as the colour.

## Type

**Instrument Sans**, self-hosted from `public/fonts/` (SIL OFL 1.1). One family, light and
close-set: titles and large readings at weight 460 with −0.03em tracking, text at 440–500,
emphasis at 560. Nothing heavier than 600. Sentence case everywhere. Numbers are tabular.

## The mark

A lit lantern. The header draws it in ink with an amber flame (`MARK` in `tools/header.js`).
`public/woodshed-mark.svg` is the browser tab copy, drawn heavier so it holds at 16px;
`public/icon-*.png` and `assets/woodshed.ico` are the same mark on its night square.

## Voice

Plain, short and useful: a good teacher, not a hype coach.

- Say what a thing does. "Start session", "Hear it", "Next root".
- Say what happened and what to do next. "That is G♯, the 7. 4 of 9 found."
- No praise for its own sake, no exclamation marks, no emoji, no capitals for effect.

## Not us

Card grids, heavy slabs of colour, huge bold type, glow, fake wood or metal, stock
photographs, small capitals above headings, strings of facts joined with dots, arrows on
buttons.

## Gear portraits

Each guitar, amp and pedal has an engraved portrait in two finishes: `<id>.png` (ink on
paper, for day) and `<id>-dark.png` (light lines on dark, for night), plus `-thumb` versions
for rows. Guitars are in `assets/guitars/`, the rest in `assets/gear/`. On a page, class
`ink` lifts the drawing off its paper and redraws it in the page's ink, so one file serves
every light. The `-dark` finish shows only in the full portrait.

`scripts/generate-gear-portraits.mjs` makes them and `scripts/make-gear-thumbs.py` cuts the
thumbs. An instrument without a portrait shows the pick instead. The prompt, with the
instrument swapped in:

```
Antique patent-drawing style technical illustration of [INSTRUMENT], full front
elevation, accurate body proportions and headstock shape for this exact model, fine
single-weight sepia-black ink linework on warm aged cream paper, 19th-century
scientific engraving aesthetic, sparse cross-hatch shading following the body contours,
generous empty margins, precise, calm. No text, no letters, no numbers, no watermark.
```

Name the exact model; it anchors the outline. For the night finish add: *drawn in ivory ink
on very dark paper, blueprint-plate style.*
