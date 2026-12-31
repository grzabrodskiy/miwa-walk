import { WALKER_ROLES } from '@/sim/people';
import { describe, expect, it } from 'vitest';
import { doorAt, DOOR_W, GROUND_CHUNK_M, SHOP_KINDS, streetProp } from '@/sim/street';
import { WalkSim } from '@/sim/WalkSim';
import { heightOf, type Look, OWNER_HEIGHT, STANDING_ROLES, standingAt, walkerAt } from './cast';
import { laneY, personScale } from '../projection';
import { linesFor, type PeopleMoment } from './lines';

const SEEDS = Array.from({ length: 40 }, (_, i) => i + 1);

describe('the people on the street', () => {
  it('stand clear of every door, post, cat and tied-up dog', () => {
    let n = 0;
    for (const seed of SEEDS) {
      const sim = new WalkSim({ seed });
      const animals = [...sim.cats, ...sim.dogs].map((a) => a.x);
      for (let i = -2; i < 25; i++) {
        const p = standingAt(seed, i, animals);
        if (!p) continue;
        n++;
        for (const j of [i - 1, i, i + 1]) {
          const d = doorAt(seed, j).x0;
          expect(p.x < d - 0.5 || p.x > d + DOOR_W + 0.5).toBe(true);
        }
        for (const x of animals) expect(Math.abs(x - p.x)).toBeGreaterThan(1.2);
        const g = Math.floor(p.x / GROUND_CHUNK_M);
        for (const k of [g - 1, g, g + 1]) {
          const prop = streetProp(seed, k);
          if (prop) expect(Math.abs(prop.x - p.x)).toBeGreaterThan(0.5);
        }
      }
    }
    // A few on each walk: company, not a crowd (one every 15 to 40 m).
    const perBuilding = n / (SEEDS.length * 24);
    expect(perBuilding).toBeGreaterThan(0.15);
    expect(perBuilding).toBeLessThan(0.5);
  });

  it('are the same people every time you walk that street', () => {
    for (let i = 1; i < 20; i++) expect(standingAt(5, i)).toEqual(standingAt(5, i));
    expect(walkerAt(5, 2)).toEqual(walkerAt(5, 2));
    expect(walkerAt(5, 2).role).not.toBe(walkerAt(5, 3).role);
  });

  it('are shorter than the owners, on average, and the women a little shorter than the men', () => {
    const men = 'busker dandy sumo office student courier agent bakery cafe garden greengrocer';
    const women = 'photographer kimono shopper cellist hakama patisserie flowers bento stationery';
    const heights = new Map<string, number>();
    for (const seed of SEEDS)
      for (let i = 0; i < 25; i++) {
        const p = standingAt(seed, i);
        if (p) heights.set(p.role === 'keeper' ? p.kind : p.role, heightOf(p.look));
        const w = walkerAt(seed, i);
        heights.set(w.role, heightOf(w.look));
      }
    const average = (who: string) => {
      const all = who.split(' ').map((k) => heights.get(k)!);
      return all.reduce((a, b) => a + b, 0) / all.length;
    };
    const man = average(`${men} ramen books records cheese gelato pet`);
    const woman = average(women);
    expect(man).toBeLessThan(OWNER_HEIGHT * 0.97);
    expect(woman).toBeLessThan(man * 0.98);
    expect(woman).toBeGreaterThan(man * 0.9);
    // On screen too: further back, but nobody's head is far above the owner's.
    const top = (h: number, lane: number) => laneY(lane) - h * personScale(lane);
    for (const lane of [0.12, 0.5]) {
      expect(top(man, lane)).toBeGreaterThan(top(OWNER_HEIGHT, 1) + 8);
      for (const h of heights.values())
        expect(top(h, lane)).toBeGreaterThan(top(OWNER_HEIGHT, 1) - 14);
    }
  });

  it('never wear red or orange: that is for the owner and Miwa', () => {
    const warm = (c: number) => {
      const [r, g, b] = [(c >> 16) & 255, (c >> 8) & 255, c & 255];
      return r - Math.max(g, b) > 45 && r > 110;
    };
    const clothes = (l: Look) =>
      [
        l.top,
        l.over?.color,
        l.over?.trim,
        l.neckColor,
        l.patternColor,
        l.shoe,
        l.hair,
        l.hatColor,
        l.tuckedColor,
        l.headphones,
        l.backpack,
        l.umbrella,
      ].filter((c) => c !== undefined);
    for (const seed of SEEDS) {
      for (let i = 1; i < 20; i++)
        for (const c of clothes(standingAt(seed, i)?.look ?? walkerAt(seed, i).look))
          expect(warm(c), c.toString(16)).toBe(false);
    }
  });

  it('always have something short to say', () => {
    const moments: PeopleMoment[] = [
      'hello',
      'happy',
      'grumpy',
      'scream',
      'flop',
      'held',
      'rain',
      'snow',
      'lost',
      'thanks',
      'hero',
      'stolen',
      'away',
      'paid',
      'thief',
      'again',
      'lostAgain',
      'owed',
      'fond',
      'settled',
      'lostPup',
      'pupHome',
      'escort',
      'pair',
      'kind',
      'paw',
      'photoAsk',
      'photoDone',
      'swapAsk',
      'swapAgreed',
      'swapped',
      'chat',
      'chatDone',
      'shooed',
      'askLeft',
    ];
    for (const m of moments)
      for (const role of [...STANDING_ROLES, ...WALKER_ROLES])
        for (const kind of SHOP_KINDS) {
          const { own, others } = linesFor(m, role, kind);
          expect(own.length).toBeGreaterThan(0);
          const lines = [...own, ...others];
          expect(lines.length).toBeGreaterThan(0);
          for (const l of lines) expect(l.length, l).toBeLessThanOrEqual(31);
        }
  });

  it('have plenty to say, and nobody says the same thing twice', () => {
    for (const role of [...STANDING_ROLES, ...WALKER_ROLES])
      expect(new Set(linesFor('hello', role).own).size, role).toBeGreaterThanOrEqual(12);
    for (const kind of SHOP_KINDS) {
      const { own, others } = linesFor('hello', 'keeper', kind);
      const all = [...own, ...others];
      expect(new Set(all).size, kind).toBe(all.length);
      expect(own.length, kind).toBeGreaterThanOrEqual(20);
    }
  });

  it('have plenty to say about being given a paw', () => {
    for (const role of STANDING_ROLES) {
      const { own, others } = linesFor('paw', role);
      const all = [...own, ...others];
      expect(new Set(all).size, role).toBe(all.length);
      expect(all.length, role).toBeGreaterThanOrEqual(7);
    }
  });

  it('stand where the sim thinks they do (Miwa goes up to them)', () => {
    const sim = new WalkSim({ seed: 42 });
    expect(sim.people.length).toBeGreaterThan(3);
    for (const p of sim.people)
      expect(standingAt(42, p.chunk, sim.busy)).toMatchObject({ x: p.x, side: p.side });
  });

  it('the shopkeeper can’t help admiring the thief', () => {
    expect(linesFor('stolen', 'keeper', 'cheese').own).toContain('This noble wolf took my cheese!');
    expect(linesFor('stolen', 'keeper', 'cafe').own).toContain('Stop that beautiful thief!');
  });
});
