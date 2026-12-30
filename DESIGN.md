# lucasachaval.com: the design system

This document describes the site as it is built, so later passes extend it instead of
reinventing it. The design is settled; this is its rulebook. If a change can't be justified by a
rule here, it probably shouldn't happen. If a rule is wrong, change the rule here first.

## Concept

**A person, read like a block explorer.** Each part of the page is one piece of a chain:

| Part of the page | What it shows | In chain terms |
| --- | --- | --- |
| Hero | the world state: money moving between accounts and banks | the ledger |
| Shield | his current work | volume over time |
| Career | a working model from each stage of his career, newest first | five blocks, #4 back to #0, linked by real keccak-256 hashes |
| What I'm into | his interests | pending transactions waiting to go into block #5 |
| Footer | how to reach him | a greeting. “Next block” and “Let’s build.” read as looking for work, so they went |

The sources are outside the web: block explorers (data set in mono, hashes, gas, slots), axonometric
engineering drawings (one pen, no shading beyond flat face tints) and the bound ledger book (the
rule line).

The signature is the hero ledger. Its message bar is the contact form, and signing a letter fires
a transfer into the scene.

**Eighteen stops, one press each:** the hero, three for Shield, five for the career, eight for what
he's into (the empty block, six interests, the block proposed), the footer. A stop has to show something the one before it didn't. A step that only sets
up the next one is cut (Pass 11).

## Type

Three voices. Two families from one designer carry the page, and one serif signs it:

- **Geist** (400, 500, 600) is what a person says: headlines, prose and buttons.
- **Geist Mono** (400, 500) is what a machine records: hashes, addresses, gas, ids, times, labels,
  the nav, the message field and the chips in the canvas.
- **Newsreader** (italic 500, its display optical size) is what a person signs: the greeting at
  the foot of the ledger page, the one word said to you rather than about him. It is allowed only
  on the footer's “gm.”: one face, one weight, one place, loaded as a subset of just those glyphs.

| Role | Where | Size | Leading | Weight | Tracking |
| --- | --- | --- | --- | --- | --- |
| D0 sign-off | footer `.gm`; “gm.” in Newsreader italic | `clamp(56px, min(9.5vw,12.5vh), 150px)`; `min(18.8vw, 13svh, 250px)` stacked | .9 | 600; “gm.” italic 500 | −.05em; “gm.” −.03em, as an italic's joins knot tighter |
| D1 headline | hero `.state` | `--hs`: `clamp(56px, min(5vw,9.4vh), 116px)` (72px at 1440); compact frames have their own, up to 80px | .96 | 600 | −.045em |
| Poster | one number, Shield's “$700M+” | `--poster`: `clamp(72px, min(9vw, 17vh, 1.9vw + 109px), 160px)`; 54 to 92px compact, 58 to 132px stacked | .9 | 600 | −.055em |
| D2 section title | `h2`; none is visible now (every section names itself in its eyebrow, its `h2` is for screen readers only) | `clamp(34px,4.2vw,56px)` | 1 | 600 | −.045em |
| D3 step title | `.panel h3`; the mempool caption's `.pt` is a size down | `--step`: `clamp(30px, min(4vw, 7.2vh, 1.4vw + 41.6px), 78px)`; `.pt` `clamp(28px, 3vw, 56px)`; both `--title` on compact frames, 23 to 46px | 1.02, 1.04 for `.pt` | 600 | −.04em, −.035em for `.pt` |
| Band | marquee | `clamp(22px,1.95vw,30px)`; 19 to 27px compact | 1.1 | 600 | −.035em |
| Name | hero kicker | `clamp(14px,.2vw + 11.1px,16px)`; name in 600 ink, role in 400 `--mute` | 1.3 | 600 / 400 | −.01em |
| Lede | hero only | `clamp(17px,.55vw + 11.5px,23px)` | 1.45 | 400, with a 500 ink lead-in | −.011em |
| Prose | `.pp`, `.panel li`, `.pd` | `--prose`: `clamp(16.5px, .625vw + 6.5px, 20px)`; 15 to 18px compact, 14px on short frames | 1.45–1.5 | 400 | 0 |
| Action | `.btn`, the orb | 13 to 14.5px; 15px on the orb, 14 to 16px on the Easter egg's button, 12.5 to 16px compact | 1, 1.2 on the orb | 500 | 0 |
| Data | nav, hashes, step numbers, footer bar, `.verify`, the river; the message field and the footer links a step up | 12.5px mono, 12 to 13.5px under the hero's bar; field 13 to 14.5px; footer links 14px | 1–1.5 | 400, 500 for the index | 0 |
| Label | `.label`, `.pill`, `.pk`, the progress label | 11px mono, set in caps | 1 | 500 | +.1em |
| Micro | `.tid` (tx 00), the names of the hash fields, the letter's `esc` cap | 11px mono | 1 | 400 | 0 |

Rules:

- Tracking tightens as size grows: −.011 for the lede, −.035 for the band, −.04 for D3, −.045 for D1
  and D2, −.05 for D0. The serif “gm.” is the exception at −.03: an italic's strokes already lean
  into each other. Lowercase body text is never letter-spaced.
- Caps are used only for labels, and only in mono. Hex inside a label is typed in lowercase,
  because `0x` never becomes `0X`.
- Big type is aligned optically. The headline's I sits on the gutter at −.08em, step titles at
  −.03em and the poster number at −.045em.
- Mono gives tabular figures for free. Sans text that holds numbers that update uses
  `tabular-nums`.
- Measure: the lede is capped at 36em and panel prose at 29em (32em stacked). Headlines use
  `text-wrap: balance` and paragraphs use `text-wrap: pretty`.
- Use real punctuation everywhere: ’ “ ” … × − ·
- On a wide frame the headline breaks on its meaning: what he builds, then for what. A narrow column
  has to break it again, so there the text only balances.
- One poster number on the page. Nothing else may use `--poster`.
- No size outside this table. The printed CV is the exception: it is set in points, for paper.
- From 1600px up, the container, the step titles and the copy grow together, so lines break where
  they do on a laptop.
- D0–D2 are trimmed to cap height and baseline (`text-box`) where the browser supports it, so the
  gaps around big type measure ink to ink. Elsewhere they keep their line boxes and the fallback
  values below.
- The headline ends on a thin cap-height bar caret, an editor's insertion point, with no advance, so
  it never wraps the line. It blinks on a hard step and holds steady under reduced motion or the
  motion pause.
- Mono stays out of display type, with one exception that lasts a second: while a letter is signed (Pass 9), its words turn into Geist Mono hex at
  the size they were written in, each word's digits shrunk to fit the word's width. It is a
  transition, not a role, so it adds no size to the table.

## Colour

The palette is monochrome on a faintly warm neutral. Ink is the accent: the button, the slab that
has just landed, and the section you are in. Green means *live*, and nothing
else.

| Role | Light | Dark | Used for | Contrast on the ground |
| --- | --- | --- | --- | --- |
| `--bg` ground | #F4F4F2 | #0B0B0B | page, chips, splash veil | — |
| `--card` | #FFFFFF | #121212 | the message bar | — |
| `--ink` | #111111 | #EDEDED | type, the pen, the action | 17.2 / 16.8 |
| `--mute` | #5E5E5B | #9A9A96 | secondary prose, data | 5.9 / 7.0 |
| `--faint` | #6F6F6B | #80807C | placeholders, tx ids, parent hashes | 4.6 / 5.0 |
| `--dim` | #8C8C88 | #6A6A66 | large type only (the marquee from 24px up, `--faint` below), field edges | 3.1 / 3.6 (≥ 3:1 for large text and UI) |
| `--ghost` | #A8A8A4 | #555552 | decoration only (dashed ghosts, and the river's made-up transactions, which CSS draws so they are not text) | — |
| `--line` | #E0E0DC | #232322 | rules, quiet pill borders | — |
| `--top` `--left` `--right` | #FFF / #ECECE8 / #D9D9D4 | #1C1C1B / #141414 / #0E0E0E | the three face tints of every iso solid | — |
| `--live` | #17A34A | #17A34A | the live dot only (chain head, agent door) | — |

