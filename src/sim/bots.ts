import { Rng } from '@/core/Rng';
import { NO_PAST, type Past } from './past';
import { doorAt, shopAt } from './street';
import { type Duration, TUNING } from './tuning';
import { EMPTY_INPUT, type BehaviorId, type InputFrame } from './types';
import { WalkSim } from './WalkSim';

/**
 * Stand-ins for people playing, to measure how hard a walk is (`pnpm balance`). None of them
 * cheats: they see what's on the screen, take a moment to react, and dawdle a bit.
 */
export interface Player {
  /** How long before they do something about what they see (s). */
  react: readonly [number, number];
  /** How often they see that a shop they're passing has something they want. */
  spots: number;
  /** How often they let her have something she loves; and wait out (or treat) a strike. */
  joys: number;
  patient: number;
  /** A treat when she digs in, or won't go in; a stroke when she's earned it. */
  treats: number;
  pets: number;
  /** A scream when there's a cat ahead. */
  screams: number;
  /** How often they stop for a person, a dog or a friend; and for something found or asked. */
  hellos: number;
  deeds: number;
  /** Standing about looking at things: this often a minute, for this long (s). */
  dawdles: number;
}

export const PLAYERS = {
  /** What a walk is tuned for: about half of these get home in time. */
  typical: {
    ...{
      react: [0.7, 1.7],
      spots: 0.9,
      joys: 0.4,
      patient: 0.85,
      treats: 0.6,
      pets: 0.5,
      screams: 0.35,
    },
    ...{ hellos: 0.3, deeds: 0.5, dawdles: 0.5 },
  },
  careful: {
    ...{ react: [0.4, 0.9], spots: 1, joys: 0.35, patient: 1, treats: 1, pets: 1, screams: 0.8 },
    ...{ hellos: 0.35, deeds: 0.6, dawdles: 0.1 },
  },
  /** Walks on whatever she does. */
  ignores: {
    ...{ react: [0.7, 1.7], spots: 0.9, joys: 0, patient: 0, treats: 0, pets: 0, screams: 0 },
    ...{ hellos: 0, deeds: 0, dawdles: 0.5 },
  },
  /** Says yes to everybody and everything. */
  sociable: {
    ...{
      react: [0.7, 1.7],
      spots: 0.9,
      joys: 1,
      patient: 0.85,
      treats: 0.6,
      pets: 0.5,
      screams: 0,
    },
    ...{ hellos: 1, deeds: 1, dawdles: 0.5 },
  },
} as const satisfies Record<string, Player>;

const JOYS: ReadonlySet<BehaviorId> = new Set<BehaviorId>([
  ...(['sniff', 'scent', 'greet', 'zoomies', 'snowDive', 'paw', 'shopPull'] as const),
]);
const HELLOS: ReadonlySet<string> = new Set(['person', 'dog', 'friend', 'cat']);

export interface Walked {
  sim: WalkSim;
  won: boolean;
  /** How often each thing was done or happened (by event). */
  counts: Record<string, number>;
}

