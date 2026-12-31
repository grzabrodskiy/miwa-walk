# Miwa Walk — working notes

Quality bar: build every feature the way a polished studio game would. That
means readable tells, juice, and accessibility from the start, and sim, data
and presentation kept separate. Read docs/GDD.md (design), docs/TECH.md
(architecture) and docs/ROADMAP.md (current milestone) before larger changes.

**Top priority: visuals and physics.** Every change must meet docs/QUALITY.md
(no teleports, no foot sliding, the leash behaves like a rope, verified
visually in the browser). Fix flaws there before adding new scope.

## Commands

- `pnpm dev` — dev server on :5173. `?debug` shows the overlay; `?seed=N` makes randomness repeatable, `?nomenu` skips the options screen.
- `pnpm balance` — win rates by kind of player (typical, careful, ignores, sociable), 100 walks each; run it after any tuning. `pnpm balance "typical" "short normal long"`.
- `pnpm check` — typecheck + lint + vitest. Run it before finishing any change.

## Hard rules

- `src/sim` and `src/core` stay deterministic and renderer-free: no pixi.js,
  DOM, Math.random or Date.now (ESLint enforces this). Use `Rng`; time comes
  from the fixed-step `dt`.
- Gameplay numbers go in `src/sim/tuning.ts`, never inline.
- Sim → presentation communication goes only through `SimEvent`s and
  snapshots. Views never mutate the sim (debug hooks excepted).
- Every new shiba behavior needs a tell (pose + glyph), counterplay for the
  player, and a sim test.
- Red is reserved for the owner's hair and the shiba (palette.ts).
- TypeScript is pinned to ~6.0 until typescript-eslint supports TS 7.

## Verifying visuals

Run the dev server and check in the browser at /?debug&seed=42. Debug keys:
1–4 force behaviors (9 the flop), 5 drops a cat ahead, 6/7 tie a friendly/yappy dog ahead, H puts a shy one behind a planter ahead, 8 toggles rain, B restarts the same street with snow or without (`?snow`, `?snow=0`), P sends a passer-by, Z puts the next strange sighting ahead (cycles), V calls the Shiba police, U gives the next person along something for you (photo, swap, gossip: cycles), Y has Miwa give her paw to the next person along, X changes her secret wish and has her show it (cycles), F puts the next surprise ahead (glove, wallet, biscuits, ball, butterfly, kittens, pigeon, a shiba friend: a different one each time round), G picks what Miwa gets up to in the next shop (cycles; any shop), J picks the ending the next end card shows (cycles), K restarts the street as if something had happened last time (ran off with cheese, paid at the bakery, gave the glove or a wallet back, kept it, each chapter of the missing kitten, nothing), N steps through day, golden hour and dusk (`?light=day|evening` picks one), `=` wins the walk and `-` runs out the clock (both show the end card; also buttons in the overlay), `[` `]` time scale, `\` pause, `.` step.

## How we work (local and cloud sessions alike)

- Ship after each task: `pnpm check`, verify visually, commit, push to main and
  watch the Pages deploy finish (pushes to main deploy the live site). In a cloud
  session working on a branch, open a pull request instead: merging it deploys.
- Commit as the GitHub no-reply address, never a personal email:
  `git -c user.email=48392498+grzabrodskiy@users.noreply.github.com commit …`
- Motion or animation bugs: reproduce the exact moment and measure it (rig state
  frame by frame) before changing code. Judge art in motion at game scale, for
  both owners, not stills at hand-picked angles.
- Art fixes: check every body part close up (face, hands, legs, feet, the dogs'
  legs), then show the pictures for review.
- Difficulty: a typical player should win about 50% (set by the user). Short and Long walks
  are the same difficulty, only fewer or more errands. Re-check after tuning.
- The player's verbs (treat, scream, petting, which is praise too, and stopping or walking on) and Miwa's mood must visibly change outcomes.
- **Every choice is consequential and obvious.** Each thing the player can do has a cost or a limit, an effect of its own,
  and a sign on screen of both, so choosing is a real decision. No free, unlimited verb does a scarce one's job.
- **Two buttons for the street, one job each.** ▲ (↑) is shop doors only (`WalkSim.doorDeed`); the blue button (E) is everything else you can do something about
  (`WalkSim.special`, `WalkSim.deed`) and names what it'll do (Say hi, Help, Fetch…). Pet is ▼ (↓). Each has its own mark on the street (gold ▲ over the door, blue tile with what you get over whoever it is), at most one of each, and a mark
  means its button works now, from any side; tapping the thing does the same. A door she won't go in at gets a no-go sign instead. Nothing starts because you stood still. Words are whole plain phrases, never shorthand.
- **Show, don't tell.** No tips that repeat. Only what nobody could guess is explained, once per device, when they look stuck (`view/lessons.ts`); otherwise the helpful button glows. No toast for what the screen already shows. Cards only for real dilemmas.
- **Everybody and every friend matters.** Saying hi always gives something, shown before you stop; each shiba friend has a power of its own while they're along.
- **Friends, Finds and Awards are always in view,** counted under the list from the start, and on the end card with the basket and three paw prints. No limit to any of them.
- **No exact minutes, anywhere.** Time is a bar; a cost is "a little time". Marks never cover a speech bubble.
- **Intuitive first.** Anything special on the street says what it is and what to do about it, the obvious action always works
  (never luck), and text stays up long enough to read.
- **One place for words, one at a time.** Choices, hints and messages all go at the top, same spot, same box, same print (`view/messageBox.ts`), never two
  together. On the street: only the small marks over things.
  Never slow or pause the walk for reading: it looks like a bug.
- Keep the HUD minimal: top left strength and mood, top right time and list, with friends, finds and awards right under it, words between them; nothing else at the top. The owners' lines are upbeat and specific.
