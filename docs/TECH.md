# Miwa Walk — Technical Design

## Stack

TypeScript (strict) · PixiJS v8 (WebGL, WebGPU later) · Vite · Vitest · ESLint

- Prettier · pnpm. TypeScript is pinned to 6.0.x until typescript-eslint
  supports 7.

## Architecture at a glance

```
src/
  app/      composition root: Pixi app, fixed-step loop, layout, debug keys
  core/     engine-agnostic utilities: FixedStepLoop, Rng, Spring, EventBus, math
  input/    action layer: keyboard / pointer / (gamepad) -> InputFrame
  sim/      deterministic gameplay: WalkSim, Owner, Shiba, behaviors, tuning
  scenes/   Scene interface, SceneManager, WalkScene (sim + presentation glue)
  view/     presentation: parallax, street kits, character rigs, leash, HUD
  debug/    overlay and tools
```

### Rule 1: the simulation is deterministic and has no renderer dependencies

`sim/` and `core/` never import PixiJS, the DOM, `Math.random` or the wall
clock; ESLint enforces this. The sim advances in fixed 60 Hz ticks driven by
`InputFrame`s, and any randomness comes from a seeded `Rng`. That gives us:

- **Unit-testable gameplay**: `WalkSim.test.ts` checks the leash limit, drain,
  regen, lures and determinism.
- **Replays**: record `(seed, InputFrame[])` to reproduce any bug exactly
  _(M1: recorder and replay viewer)_.
- **Automated tuning**: run thousands of simulated walks with scripted
  players and compare harmony, time and strength curves across tuning changes
  _(M4)_.

### Rule 2: presentation reads the sim and never writes to it

Each frame, `WalkScene.render` interpolates between the last two sim
snapshots (`alpha` from the accumulator) and drains **sim events**
(`behaviorTell`, `heldFirm`, `treat`, `ownerExhausted`, …). Views, the HUD and
(later) audio, VFX, haptics and analytics react to those events. The sim knows
nothing about them.

### Game loop

`FixedStepLoop` uses an accumulator with a cap on steps per frame, so the game
can't fall into a "spiral of death" on slow devices. Pixi's ticker drives
frames. Debug time scale, pause and single-step all happen at this level, so
the sim is unaware of them.

## Who's on the street

- People walking by are in the sim (`sim/Passer.ts`), with who gives way at a door (`sim/giveWay.ts`) and how long going in and out takes
  (`sim/doorBeats.ts`): saying hi to them changes the walk. What they look like is the view's (`people/StreetPeople.ts`).
- Marks (▲ over a door, the action button's key) never cover a speech bubble: `view/clearance.ts` lifts them over whatever's being said.

## The street model

- 1D street coordinate `x` in meters. The owner and Miwa share one walking
  line (no lane changes); depth lanes remain in the projection for props and
  passers-by.
- Projection (`view/projection.ts`): 200 px/m, a lane maps to a screen y
  position and a slight scale. People use `personScale` instead, true perspective from the
  owner's eye level, so somebody further back never looks taller than they are.
- The camera follows the owner (anchor at 36% of screen width), with damped
  look-ahead toward the shiba.
- **Parallax layers** are infinite strips of chunks. Each chunk is generated
  from `hash(seed, chunkIndex)`, so walking backward rebuilds exactly the same
  street. Graybox builders live in `view/streetGraybox.ts`.
- **Choices:** `view/choices.ts` (pure: sim in, options with their gain and cost out) and `ChoiceStrip`, placed by the HUD where toasts
  go. A new behaviour needs its line there; a new thing to stop for goes in `WalkSim.specials` and `SPECIALS` there.
  `view/reading.ts` keeps messages up long enough to read (`Notes`), and holds them while cards are up (`Hud.crowded`).
  Every box and its print come from `view/messageBox.ts`, all at `Hud.boxTop` and `Hud.boxScale`. On the street there are only arrows (`finds/Marker`, `DoorView.prompt`).
- **Her secret wish:** `sim/Wish.ts` (what, and where the sticks lie) and `WalkSim.stepWish` (showing it, wrong guesses,
  granting it; events `wishHint`, `wishNo`, `wishGranted`; numbers in `TUNING.wish`). The poses are `WalkScene.wishScript`,
  the thought bubbles `ShibaView`. `WalkSimOptions.wish` picks one, or none (`null`).
- **Stroking her:** the Pet button, or a press on her (`Hud.hitMiwa`), is the `pet` action; the "good girl" is `Shiba.praise`, said as your hand lands, and she's at heel from when you're done (`fussedOver`); `WalkSim.askToPet` / `stepPet` run it
  (events `petStart`, `petGiven`, `petted`, `petEnd`, `petNo`; numbers in `TUNING.pet`). The hand follows
  `ShibaView.strokePoint` every frame, so it stays on her head as it moves; `OwnerView` stoops and reaches by IK.
- **People** (`view/people`) are presentation only, except where they stand: that's
  `sim/people.ts` (from the seed), because Miwa gives them her paw (`WalkSim.perceivePeople`, `stepPaw`, event
  `pawGiven`, numbers in `TUNING.paw`). `StandingView.takePaw` gets a hand under it: `reachPaw` works out how far they
  have to crouch for the arm to reach. `cast.ts` decides who they are, `StreetPeople` places them and has them react to
  snapshots and sim events. Standing figures extend `OwnerFacing`; passers-by
  use the owner's measured gait (`view/rig`), and `giveWay.ts` (pure, from the door's
  beats) paces them so they never cross anybody at a shop door. A character is a `Look` (data) in
  `cast.ts`. Whatever they hold has an arm shape (elbow, wrist, hand angle) in `wares.ts`;
  arms move between shapes by turning at the joints, and the holding arm is painted
  again over the thing, in the same place, so a hand is never loose or doubled. All
  hands, the owners' too, come from `rig/hands.ts`.
