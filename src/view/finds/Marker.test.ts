import { describe, expect, it } from 'vitest';
import { doorAt } from '@/sim/street';
import { TUNING } from '@/sim/tuning';
import { EMPTY_INPUT } from '@/sim/types';
import { WalkSim } from '@/sim/WalkSim';
import { markFor } from './Marker';

const DT = 1 / TUNING.sim.hz;
const at = (sim: WalkSim, x: number) => {
  sim.owner.x = sim.owner.prevX = x;
  sim.shiba.x = sim.shiba.prevX = x + TUNING.shiba.trotOffset;
};
/** The gentleman outside his shop, and nothing else about. */
const gentleman = (shopWhims = false) => {
  const sim = new WalkSim({ seed: 42, shopWhims, finds: false, wish: null, asks: false });
  sim.cats.length = sim.dogs.length = sim.birds.length = sim.scentSpots.length = 0;
  sim.weather.start = Infinity;
  sim.shiba.force('trot', 'active');
  sim.shiba.phaseDuration = 999;
  (sim as unknown as { pawAt: number }).pawAt = Infinity;
  return { sim, ask: sim.spawnAsk('swap')! };
};

describe('the arrow', () => {
  it('is over what the button does, whenever it does anything, and over nothing else', () => {
    const wrong = new Set<string>();
    const seen = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      const sim = new WalkSim({ seed, deadline: 1e6 });
      for (let t = 0; t < 80; t += DT) {
        // (Now and then she says yes to something.)
        const enterPressed = sim.tick % 600 === 0 && sim.deed?.chunk === null;
        sim.step(DT, { ...EMPTY_INPUT, move: 1, enterPressed });
        sim.drainEvents();
        const { deed, seeing, noGo } = sim;
        const mark = markFor(sim);
        const press = mark && !mark.way ? mark : null;
        if (deed) seen.add(deed.id);
        // Over a door, it's the door's own arrow: nothing else may point anywhere.
        if (deed && deed.chunk !== null) {
          if (mark) wrong.add(`${seed}: ${deed.id} at a door, arrow elsewhere`);
          if (deed.chunk !== sim.doorNearby?.chunk) wrong.add(`${seed}: a door you’re not at`);
          if (noGo !== null) wrong.add(`${seed}: in, and no going in`);
        } else if (deed && !deed.off) {
          if (press?.x !== deed.x) wrong.add(`${seed}: ${deed.id}, arrow elsewhere`);
        } else if (press && !seeing) wrong.add(`${seed}: an arrow, and nothing to press`);
        // A door in range with no way in says so.
        const at = sim.doorNearby;
        const free = !sim.asking && !seeing && !sim.halted && !sim.won;
        if (at && free && !deed && noGo !== at.chunk) wrong.add(`${seed}: a door, and no sign`);
      }
    }
    expect([...wrong]).toEqual([]);
    expect(seen.size).toBeGreaterThan(6);
  });

  it('is over the gentleman from as far off as you see it, whatever door you’re at', () => {
    const { sim, ask } = gentleman();
    let doors = 0;
    for (let x = ask.x - 4; x <= ask.x + 4; x += 0.1) {
      at(sim, x);
      expect(sim.deed, x.toFixed(1)).toMatchObject({ id: 'help', x: ask.x, chunk: null });
      expect(markFor(sim)).toMatchObject({ x: ask.x, way: false });
      if (sim.doorNearby) doors++;
    }
    expect(doors).toBeGreaterThan(10);
  });

  it('…and over a lost puppy or the gentleman, however tired you are or whatever Miwa’s up to', () => {
    for (const who of ['gentleman', 'puppy'] as const)
      for (const busy of ['trot', 'plant', 'chase', 'pullAhead', 'scent', 'flop'] as const)
        for (const tired of [false, true]) {
          const { sim, ask } = gentleman();
          let { x } = ask;
          if (who === 'puppy') {
            sim.asks.length = 0;
            expect(sim.spawnFind('puppy')).toBe(true);
            x = sim.dogs.find((d) => d.lost)!.x;
          }
          at(sim, x - 1.5);
          sim.shiba.force(busy, 'active');
          sim.owner.exhausted = tired;
          const what = `${who}, ${busy}${tired ? ', tired' : ''}`;
          expect(sim.deed, what).toMatchObject({ id: 'help', x });
          expect(markFor(sim), what).toMatchObject({ x, way: false });
          expect(sim.allows('enter'), what).toBe(true);
          sim.step(DT, { ...EMPTY_INPUT, enterPressed: true });
          const helped = () => (who === 'puppy' ? sim.company?.kind === 'puppy' : ask.told);
          for (let t = 0; t < 12 && !helped(); t += DT) {
            sim.step(DT, EMPTY_INPUT);
            expect(sim.visit, what).toBeNull();
          }
          expect(helped(), what).toBe(true);
        }
  });

  it('Help is only ever a yes to him: no door opens, however often you press it', () => {
    const { sim, ask } = gentleman();
    const own = doorAt(sim.seed, ask.chunk).x;
    at(sim, own); // (right at his shop's door)
    for (let t = 0; t < 0.6; t += DT) {
      sim.step(DT, { ...EMPTY_INPUT, enterPressed: sim.tick % 6 === 0 });
      expect(sim.visit).toBeNull();
    }
    expect(ask.told).toBe(true);
    expect(sim.deed).toMatchObject({ id: 'buy', chunk: ask.chunk });
    // (Beside him, out of reach of it: which way the door is.)
    at(sim, ask.x + Math.sign(ask.x - own) * 2);
    expect(sim.deed).toBeNull();
    expect(markFor(sim)).toMatchObject({ x: own, way: true });
    // (Left him to it: he'll ask again.)
    at(sim, ask.x + TUNING.asks.swap.leftAt + 1);
    sim.step(DT, EMPTY_INPUT);
    expect(ask.told).toBe(false);
  });

  it('out of his shop with it, the button’s Give, not Enter again, and one press does it', () => {
    for (const whims of [false, true]) {
      const { sim, ask } = gentleman(whims);
      sim.shiba.mood = 0.05; // (she'd balk at most doors)
      at(sim, ask.x);
      const what = sim.spare(ask)!;
      sim.step(DT, { ...EMPTY_INPUT, enterPressed: true });
      expect([ask.told, sim.visit]).toEqual([true, null]);
      at(sim, doorAt(sim.seed, ask.chunk).x);
      for (let t = 0; t < 1; t += DT) sim.step(DT, EMPTY_INPUT);
      expect(sim.deed).toMatchObject({ id: 'buy', chunk: ask.chunk });
      sim.step(DT, { ...EMPTY_INPUT, enterPressed: true });
      expect(sim.visit?.balk).toBe(false);
      for (let t = 0; t < 30 && sim.visit; t += DT) sim.step(DT, EMPTY_INPUT);
      expect(ask.got).toBe(true);
      sim.theft = null;
      sim.shiba.absorbed = false;
      sim.shiba.force('trot', 'active');
      sim.shiba.phaseDuration = 999;
      expect(sim.doorNearby?.chunk).toBe(ask.chunk);
      expect(sim.deed).toMatchObject({ id: 'give', x: ask.x });
      expect(markFor(sim)).toMatchObject({ x: ask.x, way: false });
      sim.step(DT, { ...EMPTY_INPUT, enterPressed: true });
      for (let t = 0; t < 6 && !ask.done; t += DT) sim.step(DT, EMPTY_INPUT);
      expect(ask.done).toBe(true);
      expect(sim.needs(what)).toBe(false);
    }
  });

  it('a door she won’t go in at: a no-go sign, and the reason if you press it', () => {
    const { sim } = gentleman();
    sim.asks.length = 0;
    const { x } = doorAt(sim.seed, 3);
    at(sim, x);
    expect(sim.deed).toMatchObject({ id: 'enter', chunk: 3 });
    expect(sim.noGo).toBeNull();
    sim.shiba.force('plant', 'active');
    expect([sim.deed, sim.noGo]).toEqual([null, 3]);
    sim.step(DT, { ...EMPTY_INPUT, enterPressed: true });
    expect(sim.drainEvents()).toContainEqual({ type: 'enterBlocked', behavior: 'plant' });
    sim.shiba.force('trot', 'active');
    (sim as unknown as { refusedDoor: number }).refusedDoor = 3;
    expect([sim.deed, sim.noGo]).toEqual([null, 3]);
    at(sim, x + 1.9);
    expect(sim.noGo).toBeNull();
  });

  it('has the stop sign up the whole time Miwa’s refusing on the step', () => {
    let refusals = 0;
    for (let seed = 1; seed <= 25; seed++) {
      const sim = new WalkSim({ seed });
      while (sim.time < 90 && !sim.won) {
        const refusing = sim.visit?.phase === 'balk';
        const enterPressed = sim.deed?.id === 'enter' && sim.tick % 60 === 0;
        sim.step(DT, { ...EMPTY_INPUT, move: refusing ? 0 : 1, enterPressed });
        const { visit } = sim;
        if (visit?.phase === 'balk') {
          if (!refusing) refusals++;
          expect(sim.noGo).toBe(visit.chunk);
        } else if (visit) expect(sim.noGo).toBeNull();
      }
    }
    expect(refusals).toBeGreaterThan(5);
  });
});
