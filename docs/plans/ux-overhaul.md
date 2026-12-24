# UX overhaul: Lamplight

## What was wrong

- Every page was the same 960px column of bordered cards, so a tuner, a song list and a chord builder looked alike.
- The instrument on each page was squeezed into a card, under a title block and a row of small form controls.
- More than twenty tools could only be reached by going back to the home page.
- Each page redeclared its own buttons, selects and panels, and they drifted apart.

## What changed

- **One look**, described in [BRAND.md](../../BRAND.md), and one page anatomy, in [DESIGN-GOAL.md](../../DESIGN-GOAL.md).
- **One header everywhere**, the same on every page: home, Session, Progress, then Neck, Ear, Hands, Songs and Sound, each a menu of its tools with a line on what they do. The current area also names the page you are on. On the right: tuner, metronome, find, mute, settings, Instructor. Under 1200px the menus fold into one button that names the page and lists everything. `/` opens the same list; type to filter, Enter to open.
- **One catalogue** (`AREAS` in `tools/header.js`) names and groups the tools for the header, the list, the home page and the session player. Menus open in place because opening a practice page counts as a visit in Stats.
- **Where next** ends each tool page with the one to three tools a player would want after it (`NEXT` in `tools/header.js`).
- **Day, Night and Stage**, instrument voice and microphone sit in one settings panel.
- **One neck** (`tools/neck.js`) draws every fretboard, with the same note colours on every page.
- **Home** is today's session over the shed: minutes, aim, Start, the steps.
- **Scales** became a trainer for learning shapes by heart (below).

Stored data, `/api/*`, stats recording and the music logic are unchanged. The scale trainer adds stats keys of its own.

## Two directions that were tried first

A saturated "custom colour" version with heavy display type was built for six pages and dropped: too loud. Eight quieter looks followed, then five kinds of fog. Lamplight was chosen.

## The scale trainer

Shapes are learned in the order you need them on the neck:

1. **Explore** a shape: degrees, both homes, the chords inside it.
2. **From memory:** only the roots are lit. Tap the rest, or play it and check yourself.
3. **Connect:** from one shape into its neighbour, with the shared notes lit, up the neck and back.
4. **Jump:** one root on one string. Every root sits where two shapes overlap, so it opens two shapes: one up the neck from the first finger, one down from the last. Optionally in a new key each time. Jumps you miss or have not tried come up more often.

Roots and Degrees are the earlier drills. "What you know by heart" shows each shape's last 30 days in all three ways.

| Stats key | Meaning |
|---|---|
| `shape:<scale>:<n>` | shape n from memory |
| `join:<scale>:<from>-<to>` | crossing between neighbours |
| `jump:<scale>:<string>-<up\|down>` | landing in a shape from a root (string 0 = low E) |

A round counts as right with no misses, or when you say you had it after looking.