- _(M3)_ Authored **street segments**: data listing length, building kit,
  props, scent spots, cover spots (awnings, trees) and event slots. The chunk
  builders then read segment data instead of pure randomness.

Surprises: `sim/Finds.ts` hides them (own random stream, so nothing else on the street
moves), `WalkSim.stepFinds` runs them, and `sim/Friend.ts` drives her shiba friends (who they are: `TUNING.finds.friends`), and `sim/Play.ts` two of them having a game (`WalkSim.stepFriends` starts it; `Friend.move` tells the view what they're doing). `view/finds/FindsView`
draws what lies at the posts, what's in her mouth, the butterfly and the pigeon, and
`FriendView` each friend (another `ShibaView` in its own coat, `FRIEND_LOOKS`; markings and fur are in `shibaCoats.ts`); the kittens' box belongs to their cat's view, and
whoever lost the glove stands with the street people. What anybody says goes through
`view/LineMemory`, which remembers lines from walk to walk.

The Shiba police: `sim/Police.ts` (the officer), `WalkSim.stepPolice` / `stopped` (what the buttons do meanwhile), `view/PoliceView.ts`; event `police`.
What the two buttons do: `WalkSim.doorDeed` (▲: doors) and `WalkSim.deed` (blue: everything else), one thing each, or null; words in `choices.ts` `DOOR_WORDS` / `DEED_WORDS`; the arrows are `view/ArrowPad` (where a press lands: `padKeys.ts`); the mark (`markFor` for things and people, `DoorView.prompt` for doors), sentences and taps all follow it, and nothing else may
draw one (`Marker.test.ts` checks every tick). `WalkSim.noGo` is the door with the no-go sign.
Pressing it for something on the pavement is a commitment (`WalkSim.sayYes` / `seeTo`, read as `seeing`): it steers the owner's `move` until it's done or you walk off.
People with something for you: `sim/asks.ts` (who, where), `WalkSim.stepAsks` / `swap` / `swapping` / `owed` / `tip`, `StreetPeople.attend`, `WalkScene.askEvent`; event `ask`; `spawnAsk` forces one.
Strange sightings: `view/sightings/plan.ts` (which, where: seeded), `Sightings.ts` (when they start and how they move), `sightingArt.ts`. Presentation only; the sim doesn't know.
What comes of a visit: `WalkSim.rollTurn` / `takeTurn` (types `ShopTurn`, numbers `TUNING.shops.turns`, words `view/shopNews.ts`; `nextTurn` forces one).
Shop moments: `sim/gags.ts` lists them and `WalkSim.rollGag` picks (own random stream);
`ShopVisit.pace` says how long they're inside (`TUNING.shops.insideTime`), and
`doorChoreo.insideClock` plays the same beats at that pace. `view/gags/gagActs` is Miwa's
part (pure functions of time), `view/gags/GagView` puts things on her (`ShibaView.carry`,
`wear`, `stickOnSide`) and ends them on the street. Anything handed over lands in the
basket (`OwnerView.dropInBasket`).

Either/or moments: `Finds.dropGlove` puts the glove and its owner down, and `stepFinds`
settles it by where Miwa's got to with it (`findEnd`: `returned` or `kept`). A theft is a gag
in `gags.STOLEN`: `WalkSim.theft` is set as they come out, and it ends (`theftEnd`) with a
paying visit or by getting away, which bars the door (`barred`) and makes every shop wary.
`view/people/DoorKeeper` is the shopkeeper in the doorway, with a `DoorView` of its own; a
keeper who's already standing outside does the shouting instead. The shout goes first, right over
their head (clear of the cards and messages); what the owner has to say about it waits (`SHOUT_S`). Numbers: `TUNING.theft`, `TUNING.finds`.
The lost puppy is a `Friend` whose dog is `lost`: `WalkSim.seeToPuppy` takes her home (`pupOwner`) or, past `keepAfter`,
makes her the `tagalong`, who follows `heel` (behind the owner, or beside a shop door) and starts
the zoomies. The shy dog is an `NpcDog` with `shy` set: Miwa's greeting stops short
and waits (`shyWaiting`), and a treat pressed while `shyOne` goes to it (`treatShared`, then `shyOut`);
`NpcDogView` hides it behind a `Planter` and hops it out. Numbers: `TUNING.puppy`, `TUNING.shy`; tests: `needy.test.ts`.

The missing kitten: `sim/Kitten.ts` says what there is of it today (`huntOn`: seeded, placed after everybody else so nobody moves), from `Past.kitten`;
`WalkSim.traces` / `stepHunt` / `tempt` / `handingOver` run it (event `kitten`; numbers `TUNING.kitten`), and the `knows` option says whom Miwa's met (the friends book). `view/finds/KittenView`
draws the posters, the prints and who's behind the planter (`kittenDares`), `OwnerView.setRider` the passenger in the basket, and `CatView` Mame herself (`Cat.grown`).
`VITE_KITTEN=hiding pnpm balance typical` measures walks at that point of the story.

A wallet (`dropWallet`, `WalkSim.wallet`) belongs to one of the people already standing further on: the sim knows which building, and the view
(`cast.walletOwnerAt`) who that is, the same in the photo, on the street and on the next walk; nobody else outside looks like them (`StreetPeople.whoAt`).

Between walks: `sim/past.ts` is what the street remembers (`Past`) and how each event changes it
(`learn`, pure). `app/StreetMemory` keeps it in localStorage and hands it to the next `WalkSim`,
which works out who knows them (`regulars`, `fan`, `gloveWho`). `meetAgain` picks a street with
those shops close by. A walk pinned with `?seed=` neither reads nor writes it; K stages one.

## The leash and tug-of-war physics

Gameplay leash (`WalkSim.solveLeash`): an inextensible rope of length L
between the owner and the collar, measured along x. When it's
over-extended, the excess is split by **anchor weights**:

- Owner anchor = walking or standing base × (0.35 + 0.65 × strength ratio),
  × exhaustion penalty.
- Shiba anchor = per behavior (trot 0.35 … plant 3.2).
- **Strain** = excess this tick / (dt × reference speed), roughly the relative
  speed the rope had to cancel. It drives strength drain. Smoothed **tension**
  drives visuals and audio.

Visual leash (`view/LeashView.ts`): an 18-point Verlet rope pinned to the hand
and collar, with constraints that only resist stretching. It sags, swings and
straightens on its own. A small tremble on top shows high tension.

## Snow

`WalkSim.snowy` is decided once per walk, from its own random stream (the app passes the
odds: likelier in winter, but the same all year for a pinned `?seed=`). The sim adds two
behaviors and a clock for them (`perceiveSnow`); it moves nothing else on the street.
The view draws snow into the same street chunks (`snowArt.ts`), and `SnowView` has the
flakes, powder and tracks. Tracks come from the rigs: `ShibaView.onPawDown`, and `onStep`
on the owner and passers-by (`StepWatch` finds the frame a sole comes down flat).

## Shiba AI

M0 picks the next behavior with a weighted random draw over hand-written
utilities. The target design for **M1**:

1. **Perception**: stimuli (cat, dog, scent, food, rain, noise), each with a
   type, position, intensity and decay, inside a view cone and radius.
2. **Drives**: sniff, social, prey, fear, comfort, energy and mood, each a 0–1
   value that rises and falls over time.
3. **Utility selection**: each behavior scores itself from response curves
   (drives × stimuli × bond), with hysteresis and cooldowns so she doesn't
   twitch between choices. The top score wins, with a weighted random pick
   among near ties to keep her characterful.
4. **Execution**: each behavior is a small state machine, tell → active →
   recover, with data-driven timings (tell length scales with difficulty
   settings).
5. **Debugger**: a live utility-score table, perception gizmos and a behavior
   timeline in the overlay. AI that designers can't see into can't be tuned.

## Event director (M4)

Keeps a running _intensity_ estimate (strain, low strength, recent events)
and an event budget per street, and fills authored event slots in a pattern of
build-up, peak and relief. It never stacks two big distractions unless the
difficulty setting allows it.

## Rig system (M2)

The current characters are Container hierarchies whose pivots already sit
where the bones will go. M2 formalizes this:

- `RigDef`: a bone tree, with vector parts attached to bones (path data plus
  fills, so parts can be swapped for artist-made SVG).
- `Clip`: keyframed channels (rotation, position, scale, part swaps) with
  blending and additive layers.
- Procedural modifiers on top of clips: springs (ears, tail, hair, leash
  hand), look-at, two-bone reach (the arm holding the leash), breathing, gait
  phase driven by distance walked (so feet don't slide).
- If painted art ever arrives, there's an import path to the Spine runtime
  (`@esotericsoftware/spine-pixi-v8`). Same bone names, same procedural
  layers.

## Rendering and post-processing

**Light** (`view/light.ts`): day or evening comes from the seed, and how far the sun's
gone from the walk's clock. It's layer tints, sky sprites and a few additive glows, not a
full-screen filter. The storefront's glass, reflections and lights are layers of their
own (`view/shopWindows.ts`). Each shop's room is baked into a texture as its building
scrolls in (about 3 ms) and freed when it leaves. `DoorView` draws the same room live
during a visit, so its tint and glass must match the street's (`setLight`).

Layer stack: sky → clouds → far → mid → facades → ground → actors (sorted by
lane) → weather → post-processing → HUD.

Planned post-processing: color grading per time of day (LUT), vignette (M0
uses a texture), bloom on lights, rain on the lens, paper grain, a wet-ground
reflection (mirrored render texture) during rain.

## Input

`InputManager` maps physical key codes and pointer sources to actions,
**latches edges until the next sim tick** (so taps are never lost at 144 Hz),
tracks which sources hold each action (so two devices never fight), and
releases everything when the window loses focus. HUD buttons and the
hold-to-walk area are just more sources. Where the touch controls go is a pure function of
the screen (`view/touchLayout.ts`, tested on a range of phones), in real pixels, inside the
device's safe area (`view/safeArea.ts`).

## Photos

`view/photos/moments.ts` decides when (`PhotoSpotter`: sim events in, a photo kind
out; no Pixi, so it's tested on simulated walks). `WalkScene.takePhoto` renders the
scene once into an 800×600 texture; it's only read back and encoded when the walk
ends or the page is hidden. `app/album.ts` keeps one JPEG per kind in `localStorage`
(about 60 KB each) and falls back to memory when storage is full or blocked. Bubbles
carry the `BUBBLE` label so photos can hide them.

Endings (`view/endings/`): `endings.ts` says which ones a walk has earned (from the
`WalkDiary`, no Pixi, tested), `endingScenes.ts` stages them with the same rigs and props as
the other pictures at home (`homeStage.ts`). The end card's picture is baked once into the
album under the ending's id; `photos/pages.ts` lists what's on each page of the album.

## Saves (M4)

Versioned JSON in `localStorage` (IndexedDB if it grows), with a migration
chain. Contents: bond, unlocks, inventory, settings.

## Performance budgets

- 60 fps on a mid-range 2022 phone. Sim under 1 ms per tick; under 150 draw
  calls.
- No allocations in hot paths (pooled chunks and particles, typed arrays for
  the rope).
- The art pass moves chunk content from runtime-built Graphics to baked
  textures and atlases (Graphics → `RenderTexture` at load time).

## Debug tools (in M0)

`?debug` shows the overlay (it's always available in dev, via the `key);`?seed=N`replays a walk's randomness. Keys:`[`/`]`time scale,`\` pause,
`.` step one tick, `1`–`4` force a behavior, `0` trot. The dev build exposes
`window.game`.

## Testing and CI

- Vitest for core, input and sim (`pnpm test`).
- _(M1)_ Golden replay tests: recorded input → expected end state.
- _(M3)_ Playwright smoke test: boot, walk 10 s, no console errors,
  screenshot diff.
- `pnpm check` = typecheck + lint + test. GitHub Actions once the project
  has a remote.
