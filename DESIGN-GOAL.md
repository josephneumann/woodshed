# Design goal

Someone with a guitar in their hands should be able to look up, read the one thing that
matters, and look back down. The rest of the page should be quiet enough to forget, and good
enough to want to return to.

[BRAND.md](BRAND.md) has the look. This file says how a page is put together and when it is done.

## How a page is built

1. **One instrument.** Every practice page is one thing: a neck, a number, a wheel, a trace.
   It gets the first screen, edge to edge where that helps, over the scene (`.field`).
2. **One main action**, the `.go` button. Everything else is a plain `.btn`.
3. **One dock** for settings, within reach under the instrument. It is the only framed object.
4. **The rest below** in `.page`: scores, history, how to use it. Lists are `.rows`, not cards.
5. Library pages use a short field with title, search and filters, then rows.
6. **Where next** closes a tool page. `tools/header.js` adds it, along with the header.

Shared parts live in `tools/ui.css` (its header comment shows the skeleton) and the
fretboard in `tools/neck.js`. A page's own `<style>` is only for its instrument. If two pages
need the same thing, it moves to the shared file.

## Done means

- Read at arm's length: the reading, question or note is legible from a music stand.
- Day, Night and Stage all looked at, at 1440 and 375 wide. No sideways scroll except the neck.
- The lamp appears once or twice, and marks what matters now.
- Text meets WCAG AA over the scene, not only over the plain ground.
- Everything works from the keyboard, focus is visible, targets are 44px or more.
- Motion only answers an action or marks time, and stops under reduced motion.
- Empty, loading and error states say what to do next.
- No console errors, and nothing loaded from another server.