/** One walk, start to finish. */
export function walkWith(
  p: Player,
  seed: number,
  duration: Duration = 'normal',
  past: Past = NO_PAST,
): Walked {
  const sim = new WalkSim({ seed, duration, past });
  const rng = new Rng(seed ^ 0xb07);
  const counts: Record<string, number> = {};
  const DT = 1 / 60;
  /** What they've seen, since when, and what they've made up their mind to do about it. */
  let about = '';
  let since = 0;
  let after = 0;
  let mind = 0;
  let idle = 0;
  let strokedAt = -Infinity;
  let move: InputFrame['move'] = 1;
  /** Shops they've been in; and which way they're going (back, once they've run out of shops). */
  const been = new Set<number>();
  /** …and the ones they've seen coming, or missed. */
  const seen = new Map<number, boolean>();
  let way: 1 | -1 = 1;
  let back: number | null = null;
  const tries = new Map<number, number>();
  while (!sim.won && !sim.timeUp && sim.time < 1500) {
    // (They look up ten times a second; in between, they carry on with what they're doing.)
    if (sim.tick % LOOK !== 0) {
      sim.step(DT, { ...EMPTY_INPUT, move });
      continue;
    }
    const { shiba, visit } = sim;
    const door = sim.doorNearby;
    if (door && !seen.has(door.chunk)) seen.set(door.chunk, rng.chance(p.spots));
    const wanted =
      door &&
      seen.get(door.chunk) &&
      sim.needs(door.kind) &&
      !sim.barred.has(door.chunk) &&
      !been.has(door.chunk)
        ? door
        : null;
    if (sim.owner.x > TUNING.errands.within + 25) way = -1;
    else if (sim.owner.x < 2) way = 1;
    if (sim.owner.x < 2 || way < 0) for (const [c, saw] of seen) if (!saw) seen.delete(c); // (another look)
    // Got past one they meant to go in at (she was busy, or had to be talked round)? A few steps back.
    for (const [c, saw] of seen) {
      const off = (doorAt(seed, c).x - sim.owner.x) * way;
      const open = saw && !been.has(c) && !sim.barred.has(c) && c !== sim.refusedDoorChunk;
      if (off < -0.4 && off > -STEP_BACK && open && sim.needs(shopAt(seed, c).kind)) back = c;
    }
    if (back !== null) {
      const off = doorAt(seed, back).x - sim.owner.x;
      if (
        Math.abs(off) < 0.4 ||
        Math.abs(off) > STEP_BACK ||
        !sim.needs(shopAt(seed, back).kind) ||
        (tries.get(back) ?? 0) > 60 * 12
      )
        back = null;
      else tries.set(back, (tries.get(back) ?? 0) + LOOK);
    }
    const go = back === null ? way : doorAt(seed, back).x < sim.owner.x ? -1 : 1;
    const refused = wanted !== null && wanted.chunk === sim.refusedDoorChunk;
    const thing = sim.special;
    const cat = sim.cats.some(
      (c) =>
        c.state === 'sitting' &&
        !c.noticed &&
        !c.kittens &&
        !c.traits.friendly &&
        c.x > shiba.x &&
        c.x < shiba.x + 5,
    );
    const what = visit
      ? visit.phase
      : sim.halted
        ? 'police'
        : sim.asking
          ? `asking${sim.asking.heardAt === null}`
          : shiba.misbehaving && shiba.phase === 'active'
            ? shiba.behavior
            : refused
              ? `refused${wanted.chunk}`
              : wanted
                ? `door${wanted.chunk}`
                : thing
                  ? `${thing.kind}${thing.passer !== undefined ? -1 - thing.passer : thing.x.toFixed(1)}`
                  : cat
                    ? 'cat'
                    : 'walk';
    if (what !== about) {
      about = what;
      since = sim.time;
      // (They saw the shop coming: at its door, they've made up their mind already.)
      after = what.startsWith('door') ? rng.range(0.1, 0.5) : rng.range(...p.react);
      mind = rng.next();
    }
    const doing = `t:${sim.pet ? 'pet' : sim.seeing ? 'seeing' : idle > 0 ? 'idle' : what.replace(/[-\d.]+$/, '')}`;
    counts[doing] = (counts[doing] ?? 0) + LOOK * DT;
    const ready = sim.time - since >= after;
    const now = sim.time - since < after + LOOK * DT; // (just made up their mind)
    if (idle <= 0 && rng.chance((p.dawdles / 60) * LOOK * DT)) idle = rng.range(2, 5);
    idle -= LOOK * DT;
    let input: InputFrame = { ...EMPTY_INPUT, move: idle > 0 ? 0 : go };
    if (visit) {
      if (visit.phase === 'balk' && ready)
        input = { ...input, move: 0, treatPressed: now && mind < p.treats && sim.treats > 0 };
      if (visit.phase === 'balk' && ready && !(mind < p.treats && sim.treats > 0))
        input = { ...input, move: way };
    } else if (sim.halted) input = { ...input, move: 0 };
    else if (sim.asking) input = { ...input, move: 0, ...act(ready && now) };
    else if (sim.seeing || sim.pet) input = { ...input, move: 0 };
    else if (shiba.misbehaving && shiba.phase === 'active') {
      const { behavior } = shiba;
      const joy = JOYS.has(behavior);
      const lets = mind < (joy ? p.joys : p.patient);
      const treat = !joy && mind < p.treats && ready && sim.treats > 0 && sim.allows('treat');
      if (ready && treat && behavior !== 'takeCover') input = { ...input, treatPressed: true };
      if (behavior === 'shopPull' && ready && lets)
        input = { ...input, move: 0, enterPressed: now };
      else if (ready && lets)
        input = { ...input, move: behavior === 'takeCover' ? (shiba.x > sim.owner.x ? 1 : -1) : 0 };
    } else if (refused) {
      if (ready && now && mind < p.treats && sim.treats > 0)
        input = { ...input, move: 0, treatPressed: true };
    } else if (wanted && ready)
      input = { ...input, move: 0, enterPressed: sim.tick % (LOOK * 3) === 0 };
    else if (thing && ready && mind < (HELLOS.has(thing.kind) ? p.hellos : p.deeds) && now)
      input = { ...input, ...act(true) };
    else if (cat && ready && now && mind < p.screams && sim.allows('scream'))
      input = { ...input, screamPressed: true };
    if (
      shiba.praiseDue &&
      sim.canPet &&
      !wanted &&
      !thing &&
      !shiba.praisedOut &&
      mind < p.pets &&
      sim.time - strokedAt > STROKE_EVERY
    ) {
      strokedAt = sim.time;
      input = { ...input, petPressed: true, move: 0 };
    }
    move = input.move;
    sim.step(DT, input);
    for (const e of sim.drainEvents()) {
      if (e.type === 'shopExit') been.add(e.chunk);
      const key = 'how' in e ? `${e.type}:${e.how}` : e.type;
      counts[key] = (counts[key] ?? 0) + 1;
    }
  }
  return { sim, won: sim.won, counts };
}

/** They'll go back this far for a shop (m), and only try for so long. */
const STEP_BACK = 9;
/** They're not stroking her all day (s). */
const STROKE_EVERY = 45;
/** Ticks between looks. */
const LOOK = 6;
const act = (on: boolean): Partial<InputFrame> => ({ actPressed: on });
