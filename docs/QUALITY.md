# Visual and Physics Quality Bar

**Visuals and physics are the top priority for Shiba Walk.** A feature isn't
done when it works. It's done when it _looks and feels_ right in motion.
Fix flaws in this area before adding new scope.

## Physics rules

1. **Nothing teleports.** Any gameplay force (tug, snap, chase burst) changes
   velocity, and position follows. Check: no actor moves more than
   `maxSpeed × dt × 1.5` in a single tick (covered by a test).
2. **No moonwalking or foot sliding.** The gait phase comes from distance
   travelled, signed by facing direction. Feet slide only when the body is
   meant to skid (a planted shiba being dragged), and a skid always shows
   dust and a braced pose.
   Starting and stopping obey the same rule: a planted foot never moves, so
   she sets off from the gait phase that matches her stance and stops with
   braking and settle steps (one foot at a time).
3. **The leash is a rope.** It sags, swings, piles on the ground and never
   passes through the sidewalk. It goes straight exactly when the gameplay
   leash is taut. A slack-to-taut transition at speed is a **snap**: an event
   with intensity that drives the arm jolt, leash twang, camera shake and
   (later) audio and haptics.
4. **Weight is legible.** Heavier behaviors (plant, flop) visibly resist:
   lean, braced legs, slow displacement. A tug moves a light dog more than a
   planted one.
5. **Same result every run.** Physics lives in the fixed-step sim. Visual-only
   secondary motion (springs, Verlet) may run per frame but stays stable at
   30 to 240 fps.

## Visual rules

1. **Silhouette first.** Every pose must read in pure black: tells, plant,
   pull, sniff.
2. **Anticipation, action, follow-through** on every behavior change. Springs
   on every joint that should overshoot (ears, tail, hair, leash hand).
3. **Contact and grounding.** Contact shadows under every actor and prop;
   characters never float or sink. Props sit on the ground plane.
4. **Depth.** Atmospheric tint on far layers, blurred foreground, lanes
   scaled and sorted by depth.
5. **Color hierarchy.** Red belongs to the heroes; backgrounds are lower
   contrast than actors.
6. **Locomotion from data.** The owner's walk is driven by normative human
   gait kinematics (Perry, _Normal Gait_): measured hip, knee and ankle
   curves, 60/40 stance/swing, heel/ankle/forefoot rockers, ~5 cm pelvis
   travel lowest at heel strike, cadence ~2 steps/s. Tune against the data,
   not by eye alone (`src/view/rig/humanGait.ts`).
7. **Bodies are solid when they turn.** No flat card flips. Parts are placed
   in 3D (along, across, up) and projected through a yaw, so a turning
   character passes through a real front view; round parts keep their width.
8. **Juice with restraint.** Shake and particles scale with intensity, are
   rate-limited, and can be turned off by the reduced-motion setting.

## How to verify a change

- Look at it in the browser (`/?debug&seed=42`), not just in code. Use
  `[` / `]` slow motion and `.` single-step to catch pops and one-frame
  glitches.
- Exercise the extremes: force each behavior (`1`–`4`), tug during plant,
  stop and start suddenly, change lanes while taut.
- Take before/after screenshots for any visual change.
