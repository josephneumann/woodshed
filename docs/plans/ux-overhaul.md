# UX overhaul: Custom Color

## What was wrong

- Every page was the same 960px column of bordered cards on near-black espresso, so a tuner, a song list and a chord builder looked alike.
- The instrument on each page (neck, dial, needle, wheel) was squeezed into a card, under a title block and a row of 13px form controls.
- More than twenty tools could only be reached by going back to the home page.
- Each page redeclared its own buttons, selects and panels, and they drifted apart.

## Concept

Two things from the subject itself, and nothing else:

1. **Custom colour finishes.** In 1960 you could order a guitar in Fiesta Red or Surf Green from a paint chart. Each practice area is painted in one finish, and the paint fills the screen.
2. **Jazz record sleeves.** "Woodshedding" is a jazz word. Late-fifties sleeves were flat colour, one bold shape and heavy American gothic type. Every tool has a sleeve, drawn from what the tool does.

The one memorable element is the **neck**. The home page is a giant guitar neck you can strum, with today's session laid out on its frets. On practice pages the neck, dial or wheel runs edge to edge on the finish. Everything around it stays plain.

Avoided on purpose: cream and serif, near-black with one amber accent, eyebrow labels in capitals, bordered card grids, glow, wood photographs, and fake-hardware textures.

## Colour

| Area | Finish | Day field | Night field | Pages |
|---|---|---|---|---|
| today | Fiesta Red | `#F2543D` | `#A92317` | home, session, Instructor |
| time | Ocean Turquoise | `#57C4C8` | `#07474F` | tuner, metronome |
| ear | Lake Placid Blue | `#86B6EE` | `#133A78` | ear trainer, intervals, transcribe |
| neck | Surf Green | `#93D6B8` | `#0E4234` | fretboard, scales, triads, chord lab, circle of fifths |
| hands | Burgundy Mist | `#C6B4F0` | `#3B2672` | drills, bends, target tones, licks |
| songs | Shell Pink | `#F7B7AC` | `#6A1534` | repertoire, tone studio, gear, my sound, resources |
| progress | Inca Silver | `#DCE0DA` | `#2A333D` | dashboard, recital |

Each finish also sets its ink, one contrasting **spark** for the main action, and page neutrals mixed from the same paint. A page is a duotone plus a spark.

**Lighting** is one control with three settings: Day (maple neck, bright paint), Night (ebony neck, deep paint) and Stage (black room, where the finish becomes the ink colour).

Notes on the neck keep fixed colours everywhere: root red, third blue or yellow, fifth green or black, other tones neutral. Labels always repeat the meaning, so colour is never the only cue.

## Type

- **Special Gothic Expanded One** for page titles, note names, BPM and scores.
- **Special Gothic** (variable weight and width) for everything else.

Both are revivals of early American gothics, SIL OFL 1.1, self-hosted in `public/fonts/`. Sentence case throughout. Tabular figures wherever numbers change.

## Layout and spacing

- 4px base; steps 4, 8, 12, 16, 24, 32, 48, 72, 112.
- Practice tool: a **stage** the height of the screen (title, instrument, controls), then a plain area below for scores, history and how-to.
- Controls sit in one **dock**, a pickguard-like plate with a three-ply edge. It is the only framed object on a page. Targets are 44px or more, 56px for the main action.
- Library page: a shorter field with title and search, then full-width rows. No card grids.
- Shape follows kind: sleeves are square, controls 10px, the dock 22px, notes round.

## Navigation

- One header everywhere: the pick (home), the current area's tools as tabs, All tools, Tuner and Metronome, mute, settings, Instructor.
- **All tools** opens a full-screen wall of sleeves. `/` opens it, typing filters it, Enter opens the first match.
- Lighting, instrument voice and microphone move into one settings panel.
- The floating Instructor pick moves into the header, so it stops covering content.

## Page types

- **Home:** what to play now. The neck with today's steps, one Start button, what is due, the last two weeks, the current guitar, the sleeve wall.
- **Session:** the plan as a set list beside the Instructor.
- **Instrument pages:** stage, dock, notes below.
- **Library and progress pages:** field header, then rows or charts.

## Motion

Strings ring when plucked. Feedback follows an action: a note lands, a step ticks, a panel opens. No entrance animation on scroll and no hover lift. Reduced motion removes the string movement and transitions.

## Order of work

1. Foundation: fonts, `theme.css` (tokens), `ui.css` (components), `header.js` (navigation, sleeves, settings), `neck.js` (one neck renderer).
2. Home and session.
3. Metronome, tuner and fretboard trainer as reference pages, then the other practice tools.
4. Library, progress and reference pages, and the Instructor.
5. Check every page in Day, Night and Stage at 1440px and 375px. Rewrite `BRAND.md` and `DESIGN-GOAL.md`.

`tools/scale-trainer.html` and the guided-session player in `tools/coach.js` are being changed elsewhere and are left alone.
