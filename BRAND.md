# The Woodshed: look and voice

The Woodshed is a personal guitar practice app. The coach inside it is **the Instructor**.
"Woodshedding" is jazz slang for going off alone to practice until it is right, and the whole
look comes from that: **a shed in the pines with one window lit.** We call it Lamplight.

## Two kinds of light

| | What you see | When |
|---|---|---|
| **Night** | the shed after dark, grey-green mist, one warm window | default in the evening |
| **Day** | the same place in white mist | bright rooms |

Both are designed; neither is an inversion of the other. The setting lives in the header.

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

It is winter at the shed: snow on the roof, the boughs and the ground. On home it is alive
(`tools/winter.js`). The scene there is three plates, `shed-<night|day>-<far|mid|near>.webp`, that
shift a little in depth as the pointer moves; fine snow drifts past and blows aside for it; the lamp
(`shed-lamp.webp`, its light alone) flickers like an oil lamp. Nothing else flashes. A click on the
shed turns day to night and back.

Once each time the app is opened, someone comes home (`tools/arrival.js`): an old man on a dog sled,
a guitar strapped to it. He takes it on his back, walks past the window and goes in after the dog, and
from then on he sits playing in the window. A click on the sled tells it again. It is drawn in the
scene's own inks, small and unhurried, always above the steps and never over words. Feet stay where
they land, and what walks leaves tracks.

It also answers to practice. Each of today's steps has a lantern in the snow, lit once the step is
done, and the shed warms up with them: a brighter window, smoke from the chimney. For reduced motion
the scene holds still.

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

Each guitar, amp and pedal has one engraved drawing in two files: `<id>.webp`, the portrait on
its paper, and `<id>-line.webp`, the ink alone on clear ground. Guitars are in `assets/guitars/`,
the rest in `assets/gear/`. Pages show the lines with class `ink`, which draws them in the page's
own ink, so one file serves both lights. The full portrait shows the paper by day and turns it to
light ink on dark by night.

The drawing must match the real item: look at photos first, and get the outline, the number
and place of knobs, switches and lights, and the headstock, bridge and pickguard right.
Surfaces stay light and unfilled, so the lines still read when it is shown small. Use this prompt with
an image generator:

```
Antique patent-drawing engraving of [EXACT MAKE AND MODEL], straight front view, centered.
[LAYOUT: knobs, switches, lights, footswitch, artwork, as seen in photos.] Fine sepia-black
ink lines on plain warm cream paper, sparse cross-hatching, light unfilled surfaces, one
small detail in amber ink, generous empty margins. The only lettering is the item's own
name and control labels. No border, shadow, background or watermark.
```

Then put a folder of finished `<id>.png` drawings into the app with
`python3 scripts/add-gear-portraits.py <folder>`. An instrument without a portrait shows the
pick instead.
