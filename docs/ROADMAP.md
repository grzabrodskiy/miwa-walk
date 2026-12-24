# Miwa Walk — Roadmap

Milestones follow the usual studio sequence: find the fun in graybox, lock the
feel, then build one shippable-quality vertical slice before scaling up
content.

## M0 — Foundation ✅

- Vite + TypeScript + PixiJS v8 scaffold; lint, format, tests.
- Fixed-step deterministic sim with seeded randomness; render interpolation.
- Input action layer (keyboard plus touch buttons and hold-to-walk).
- Graybox street: 5 parallax layers, 3 lanes (the blurred foreground layer was removed).
- Owner strength/endurance model; leash tug-of-war; Verlet leash visual.
- Shiba behaviors: trot, pull ahead, sniff, plant, pull back, lured, each with
  a tell.
- Verbs: walk, lane change, tug/brace, call/praise, treat (lure, reward or
  snack).
- Placeholder rigs with springs; HUD; debug overlay with time controls.

## M1 — Find the fun (core feel prototype)

Goal: a 3-minute graybox walk that playtesters want to replay.

- Live tuning panel (sliders bound to `TUNING`, saved to localStorage).
- Utility AI with drives and perception; AI debugger in the overlay.
- First stimuli: cat (chase) ✅, dog (greet or snub) ✅, rain (take cover, umbrella sharing, puddles) ✅, shop pop-ins ✅, scent spots ✅.
- Flop behavior ✅; a recover phase ✅; holding firm against a chase ✅ (stand still; the Tug button is gone).
- Swipe up to go in (lanes were dropped) ✅; buffered input ✅; haptics ✅.
- Input recorder and replay; golden replay tests.
- **Gate:** 5 playtesters, observed sessions. Do players _read_ the tells and
  choose waiting or calling over dragging?

## M2 — Characters

- Formal rig system (bones, clips, procedural layers) — see TECH.md.
- Owner: walk, stand, lean/brace, tug, give treat, call, exhausted, plus
  idle fidgets.
- Shiba: trot, pull, sniff, plant, flop, turn, chase, shake-off, scream,
  happy wiggle.
- Facial expressions (eyes, brows, mouth) and ear and tail language.
- **Gate:** with the HUD hidden, people can still tell what she's about to do.

## M3 — Vertical slice (shippable quality, one day)

- Home → post office → café → home, with fully art-dressed street kits.
- Stop vignettes for the post office and café.
- Rain with lighting, puddles and a wet-ground reflection; morning time of
  day.
- Audio: music layers, foley, the shiba vocal set, ambience. First pass ✅
  (all synthesized; see GDD §13). Next: layered music that reacts to chases.
- Final HUD/UI pass; title screen; day summary; font licensing (e.g. an
  OFL-licensed rounded typeface).
- Post-processing: color grade, bloom, paper grain.
- Playwright smoke test and a performance pass on a mid-range phone.

## M4 — Systems breadth

Town map and route choice, event director, pet shop economy, park, bond
progression and command unlocks, the save system, a simulated-walk tuning
harness.

**Choices that matter** (agreed plan): 1. either/or moments: the glove and the unpaid
shopping ✅; next a lost puppy, the last treat. 2. Endings that show what you chose ✅. 3. A street that remembers ✅.

## M5 — Content

More streets and locations (vet, bakery, station, shrine), NPC dog roster,
wind/night (snowy days ✅), cosmetics, photo mode (the album is built).

## M6 — Ship

Accessibility options complete, localization, PWA plus Tauri/Capacitor
builds, analytics, store assets.