The footer is a dark sheet in both themes, so it has its own tokens. The ground is `--foot`
(#0B0B0B in light, #1A1A19 in dark, so that in dark it lifts off the page), and then:

| Token | Value | Used for |
| --- | --- | --- |
| `--f-ink` | #EDEDED | type and the wordmark |
| `--f-link` | #BDBDB8 | links |
| `--f-mute` | #8A8A86 | labels and the bottom bar (5.0:1 at worst) |
| `--f-dim` | #6A6A66 | the large "gm." only ("gn." after dark) |
| `--f-rule` | #232322 | the bottom bar's rule |

Dark is designed, not inverted:

- The faces of the solids get darker toward the right, so the drawing still reads as lit from
  the top-left.
- The pen is a light ink (#EDEDED), never pure white.
- The footer lifts to #1A1A19 and gets a 1px top edge (`--fedge`).

Details:

- `::selection` is ink on ground.
- `color-scheme` follows the theme, so scrollbars and native UI match.
- `theme-color` follows the theme, and the toggle updates it too.

## Grid and space

- **One container:** `--maxw`, `clamp(1320px, 46vw + 584px, 1760px)`: 1320px up to a 1600px window,
  then wider with it. The gutter (`--pad`) is 40px on desktop and `clamp(16px, 5.25vw, 40px)` on
  compact frames. `--gut` is the same edge measured on the full-bleed screens (the hero and the
  mempool). It is derived from `100%`, not `100vw`, so a classic scrollbar never moves it off the
  nav.
- **Two edges:** the container's left edge and its right edge. The nav, every eyebrow, title,
  panel, the hero copy and the footer hang on the left edge. The nav controls, external links, ticks
  and the gas meter end on the right edge. The only centred element is the mempool caption, which is
  a museum label under its object.
- **Screens, not slabs:** every section is one 100dvh screen that shares a frame. The header hangs
  at a fixed 88px (42 to 96px on compact frames), 48px from the nav's baseline to the eyebrow's
  caps, and the progress row sits `max(24px,4vh)` above the bottom (36px or less compact). Shield
  and the career mirror each other: the stage swaps sides, and the frame stays put.
- **One line for the hashes.** The five career panels share one grid cell, so the longest list sets
  where the hashes hang. Their line never moves between blocks.
- **Three frames.** *Desktop* is the reference. *Compact* (up to 900px wide, up to 640px tall, or
  narrower than 9:10) keeps the ruled edges and shares the space between them, and drops the section
  rail. *Stacked* (narrower than 9:10, and phones) sets the drawing above the copy.
- **Spacing:** use a 4px base: 4, 8, 12, 16, 24, 32, 40, 48, 64, 96. The hero derives its gaps from
  the headline size (`--hs`): ×.425 from kicker to cap height, ×.445 from baseline to lede, and ×.56
  from lede to bar (×.3 and ×.32 to the line box where `text-box` isn't supported). This gives two
  groups: *who and what* (name, headline, lede), then *the action* (the bar, `--hs` × 10.46 wide, so
  it ends under “systems”). The Easter egg's caption follows the same rule from its title's size
  (`--pt`): the label ×.36 above the cap height, the button ×1 below the baseline. The button
  arrives focused, so its ring counts when judging the gap.
- **Hit areas** are at least 44px, made with `::after` insets so nothing visible moves. There is one
  exception, because keys, scroll and nav do the same job: the progress ticks are 24px along their
  row, on the narrowest phone too. The map is one control, 30px wide and as tall as its lines (8px each, 14px on touch): a scroll
  bar with named places. A press takes the nearest line, so none is a target of its own.
- **Phone contact layout.** Below 600px wide and above 540px tall, “Contact” starts
  after `clamp(20px, 4svh, 40px)` of padding. The contact row sits midway between the
  greeting and the wordmark, even when “Come say hi.” wraps. The three links beside the
  orb sit 32px apart, each with its own 44px tap area. Short screens keep their compact layout.
- **Narrow phones.** Use short link labels where the full addresses would overflow.
  Nothing on the page may scroll sideways at 320px.
- **What goes first when there's no room.** In the nav: the word “motion” below 600px (the bars
  alone say pause), then Shield below 480px, because it is one swipe away, then Career below 390px.
  Interests and Contact always keep their links. The hashes show on desktop, on tall tablets and on
  phones with 780px of height.

## Shape, line and icon

- **Pill (999px):** things you act on or read as a status: the message bar, the button,
  `.verify`, the status pills and the mempool chips.
- **Circle:** the orb, and the live dot.
- **28px top corners:** only on the footer sheet.
- **Square:** everything else.
- **Lines:**
  - 1px rules in `--line`
  - a 1px pen in the canvas, and 1.25px on DOM solids and diamonds
  - 1.5px for focus
  - dashed lines mean "not settled": the footprint a slab left, fiat rails, the outline of a block
    still filling, an edited block, the steps you haven't read yet in the nav
- **Icons** are drawn, not taken from a library:
  - the cube (marquee)
  - the diamond (the progress ticks)
  - arrows: Geist's own ↑, turned with CSS (`.aw`). `.e` points right (goes on in this page), `.ne`
    up and right (leaves the site), `.w` left (back)
  - ‖ / ▶ (pause / play), typed glyphs in a fixed box, so whichever font draws them nothing shifts
- **Never type → or ↗.** Geist doesn't have them, so they came from the system font and looked
  different on every machine. ↑ is in both families and ↓ only in the mono. Neither has ↵, ⌘ or ✓:
  those are still the system's.

## States

- **Focus:** always visible, always the 1.5px ink line (the sheet's ink in the footer). Offset is
  4px on text links and the orb, and 3px on pills. The message bar shows its ring as the bar itself, a 1.5px ink
  border. The button inside it gets an inset ring in the ground colour, so two outlines never
  crowd each other.
- **Hover:** links fade to ink while a 1px underline draws in from the left. An arrow moves 3px the
  way it points. Pills switch their border and text to ink. Nothing on hover moves its neighbours.
- **Where you are:** the section you are in is in ink and medium in the nav, over one dash for every
  step it has: three for Shield, five for Career, eight for Interests, one for Contact. The steps
  you have read join into one solid ink line, and the rest stay dashed. The line is 1.5px, as wide
  as the word and 7px under it. The ticks' diamonds are an outline while the page travels there and
  fill on arrival.
- **The map** at the right edge has one 2px line for every step of the page, all 8px apart. A line
  is 8px long and grey, and the step you are at is 16px in ink. The lines near the pointer swell to
  24px and a card beside them says what that step is: its section and number, its title and two
  lines of its text, all read from the page. A click goes there and puts the card away. The
  pointer's own dot and ring hide over it, because the long line is the pointer. Tab stops once a
  section, and shows the same card. The card is square, with a 1px `--ghost` border and no shadow.
  It is hidden on compact frames.
- **Pressed:** the button and the orb darken a step while held.
- **Typing:** the empty line under the bar turns into the transaction it will become (calldata and
  a gas estimate priced like the EVM prices it). Writing happens in the hero itself (Pass 9). On
  send, the words turn into their hex and fold into the bar, a transfer leaves from the account
  nearest the button, and then the mail client opens.
- **A label says what will happen.** “Write to Lucas” everywhere until the letter is open, then
  “Sign & send”. The footer's orb opens the letter too.
- **After signing the bar says only what the page knows.** “Opening your mail app…”, then “Opened in
  your mail app” if the page loses focus, or “Didn’t open? Use these ↓” if it still has it after 2s.
  Either way the row under the bar offers Gmail, Outlook and Copy, in ink and underlined when
  nothing seems to have opened. Later the bar says “Signed ✓ · click to reopen it”. It never says
  “Sent”: the page can't know that.

## Motion

- **The authored moment** is the splash. The lu. mark draws itself, and its full stop opens into the
  page. It opens within about 1.2s and plays once per visitor. Any key, click, wheel or touch ends
  it, and the wheel, ↓ and Page Down also go on to the first stop, however early they come. Later
  visits get a .25s fade of the veil. So does a link that lands on a section, which doesn't count as
  having seen it.
- **Ambient:** ledger transfers, the marquee, Shield's agents, the current career drawing, the live
  age and the mempool river. All of them pause when off screen or when the
  tab is hidden. One control in the nav (`‖ motion`) pauses all of them site-wide for the tab
  session (WCAG 2.2.2). It stops only the ambient loops: scroll-driven states, and the transfer your
  own message sends, still play. It is hidden under reduced motion, where nothing ambient runs.
- **Entrance:** as the veil opens, the kicker fades in (.25s) and the headline
  and lede settle in word by word (see Transitions). The compose bar still rises 28px. Closing
  the letter brings the copy back the same way.
- **Feedback** uses two timings with `--out: cubic-bezier(.2,.8,.2,1)`:
  - `--t1` (.15s) for colour and border
  - `--t2` (.3s) for small moves (arrow, underline)
- **Pointer:** the ledger's dot and ring are the pointer on every screen, fine pointers only.
  They follow the hand exactly and blend by difference, so one white pointer reads on both
  themes and on the footer. Over anything pressable the ring opens and the dot tightens; a
  press closes the ring. Over an account the ring steps aside for the lens inked on the
  drawing, and over the map both do. In the letter's fields the system I-beam points. Under reduced motion, and on
  touch, the system pointer stays.
- **Scroll bar:** the page draws its own. The native one is hidden. A thin square thumb rests at the
  edge in the map's difference white. Scrolling inks it and shows a hairline track. Near
  the edge it widens to a grip. The section and the depth (`SHIELD · 42%`) are named beside it only
  while you drag it. The nav and the map say it the rest of the time. A drag or a press on the
  track scrolls freely, and release settles on the nearest stop like any free scroll. On touch it
  only shows while moving.
- **Scroll:** answers like a game. A small gesture moves one stop at once, and a firm flick
  moves two (640px within its first .42s, never its inertial tail). On touch the step commits as the
  finger crosses 22px and a fast swipe adds the second on release. **A flick never goes past the near
  edge of the next section:** it gets its second stop only if the first stayed in the section it
  started from, so no section can be skipped by scrolling hard. A step glides in .62s, a screen in .72 to
  1.05s. Pinned sections play to their settled state at their own pace, so nothing is ever
  half-built while you rest. A pass that made every gesture exactly one stop was cut: it made
  the page feel heavy.
  Separate wheel notches and key presses keep their rhythm.
- **Jumps** (the map, every nav link, Home/End) never
  scroll through the sections in between. The destination is lifted against the screen you're
  leaving, one real screen of scroll plays, then the page drops into place unseen. A pinned section
  is left and entered at its near pin edge, so its remaining steps are never scrolled past. Choosing
  another stop during a jump, a progress tick included, cuts straight to it.
- **Screen to screen** (every scroll between sections and every jump, both ways, except leaving or
  returning to the home screen, which stays a plain scroll so the marquee and ledger are never
  shrunk or dimmed), the outgoing screen sinks to .94, drifts up by 12% of the scroll and
  dims under the flat black scrim, up to 22%. Two rules close the entry on the leading edge
  of the next page. They share the scroll position of the two screens. All middle edges stay
  square. Only the footer keeps its 28px corners. The rules give a dark edge enough contrast
  without turning every page into a card. Measure the pages on refresh and release the held
  transforms at idle.
- **Arrival.** Draw the header and progress rails the first time a section opens. Let the first
  stroke of the drawing begin immediately. The intended diamond takes an outline during travel and
  the settled one keeps its fill. In the nav, a step makes the line longer or shorter (.45s at
  most). Between sections the next word lights at once and the line runs to it with the scroll, its
  front leaving before its back. Coming from the hero it grows out of the word, and going back it
  shrinks into it. Keep a mono label readable by replacing at most two changing
  characters at once. Each step in Shield and the career settles its title in with its description
  or tx lines right behind it, in one quick wave (a step's text reads as settled in about .6s). The
  mempool caption does the same. The pace follows the scroll speed, so a fast flick never
  queues up slow text.
- **Decode on hover:** the nav's mono links, the footer links, `shieldfinancial.com` and the
  letter's Gmail and Outlook links decode their text once per hover (fine pointers only, and not
  while motion is paused).
- **Reduced motion:**
  - no transitions: no push, load-in, word wave, decode or header draw. Screens cut and
    copy simply appears
  - no splash: the page is there at once
  - scroll jumps instead of gliding
  - the ledger draws only when something changes

## Links and history

- **Every section has an address:** `#shield`, `#career`, `#interests`, `#contact`. The names older
  links used (`#chain`, `#pool`, `#footer`) still open the same screens.
- **A link opens there.** The page is already on the section when the veil lifts. The hero is never
  shown and scrolled away from.
- **The address follows the reader.** At rest it names the section you are in, without adding to the
  history. Only a click that asks for a place (the nav, the map, the wordmark, “Back
  to top”) adds an entry, so Back undoes a choice and not a scroll.
- **Back and reload return to the step,** not to the section's first one: the entry keeps the exact
  stop. When the browser has already drawn the move, as with a swipe back, the page lands without a
  second animation.
- **Focus goes along.** After a nav or map jump, Tab and a screen reader carry on from that
  section.
- **A modified click is the browser's:** a new tab stays a new tab.

## Outside the page

- **The share card** (`src/static/og.png`, 1200×630) is drawn from the hero, so a shared link looks
  like the page it opens. `scripts/og.mjs` draws it from a build, so the order is build, draw, build
  again.
- **Printing gives a one-page CV** on A4, from the same data as the page. It is in the page, hidden
  on screen. Shield's steps have their own line for it (`cv` in `src/data.js`), because a heading
  and its prose have to share one there.
- **Agents read the same page.** The build puts a space between blocks, because an agent that strips
  the tags would otherwise read the email glued to the next word. The panels stay readable until the
  script has put the same text in its lists, for an agent that reads the page while it loads. The
  build also writes the page as Markdown (`/index.md`) from the same data. A rule in Cloudflare serves
  it at `/` to whoever sends `Accept: text/markdown` (Claude Code, Cursor and OpenCode do), and a
  browser never gets it. No `llms.txt`, WebMCP or agent card: agents hardly ask for the first, and a
  page with nothing to operate has no use for the others.
- **Cloudflare serves the page as built.** `wrangler.jsonc` uploads `dist/` as static files, with no
  code in front of them (the Worker only sees what is not a file), and lists the settings that live in the dashboard. `email_off` in the page
  stops Cloudflare from hiding the email from whoever reads the HTML.
- **Visits are counted twice, never with cookies,** so there is no banner to show. `src/js/visits.js`
  runs last, when the page has nothing else to do, and only on the real address. Cloudflare Web
  Analytics counts page loads and times them. The site's own counter adds the seconds each step was on
  screen and what was pressed, and reports when the reader leaves. `src/worker.js` stores one row per
  page load in a D1 database: country, source, kind of screen, seconds, presses. No IP address, no user
  agent, nothing that links two visits, and never what someone writes in the letter.
- **`npm run stats` reads it** (`-- 7` for the last 7 days). `/?me` stops counting the browser that opens
  it and `/?me=0` counts it again. A link with `?ref=cv` shows up as the source `cv`.
- **The last site's addresses** (`/resume/` and its PDFs, `/resume.md`, `/es/`) go to the home page,
  through `_redirects`. That resume quoted figures the page has dropped.
- **Fonts** are subsets, served as immutable for a year, so each file's name carries a hash of its
  bytes (`/f/g.<hash>.woff2`). A new glyph is a new address, never a stale file.

## Never

- A second accent hue. Green is not a brand colour.
- Gradients, glows, drop shadows or glass. The only translucency is the nav's backdrop when it
  is over content.
- Icon libraries or emoji.
- A radius other than pill, circle and the footer sheet.
- Centred compositions, except the mempool caption.
- Decoration that isn't part of the ledger world.
- Type sizes outside the role table.
- A serif anywhere but the footer's “gm.”
- → or ↗ typed as characters.
- A label that claims what the page can't know, like “Sent”.
- A custom cursor on touch, under reduced motion or over the letter's fields.
- Hard-coded colours outside the tokens, except the white used under `mix-blend-mode: difference`.

## Notes

### Signature test

These five decisions make the page itself. Protect them before anything else:

1. **The ledger as the hero.** Accounts are columns, their height is the balance, and transfers
   run live between them and the banks.
2. **The message bar is a transaction.** Typing becomes calldata and a gas estimate. Signing
   fires a transfer into the ledger, then opens the mail client.
3. **The career is a chain.** Its blocks are linked with real keccak-256 hashes. The two ends are
   marked, “now” and “genesis”, and the console knows the rest: finalized, justified, head.
4. **Interests are pending transactions.** They sit in the mempool and get included into
   block #5. A hairline fills with the gas they use.
5. **The splash.** The lu. mark draws itself, and its full stop opens into the page.

### Reading the passes

The rules are above. What follows is the record: what each pass changed, why, and what was tried and
dropped. A pass describes the site as it was that week. Where a later one reversed it, a note says
so.

### Pass 2: hardening (Dec 2026)

**Kept as is:** the palettes, the structure, both marks, the ledger, the transaction form and
both families.

**Changed** (each is its own commit):

- the gutter now measures from 100%
- theme details: selection, color-scheme, theme-color
- footer colour tokens
- two feedback timings
- focus rings and pressed states
- one links row at every width (since removed: nothing sits under the bar until you write)
- the marquee set a step smaller
- the Shield step lines and the narrow-phone stacking
- the mempool caption set as prose
- the footer bar's centred grid
- the splash plays once per tab (since: once per visitor)
- the cursor follower removed

**Tried and rejected:**

- **Fitting Shield's link on the title's line at 320** by shrinking the lockup and the pill. It
  needed three exceptions to the type table; stacking is one rule.
- **Hiding the hero's email on the narrowest phones** to keep one links row. The plain address
  was then the fallback when no mail client opens. (Later the whole row went: GitHub, LinkedIn and
  the address. Under the bar the only action is writing to Lucas; the footer links all three, and
  after a send “Didn’t open?” is the fallback.)
- **A pure-white hover for the orb and the footer links.** The pen is never pure white. The orb's
  hover is its magnetic pull, and it darkens when pressed.
- **A lighter footer rule for dark (#343432).** #232322 still reads as a hairline on #1A1A19, so
  no value was added.
- **Scaling the middle sections with the frame past 1600px**, as the hero does. Left for later:
  it touched the pinned stages' fit maths, and at 1920 the capped 1320 container still read as
  intended. (Done in Pass 11.)

**Removed accessory:** the dot-and-ring cursor that followed the pointer everywhere. Restored
later: it now fades over the send button and the orb, which was the complaint.

**Open questions**, both closed by Pass 11: the headline used the “where X meets Y” formula, and the
career's head block repeated the last Shield step's sentence.

### Pass 3: additions (Dec 2026)

**Kept as is:** the palettes, the structure, the frame, both marks, the ledger, the transaction
form, the hero headline and every hover visual.

**Changed** (each is its own commit):

- hover effects apply only where a pointer can hover; focus and pressed states work everywhere
- D0–D2 trimmed to cap height and baseline where `text-box` is supported, with the old rhythm kept
- phones get their own two-line lede (since removed: one lede for every frame, Pass 11)
- one nav control, `‖ motion`, pauses all ambient motion for the tab session
- the footer’s “gm.” is set in Newsreader italic, the one serif

**Tried and rejected:**

- **The serif on the hero’s “money meets code.”** The headline is what a person says, in Geist;
  a serif-italic second line is a common template and splits the sentence. The footer’s “gm.” is
  the one word said to you, so it gets the signature.
- **Instrument Serif, Fraunces, Libre Caslon Display, Bodoni Moda and EB Garamond** for “gm.”.
  Instrument and Garamond are too light at `--f-dim`; Caslon and Bodoni’s hairlines break up at
  56px; Fraunces reads playful and is everywhere. Newsreader’s display cut holds its strokes in the
  dim colour and matches the weight of “Come say hi.”.
- **Swapping the pause label between “pause” and “resume”.** A toggle with `aria-pressed` keeps one
  name; only the glyph changes, so the label and the name never disagree.
- **Zeroing the orb’s offset once “gm.” is trimmed.** It moved the orb 8px where the footer row
  wraps (about 901–950px); putting the trimmed depth back on `.gm` holds every case.

### Pass 4: the Shield header (Dec 2026)

**Changed:**

- Shield's title is plain type, “Shield” at D2, set like “The chain”. The filled mark is gone from
  the page. It was the darkest mass on the screen, parked top-left over a stage that is also on the
  left, so the whole screen leaned that way.
- The site link answers a question: “Curious what we build?” in prose `--mute`, then the
  `shieldfinancial.com ↗` pill, on the title's line at the right edge. It's a quiet advert for
  Shield, and the pill no longer floats alone. Phones (≤900px) keep the bare pill, as the question
  doesn't fit beside the title.

**Tried and rejected** (prototyped and compared at 1440):

- **The lockup over the copy column**, mirroring the chain completely, with a “pays suppliers
  abroad?” line and button at the foot of the column. It balanced the screen, but kept the heaviest
  mark on the page.
- **The ad as a pending transaction**: a dashed card at the bottom right (from / to / memo) that
  turns solid on hover. It was the most on-concept, but too loud for a section about his work.
- **Shield's mark painted on the head tower** (on the roof, then on its lit wall). On the roof the
  isometric squash turns it into a blob. The wall version was cut on review: the drawing stays
  pure volume.
- **A “Hi.” lead-in** on the question. Cut on review; the question stands on its own.


### Pass 5: Shield, named in its first step (Dec 2026)

**Changed:**

- The header has no visible title: “Shield” is an `h2` for screen readers only, and the eyebrow
  (“Now · where I work”) shares one row with “Curious what we build?” and the site link.
- Step 00's title was plain type, “I joined *Shield* early.”, with “Shield” slanted, underlined and
  decoding under the pointer. The step and its link went in Pass 11. The eyebrow and the site link
  stay.

**Tried and rejected:**

- **A selection sweep**: an ink parallelogram swept in and parked on the word. With even margins
  on the slant, its right edge still touched the “e” of “early.”.
- **Shield's real logo beside the header title**, at cap height and at their lockup's proportions:
  a chip sitting above the word, or a heavy block pressing on the eyebrow.
- **The lockup at full title size inside the step title**: it read as part of the word.
- **A rounded half-height white chip** with the lockup: it floated mid-line like a button.
- **A square white box at selection height** with the lockup inside, matched to their PNG within
  0.5%: correct, but still a logo pasted into a sentence. A brand name that's a link says it
  more quietly.

### Career header: the age

The right edge of the career's header shows how old he was when the block in view was mined, in the
label style: `AGE 22 YRS`, with only the value in ink.

- **Per block.** Past blocks show whole years at the block's date (a month-only date counts from the
  15th, a year-only one from mid-year): 22, 22, 19, 18, going back from the head. The head ticks
  live to eight decimals, once a second. The number rolls to the new value between blocks.
- **No day.** Only the month is known. The maths starts on 1 October 2000 (midnight in Buenos
  Aires), and neither the day nor the birth date is printed.
- **Not “genesis”.** Block #0 is already the genesis pill, so the birth is not called genesis too.
  The eyebrow, “Career · back to genesis”, carries that idea.
- **No pill.** Nothing here is an action, and a bordered value next to Shield's link would read as
  one.
- **Motion.** The head's ticking and the roll stop under reduced motion and while `‖ motion` is
  paused, and the live tick runs only on screen.
- **Screen readers** get “At this block, age 18.” (“Now, age 26.” on the head).
  The visible line is `aria-hidden`.

### Pass 6: a smaller hero, and a way back up (Dec 2026)

- **Hero a step smaller.** The desktop headline went from `clamp(56px, min(5vw,9.4vh), 116px)` down
  to a 98px cap, and the lede, kicker, bar and button with it. Reversed by Pass 11.
- **Back to top.** The footer bar ends with “Back to top” and a 38px round ↑ (the label drops on
  phones; its name stays in `aria-label`). It uses the same skip as the nav's wordmark: the page
  goes straight to the first screen and glides the last stretch, so the sections in between are
  never scrolled past.

### Career illustrations

Each illustration fills its own stage. Centre it between the header and the progress rule
on desktop, and above the copy on phones.

One stroke survives each change of subject. Going back from the head, it is the main branch where
three agents merge their work, then a slice through a statistical surface, then the circle two
transfers follow around Ethereum, half a turn apart, then the waveform of the German radio app, and
at genesis the leading edge of the hydrofoil. The head's cube has a plain front face and a pulsing
green light on top.

Keep the foil’s front wing and fuselage in one outline. A dashed second span gives the moving
cross-section something to compare. Every drawing uses the same pen and face tints as the ledger.

The stroke follows the panel timeline in either direction. Each drawing moves from its
first visible frame through its last. During a crossfade both clocks run, so the cubes
already orbit as Ethereum rises. A direct jump lands on the chosen model. Reduced motion
shows the finished drawing at each step.

### Keys: a game menu (Dec 2026)

- **No press is dropped.** The arrow keys, Page Up/Down and Space used to wait out a gate (.4s in a
  pin, up to .78s between sections), so a quick second press was lost. Now a press mid-glide retargets
  to the stop after the one you're headed to at once, and the glide's Hermite chase keeps the speed
  continuous. A press during a jump (Home, End, the rail) is buffered and plays when it lands.
- **Rhythm sets the pace.** The first press of a run keeps the authored glide (.62s a step). A press
  within .52s of the last, or mid-glide, glides in about the time between them (×1.25, .22–.55s; a
  whole screen ×1.4). A held key steps every 150ms whatever the system's repeat rate, gliding .24s.
  The pinned section's build speeds up by the same factor (`PACE`, never below .3), so it keeps up
  with the scroll. Nothing passes the first or last stop. Touch is unchanged.
- **A mouse wheel is the keys.** Each notch is a press, with the same rhythm rules: two quick notches
  are two stops, fast; a spun wheel steps at most every 150ms (two at once, then one per 150ms, the
  extra notches dropped) and stops within a step of letting go. A trackpad keeps the gesture rule (one
  step per swipe, the inertial tail ignored). The web doesn't say which device sent a wheel event,
  so the handler reads the leaks and defaults to "trackpad" when unsure: `deltaMode` in lines
  (Firefox, read before `deltaY`); a legacy `wheelDeltaY` that is a whole multiple of 120 and not
  `-3×deltaY` (Chromium on macOS, ~4.0002px / -120, and on Windows, 100px / -120, smooth scrolling or
  not; a Mac trackpad is exactly -3×); and for Safari, whose notch (4px / -12) has the trackpad's
  ratio, timing: a lone event of 4px+ right after another lone event (no event in 45ms either side)
  is a notch, because a trackpad streams every frame. So in Safari the first notch of a run steps
  the trackpad way. `?wheel` in the URL shows a log of each wheel event
  and how it was read, to check a real mouse.
- **There was a hint,** two keycaps under the section rail that lit with the arrow keys. Pass 11
  removed them with the other accessories.

### Pass 7: no visible section titles (Dec 2026)

**Changed:**

- **The chain and the mempool lose their visible titles, as Shield did.** “The chain” and “What
  I’m into” are `h2`s for screen readers only. Each screen had two display lines fighting (the
  section title and the step title); now the step title is the only big type, and the step is the
  content. The block numbers and the hashes already say “chain”, so the label only
  explained the joke.
- **One header row in all three sections:** the eyebrow on the left edge and one quiet item on the
  right edge. Shield: the question and the site link. The chain: the age, now on the eyebrow's
  line. The mempool: the gas meter, its first label on the eyebrow's baseline.
- **The chain's header no longer says when he was born.** It shows only the age at the block in
  view. Screen readers get “At this block, age 18.”
- The mempool's eyebrow reads “What I’m into · block #5” (#8 until Pass 11).
  “Mempool” is jargon for a list of interests, and with no title under it the eyebrow is the only
  name the section has. The eyebrow is `aria-hidden`, since the hidden `h2` already says it.
- **Short windows (≤540px tall) keep the eyebrows.** They used to drop them to make room for the
  title; now the eyebrow is the name.
- **Under 381px** the chain's age still takes its own line under the eyebrow: the head's live age
  (eight decimals) doesn't fit beside it.

### Pass 8: the composer (Dec 2026)

**Changed:**

- **The bar is the door.** Touching it, or tabbing to it, grows the pill from where it sits into a
  centred “Sign message” sheet: `to`, an editable `subject` (“gm Lucas” by default), a body, and the
  live calldata and gas. Focus is already in the body when the morph starts, so you just type.
  (First tried: open only once the text outgrew the bar. Rejected: a click is the clearer moment,
  and the sheet shouldn't move while you type.)
- **Continuity is the effect.** The surface that grows is the bar's own pill (its ink edge, its
  radius easing from 999px to 28px, the footer sheet's radius). The bar's line (the draft, or
  the placeholder when it's empty) flies into the body's first line. Sign & send glides from the bar to the sheet's corner. The
  `to` address decodes like the step titles. Expo-out, .85s.
- **Sending folds it into a block.** The sheet squares up, tilts into the ledger's own isometric
  tile (rotateX 54.74° after rotateZ 45°, orthographic), and shrinks as it drops into the bar's
  button. The bar then says Signed ✓, and its transfer plays as before.
- **The sheet is the only editor.** Esc, the esc key cap or a click outside closes the sheet back
  into the pill and keeps the draft. The bar shows the draft flattened (` ↵ ` for breaks) and is
  read-only, so a break is never lost. The bar's Sign & send sends a draft as before, or opens the
  sheet when there's none.
- **Keys:** ⌘↵ (Ctrl ↵ elsewhere) signs, Enter in the subject moves to the body, Tab stays in the
  sheet. While it's open the stepper ignores wheel, touch and keys, and the body scrolls on its own.
- **Phones:** the sheet hangs 12px under the top of the visual viewport and ends above the keyboard.
  Focus moves to the body before the morph starts, so the keyboard never drops.
- **Reduced motion:** the sheet appears and leaves at once, with no morph or fold.

### Pass 9: the hero is the letter (Dec 2026)

Pass 8's sheet worked, but it was the template answer: a blurred backdrop, a centred rounded card,
form rows. Every site has one, and it hid the page to write on it. Now nothing opens over the page.

**Changed:**

- **Touching the bar turns the hero into the letter.** The copy is selected first, line by line
  top to bottom (white under `difference`, so it is ink on ground in both themes, like
  `::selection`), then typed over: the kicker's slot says `TO achaval.lucas@gmail.com` (the address
  decodes), **your subject takes the headline's place at the headline's size** (D1, “gm Lucas” offered
  and selected, so typing replaces it), and your body takes the lede's place, at the lede's size, in
  ink. The bar stays exactly where it was, at the same width. Focus is in the body on the first
  frame; the selection takes about a quarter of a second, and keys typed during it land.
- **The bar is the platen.** The letter is bottom-anchored, as the hero copy is, so it grows upward
  out of the bar like paper out of a typewriter. When it reaches the nav, the body scrolls and the
  line you're typing stays just above the bar (typewriter scrolling). The ledger keeps running and
  clears out of the paper: a mask keeps it drawn above the letter and to its right.
- **Type voices.** The subject is Geist 600, the body Geist at the lede's size: what a person says.
  The bar keeps its mono, and on send the words become mono hex, what the machine records.
- **Signing turns the words into their bytes.** Left to right and top to bottom, each word flickers
  and lands as the next digits of its own UTF-8 hex (the step titles' decode, run the other way),
  frozen at its width so nothing reflows, mono shrunk to fit. Then the body feeds into the bar,
  then the subject, the bar says Signed ✓, the transfer fires and the headline comes back. About 1.1s.
- **Never lose a draft.** It is saved to localStorage on every key, so a reload, a closed tab or a
  mail client that never opens loses nothing. The bar shows it flattened (` ↵ `), read-only.
- **Ways out** include Esc wherever focus is, the `esc` key cap (`close` on touch), the nav
  and the rail. With focus outside the fields, arrows, Page Up/Down and Space put the letter
  away. Home and End also jump to the first or last screen. A close or a jump during the
  opening finishes it first, so no key is ignored.
  A wheel or swipe outside the fields doesn't scroll the page; it lights the cap for half a second,
  the way a held step key lights. A click on the paper around the fields, or on the ledger (which
  still takes transfers), keeps the caret where it was. Focus cycles cap → subject → body → Sign &
  send while the letter is out, and goes back to the bar when it closes.
- **The bar opens on a touch, a click, or Enter/Space, never on focus.** Tabbing through the page
  never rewrites the hero (WCAG 3.2.1). A keyboard-focused bar says “↵ to write to Lucas”, and
  screen readers hear “Write to Lucas. Press Enter to write a letter. It opens in your mail app.”
- **Keys:** ⌘↵ (Ctrl ↵) signs, and Enter in the subject goes to the end of the body. While writing,
  the bar says what signing does: “⌘↵ opens your mail app” (“Opens in your mail app” on touch).
  The body carries the same sentence for screen readers (`aria-describedby`, `aria-keyshortcuts`).
- **An empty letter isn't signed.** ⌘↵ or Sign & send on an empty body lights its placeholder in
  ink and keeps the caret there, as the bar's own button opens the letter when there's nothing to send.
- **After signing** focus lands on Sign & send, and a polite live region says “Signed. Opening your
  mail app.” The signed letter is kept (opening it shows it, to resend or copy) until it is edited,
  which makes it a draft again. Nothing is cleared on its own.
- **Clear.** The draft is kept on purpose, so there's a way to drop it: “clear” in the To row,
  left of the esc key. A mono word in `--mute`, underlined on hover like the links, not a key cap:
  the cap is the way out and clear must never read as one. It's there only when the letter has
  something in it (a body, or a subject other than “gm Lucas”), and hidden rather than removed so
  esc never moves. It empties both fields and the stored draft, sent mark included, and turns into
  “undo” in ink for 6 seconds; typing, closing or the time running out makes it final. A click
  puts the caret back in the empty body; from the keyboard, focus stays on the word, so undo is one
  more Enter. The live region says “Letter cleared. Undo is next to Close.”
- **Didn't open?** A mailto opens whatever the system calls its mail app, which may be none, or not
  the one you use, and the page can't tell (a site can't detect Gmail). So after every letter the
  row under the bar, empty until then, offers it again: the same letter in Gmail's and Outlook's web
  compose (new tab, address, subject and body filled in), or as plain text on the clipboard (“Copied
  ✓” for a moment). It shows either way, because the only clue, whether the page lost focus, can be
  wrong both ways. Since Pass 11 the clue chooses the words: “Not there? Gmail Outlook Copy” if it
  did, and in the bar “Didn’t open? Use these ↓” if it didn't, with the question gone from the row.
  It stays until the letter is opened again, and for that visit only. Below 340px the question drops
  out so the row stays one line (the group's label still asks it).
- **Focus in the fields is the caret.** The subject and body don't get the 1.5px ring: a ring
  round a headline-sized field turns the page back into a form. The hard ink caret, the letter's
  own layout and the bar's hint say where you are. The fields show the system's I-beam; the dot and
  ring step aside over them.
- **Two tabs:** a tab with its letter put away follows a draft edited in another (`storage` events).
- **On phones**, the nav, ledger and marquee keep their positions as the selected copy fades
  into the letter. The bar stays put until the keyboard takes up space. The letter then follows
  the visible area above the keyboard and eases back when it closes. In short landscape views,
  the address and bar sit on the left and the fields use the space beside them. The body stays
  at 16.5px to avoid zoom on focus.
- **Reduced motion:** no selection, no wave, no fold: the letter swaps in and out at once.

**Considered and rejected** (research: Awwwards' full-screen contact patterns, iA Writer's focus and
typewriter modes, Ledger's clear-signing review flow, telegram forms priced by the word,
mempool.space's projected blocks, Superhuman and Hey's compose views):

- **The Pass 8 modal.** Generic: the blurred veil and centred card are a template, and it covered
  the one screen that has a point of view.
- **A full-screen “paper” takeover** (the page wipes to a blank sheet, Hey and iA style). Calm, but it
  throws away the ledger and the hero to show an empty page any site could show. On phones the
  shipped version becomes full screen anyway, without leaving the hero's grammar.
- **The footer sheet rising** (the dark contact sheet slides up over the page as the writing
  surface, “the next block”). On-concept, but it is a modal with better branding, it fights the
  jump engine, and dark-on-light flips the palette mid-thought.
- **Hardware-wallet review** (write, then page through To / Subject / Body hash / “Hold to sign”,
  as a Ledger does). Faithful to signing, but it adds friction to sending a mail, and hold-to-sign
  is a gimmick when nothing is at risk. The decode-to-hex keeps the idea in one second.
- **A telegram** (a ruled form, words counted and priced, STOP for full stops). Charming for one
  line and wrong for a long letter; ruled lines read as notebook skeuomorph.
- **Your message as a pending tx in the mempool** (scroll down and it joins the river). Wrong
  place to write: that screen is a pinned section the stepper owns.
- **A raw-input inspector** (text left, live hex right, as a block explorer's input data panel).
  Hex beside prose is noise while you write; it belongs to the moment of signing.
- **Mono for the body**, as the bar is (iA's argument: mono slows you down). It made the letter
  read as calldata before it was signed, and the hex wave lost its contrast.
- **Per-letter hex** in the wave: narrow letters got subscript-sized digits and a high-nibble-only
  version read as `6767…`. Per word, with the real hex stream, reads as data.

**Review (a second agent, Dec 2026)** found 13 defects. All were fixed as above: Esc only worked
with focus in the letter; Home/End and a rail click mid-opening left the letter open off screen with
the page frozen; a sent draft was cleared on the next visit, losing it exactly when no mail app
opened; after a send the bar looked unsent and hid the plain address; the ledger squashed or emptied
when a phone keyboard or rotation resized the hero; focus dropped to `body` after ⌘↵; tabbing onto
the bar rewrote the hero; closing a sent letter un-marked it; keys were ignored during the opening;
an empty letter could be signed; Enter in the subject put the caret at the start of the body; an
emptied subject had no placeholder; and nothing said Sign & send opens your mail app. Also from the
review: the cap's tracking is 0 (the micro role) and its edge `--dim` (field edges), the I-beam over
the fields, and longhand font properties in the hex mirror for Firefox. Left open: mail clients
truncate long `mailto:` bodies (Outlook at about 2,000 characters), and a real iPhone is untested.


### Pass 10: the header row is a ruled edge (Dec 2026)

**Changed:**

- **The top of each screen is drawn like its bottom.** The header row has the progress row's form:
  the eyebrow, a 1px hairline in `--line`, then one item on the right edge. The two rows frame the
  screen like the ruled lines of a ledger page, and the eyebrow no longer floats between the nav and
  the content. In the mempool the gas meter's rail is the hairline, and it fills as txs are included.
- **One row, one y.** Every header row is 36px tall (the pill's height), with items centred on the
  line. It hangs at a fixed 88px, not `max(84px,11vh)`, so the eyebrow sits at the same place on
  every screen and at every window height. It used to move 6px between sections.
- **A label column.** On desktop the eyebrow sits in a 188px column, as the progress label does, so
  the hairline starts at the same x on all three screens. The progress label takes the same
  188px (it was 9.5em), so the top and bottom lines of the frame start on one vertical.
- **The age is one voice:** `AGE 18 YRS` in the label style, with only the value in ink. It used to
  be three sizes and colours in seven characters.
- **Shield's right edge is the pill alone.** “Curious what we build?” was 16.5px sans next to an 11px
  eyebrow, so it was the loudest thing in a row meant to be quiet (Pass 7).
- **Gaps are 16px** in the header and progress rows. They were 18px, which isn't on the scale.
- **Phones:** Shield and the chain drop the hairline, because the eyebrow and the right item fill
  the row and the line would be a sliver. The mempool's meter takes its own line, rail then label.

### Easter eggs: the page is a node (Dec 2026)

Three things for the curious, all inside the ledger world: no new colour, size or face, and nothing
shown unless someone goes looking.

- **The chain is tamper-evident.** The chain panels are its data. Edit a title or a tx (DevTools,
  `designMode`) and a `MutationObserver` rehashes that block with the same keccak-256, as you type.
  The block goes invalid: a dashed pill reads INVALID, the new hash is struck through, and
  a `canon` row under it shows the real one. The blocks built on it, every newer one, go invalid
  too. The affected illustrations dim and their shared stroke goes dashed. The progress label reads
  `#2 FORGED · 2 UNLINKED`. A reorg restores the words and illustrations 2.4s after the last change.
  The hash scrambles back to its canonical value and the label reads `REORG · DEPTH 3` for 2.6s,
  then goes back to saying nothing. The console logs a geth-style WARN, a table of canonical against
  forged hashes, the reorg, and one line that depends on the block's status (genesis, finalized,
  justified or head). Undoing your own edit heals quietly. Only words count: the page's own writes
  to `.num` and `.hashes` are ignored, and a replaced `<article>` is put back. Labels stay inside
  the 188px label column.
- **The console is a node.** On load it prints a geth boot log (`INFO [12-10|19:53:12.004] …`,
  hashes cut geth's way, `abc109..6c2f6f`), and `window.lucas` answers JSON-RPC from the chain the
  page draws. `latest` is the head, `safe` is the justified block, `finalized` is the last final
  one, and `pending` is the mempool's block #5, whose hash is `null` as a pending block's is.
  The short hashes printed on the page work in `eth_getBlockByHash`, and so does the hash of a block
  you proposed. `eth_sendTransaction({value})` queues a real “your tx” transfer in the hero ledger,
  which flies once the ledger is on screen. `eth_estimateGas` prices calldata the way the bar does.
  `request({method, params})` is EIP-1193, and an unknown `namespace_method` throws geth's own
  -32601 message. The version is his age as a semver (`Lucas/v26.2.0-stable/buenos-aires/mate`), and
  the chain id is `0x7d0`, 2000. `lucas.help()` lists the methods and hints at the tamper egg.
- **You can propose block #5.** Ethereum has had no mining since the Merge, so the visitor stakes
  instead. Type `stake` anywhere outside a field (a view-source comment says so), or send 32 ETH to
  the real Beacon deposit contract, `0x00000000219ab540356cBB839Cbe05303d7705Fa`, from the console
  (`lucas.help()` says so). RANDAO picks your validator for the next real 12s slot, never less than
  3s away, and the page goes to the mempool's last stop.
  - “Easter egg unlocked.” appears immediately. The slabs fan out, stars and confetti burst
    from the block, and “Say hi to Lucas” pops into place. Paused and reduced motion skip
    the celebration. The small label counts down (`BLOCK #5 · SIGNING IN 7S`).
  - Clicking the button or pressing Enter jumps straight home and opens the letter with a
    joke about finding the egg. An existing draft takes precedence. The block keeps going
    in the background.
  - At the slot the block is signed: a real keccak-256 of the six interests, the slot and the
    proposer, linked to #4's hash, so every proposal has its own hash. The slabs flash ink from top
    to bottom, like a seal pressed down.
  - The header's gas meter becomes the attestation meter (`97 / 128 ATTESTED`). Past two thirds it
    is justified, and an epoch later (1.4s) it is final, with a few of the committee always
    offline.
  - Once final, the block celebrates again. The footer counts 6 blocks, and `latest` and
    `finalized` over RPC are your block (with `proposer: "you"`). Typing `stake` again replays
    the reveal for the same block. A reload starts with block #5 pending again. The console
    logs each step in geth's format.
- **gm. turns gn. after dark,** on the visitor's clock, from 19:00 to 05:00, checked every minute. The
  footer, the bar's placeholder and the letter's default subject all say it. The Newsreader subset
  is `text=gmn.`, so the serif still carries only the glyphs it sets.

### Transitions: screens push, sections load (Dec 2026)

Only how things move between states changed. Copy, order, layout and colour are as they were. A
first pass (text-only wipes, and a full-screen flood of tiles over jumps) read as effects on words,
not as an app, so it became this. Skeleton bars over the words were tried next and dropped: the
words weren't there to read until the bar left.

- **Screens push, they don't scroll by.** See Motion. The pair is found from the layout (the block
  whose top is on screen, and the one above it); a jump names it, since its lift puts the
  destination next to the screen you leave. Styles are put back the moment a pair ends, and on
  every ScrollTrigger refresh.
- **A screen loads as it lands,** in a fixed order: header, stage, panel, progress row.
- **Words settle into the lattice.** Headline, lede, step titles and the Easter egg's caption arrive
  word by word in one continuous wave: each word comes up from just below and behind along the
  isometric axis (14px left, 22px down, tipped back 55° on its baseline, 600px perspective) and
  lands with `expo.out`. As the splash opens, the hero's headline and lede take .39s a word, 14ms
  apart. A step's text is quick (Dec 2026, the owner found it slow to "render"): .2s a word, at most
  12ms apart, each line starting within 90ms of the one above, so the lines overlap the title.
  `transform` and `opacity` only. Words are inline-block spans only while it runs (an underline is
  carried onto its word); the text nodes are put back exactly as they were, at idle once the last
  word lands. If splitting would change the element's size it isn't split, and the element arrives
  whole. That check is measured ahead of time at idle (per text and width), so a step that fires
  reads no layout. Descriptions and tx lines were typed on in hard steps at first; they now settle
  in with their title. Tried and dropped: a fade-and-rise (too generic) and words confirmed in
  blocks with a hop and a per-letter colour cascade (it moved `top`/`left` and stepped in beats, so
  it read as lag).
- **Mono labels decode.** A decode
  only touches an element whose single text node it owns, and it backs off if anything else writes
  the text. Caps labels flicker digits only, so no lowercase ever shows in a caps label.
- **GPU only:** `transform` and `opacity` on screens, stages, words and the scrim, `transform` on
  the hairlines. No layout is animated. The scrim is `aria-hidden`.
- **On the compositor, like a video (Dec 2026).** The word wave and a screen's load-in are Web
  Animations, so a busy main thread (canvas redraws, pinned timelines, the scroll) can't stall them.
  The curves are sampled into CSS `linear()`, so they move as the tweens did. Every animation fills
  backwards only: when it ends the element is simply itself again, with no inline style to clear and
  nothing to snap. A hidden start is opacity .004, not 0 (under one 8-bit step): the compositor
  doesn't raster a layer held at 0, so it would reach the screen a frame before its pixels did
  (measured as dropped frames). Each pinned timeline is played out and back once at idle, so the
  first jump onto its last state doesn't read hundreds of start values mid-frame. Measured in
  Chromium with the Mac's GPU, at normal speed and at 4x CPU throttling (frame times, Chrome's
  dropped-frame count, long tasks).
- **No library.** This was built on GSAP and ScrollTrigger. Both have since been replaced by the
  page's own small engine (`src/js/engine.js`), which keeps their names for eases and triggers.

### Carried forward, first half (Dec 2026)

The drawing starts with one transfer. The full stop opens on a slab in flight, so the first
thing you see through the hole is something you can do yourself. The roof that receives it
supplies the outline of Shield's first slab. Only the outline crosses the band. The balance
belongs to the account where it landed.

- **The account you touch pays.** Its last slab leaves an empty, dashed footprint. A square
  on the receiving roof marks the slab you can send on for the same amount. A resize keeps
  the accounts and their balances and cuts to the new drawing. This memory lasts for the page.
  Check the route again on release. If the other end filled up, find another free account.
  If none is free, the slab settles back and the reader hears why. No balance changes.
- **The lens belongs to the drawing.** The old follower could cover an address just as you
  tried to read it. (Since then the dot and ring became the pointer everywhere, see Motion. Over an
  account the ring still steps aside for the lens.) Hover only names the account:
  no slab lifts out and no route is previewed. A press sends, and a swipe that leaves the
  slab before release cancels it, so swiping over a column is as safe as swiping over the paper.
- **The band stays on the page.** The first scroll keeps its speed and distance. The little
  cube between two words passes an outline from one drawing to the other. In reverse the same
  edges meet in the opposite order. Where the drawing has no room, keep the two rules alone.
  Measure the gap between the eyebrow and the link. The header rule disappears on a phone,
  but the gap is still there. Both drawings give the pen their actual corners. A small canvas
  carries the outline because changing an SVG path here made the browser lay out the page
  again on nearly every frame of the glide.
- **A jump can interrupt a step.** If two screens are already moving, cut straight to the
  requested stop. Showing an unrelated screen for a moment would make a shortcut harder to
  follow than an ordinary step. A jump from rest keeps its one-screen glide.

Reduced motion shows the settled balances. The step titles, their lines and the time they take to
settle stay as they were.

### Carried forward, second half (Dec 2026)

The outline can go on to the next drawing. The balance stays where it landed. Come back to
the ledger and the same amount opens over the marked roof. That distinction matters most on
the first scroll. The cube in the band is the source of the line. Let the outline pull free
while the cube is still visible, then carry the slab the rest of the way on its own. The lower
rule clears the nav before the band disappears behind it.

- **Close one entry before opening another.** The two fine rules on the incoming edge share
  its scroll position. The screen behind still sinks, drifts and darkens. Only the footer
  has rounded corners. Draw the section rails once. A diamond outlines the destination as
  soon as you choose it and fills on arrival. A distant choice shows only the block you asked
  for. Keep the title's head start and the word wave exactly as they were.
- **Shield stays as it was.** A pass that measured each interval, inked the columns on
  contact, made the columns pressable and ran the agents only once the camera settled was
  cut: the traffic restarted on every arrival and the marks read as boxes. The agents bob
  and trade packets with the door on their own clock, as before.
- **The parent is the next hash.** The career reads newest first, so on adjacent desktop steps the
  parent row's value moves up one row and becomes the next panel's hash. Going forward in time it
  moves back down. Give it the space to itself until it lands. Pressing the illustration, its hash
  or its progress diamond checks the words against the linked digest. A fine inset line marks the
  verified diamond. An edit clears the marks from that block up to the head before the repair runs.
- **The mempool stays as it was.** A pass that let you press a slab up into the block and
  drew a line from each word to its slab was cut: the press felt like a toy and the line like
  a laser. Slabs drop in on the scroll, as before.
- **Sign from a known account.** Reserve two free roofs while the words are still on the
  page. Give the subject and the body one mono size each. Print only whole bytes. A narrow
  letter can borrow space from the next word. Undo restores the body selection and scroll
  position. The bar stays fixed. On a wide sheet the line reaches from its edge to the
  reserved sender. A phone cuts from the ink on the button to the rim
  on the roof so the line never crosses the letter. The mail app still opens on the same
  schedule. Only the simulated credit gets a receipt.
- **Use the period twice.** The last circle of the original mark seats against the closing
  rule. Its path and the letters stay in the same SVG as the nav mark. Pressure takes the
  rim of the orb inward and leaves the target and the address where they were.
- **Let the reader set the pace.** The theme changes when the ink half of the switch turns edge on.
  Motion pause holds the band and stops automatic sends while money already in flight lands. The
  camera settles after its first second so the drawing stays in place beside the text. One roof tile
  slowly takes ink and the head’s age updates once a second. Pause, reduced motion and leaving the
  page stop those movements. The hero keeps circulating while it is in view. When the tab goes away,
  finish the posting once. On return, update the clocks. Never run through the traffic that might
  have happened in between.

The drawing and the keyboard share a stop. When the page changes size, the mark stays on
the same account. Measure the drawing when the size changes and at the press. Once an edge
starts moving, its two ends and the time are enough to draw it.

### Pass 11: the proof, sooner (Dec 2026)

A review scored the page as a founder deciding whether to write to him. The concept scored 9; proof
of work and sharing scored 3. The page asked for 21 key presses and paid them back with claims. This
pass changed what the page says and in what order. The drawing style, the palette, the ledger, the
letter's mechanics and the footer stayed.

**Changed:**

- **18 stops, not 22:** Shield has three and the career five. What I'm into kept its eight.
- **The headline says what he does:** “I build payment systems for dollars and stablecoins.” It
  replaced “Building where money meets code.”, the “where X meets Y” formula Pass 2 had left open.
  The keyword set in JetBrains Mono went with it, and the font with the keyword. The caret stayed.
  The lede carries the role and the number: “Tech lead at Shield, where our platform has
  processed $700M+.”
- **The name is type, not a label.** It was 10.5px grey caps, the smallest text on the first screen.
- **Pass 6 was reversed.** The headline is back to 72px at 1440, and the lede sits above body size.
- **One poster number.** “$700M+” was the same size as “High school”.
- **The career reads newest first,** from the head back to genesis. Each panel's parent hash becomes
  the next panel's hash, which is how an explorer walks a chain. Eight blocks became five: joining
  Shield went into the head, personal projects into “First lines of code”, school into genesis. The
  home server and the payment between a bank and a stack of coins lost their drawings with their
  blocks. A block can print a phrase instead of its date (“Joined Jun 2024”). The hash still covers
  the date.
- **The progress row stopped narrating.** “Block #4 / #7” and Shield's step labels repeated the
  panel. The career's label now only speaks when a block was tampered with.
- **The mempool is the original one,** section and content. Only the block's number moved, from #8 to
  #5, because the career has five blocks now. Its title and copy grow with the rest on wide screens.
- **Contact says what it does,** and the bar stopped saying “Sent” (see States). Pass 9 had refused
  to guess whether a mail app opened. The page still offers every way out each time, but now it says
  which it thinks happened.
- **The nav is the map:** Shield, Career, Interests, Contact. The clock left it and stays in the
  footer. Every section got an address, and Back and a reload return to the step (see Links and
  history).
- **Printing gives a one-page CV,** and the share card is drawn from the hero.
- **The splash plays once per visitor,** not once per tab.
- **Removed accessories:** the key caps, the scroll bar's tag on every step, the clock in the nav.

**What the review changed.** A blind design review, a bug hunt and a fact audit read the finished
pass:

- **“Payment rails” became “payment systems”.** “Rails” claimed too much. The bar's width moved with
  the word, since it ends under it.
- **Four Shield steps became three.** “I joined Shield early.” was a nearly empty screen that only
  set up the next one. Its fact went into the $10M step, and its decoding link went with it.
- **Every arrow became Geist's ↑, turned.** → and ↗ had been the system font's all along.
- **The career's hashes hang from one line.** The longest list sets where, so they never move
  between blocks.
- **Wide screens grow.** The container stopped at 1320px, so at 2560 the middle sections used half
  the window. Container, titles and copy now grow together from 1600px.
- **Fonts got a hash in their names.** They were served as immutable under fixed names, so a
  returning browser could have kept the old subset for a year.
- **Bugs fixed:** a progress tick clicked during a jump locked the page; ↓ or Page Down during the
  splash was lost; the address stayed behind after the letter closed; `eth_getBlockByHash` didn't
  find the block you propose; a swipe back animated twice.
  `scripts/verify.mjs` checks the first two, the lookup, the fonts and the arrows.

**A second blind review** compared this pass with the site before it, on the same 11 criteria: 5.7
for the old one, 7.5 for this one. Its faults that could be fixed without new facts were:

- **“Justified”, “finalized” and “head” left the page.** They mean something to people who run
  nodes. The middle blocks have no pill, the first one says “now”, and every job shows when it
  started and ended.
- **Career is in the phone's nav** from 390px up. Below 540px it used to be missing, so nothing was
  marked on those five screens.
- **Tall phones show the career's hashes.**

**A hard flick stopped skipping sections.** It had no ceiling: one more stop for every 260px meant
that from the hero a hard one passed all of Shield and landed in the career. Fewer stops made it
worse. Now it moves two at most (see Scroll), which keeps a firm flick quicker than a gentle one.
A dropped frame also used to read as a second flick, because it joins two events into one.

**The nav's diamond became a line.** A diamond under a word was a second copy of the ones at the edge, too
small to read and with nothing to say about the word above it. The line says which section and how
much of it is left, with the dash rule the drawings already use. Tried in the real nav and
rejected: a plain underline (says only which), a line that fills like a meter (reads as loading),
separate slots (the read part didn't hold together) and a filled block (too loud for a nav this
quiet).

**The map became one control.** Each line was a button 30 × 8px, too small to press by WCAG 2.5.8, and
Lighthouse took 4 points for it in wide windows. Rows of 24px would have made it three times taller.
Now it is a scroll bar in the accessibility tree: one Tab stop where there were five, and the page's keys move
it. The lines didn't move.

**The five diamonds at the edge became the map.** They only said which of five sections you were in,
which the nav already does, and gave a name but no reason to go. The owner asked for the kind chats
use. Tried in the real page and rejected: a gap between
sections (it broke the swell, and the owner preferred one block), upright dashes like the nav's (still five sections) and one
long line that fills as you go (a second scroll bar beside the first).

What it still misses is proof of the Shield work. That needs facts only he can clear.

**Tried and rejected** in this pass: “rails” in the headline, the opening Shield step with its
decoding link, and → and ↗ typed as characters. The reasons are above.

- **Side projects in place of the interests.** For a while this section was a list of six projects
  with links, and two of them had a case study page. The owner doesn't want to showcase side
  projects and preferred the section as it was, so all of it went. Don't bring it
  back unless they ask. The reviews above scored the page with that list on it.
