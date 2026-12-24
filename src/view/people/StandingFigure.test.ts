import { Point } from 'pixi.js';
import { describe, expect, it } from 'vitest';
import { STANDING_ROLES, standingAt } from './cast';
import { StandingView } from './StandingView';

/** One of each of the people on the street. */
function everyone() {
  const found = new Map<string, NonNullable<ReturnType<typeof standingAt>>>();
  for (let seed = 1; seed < 40; seed++)
    for (let i = 1; i < 40; i++) {
      const p = standingAt(seed, i);
      if (p) found.set(`${p.role} ${p.role === 'keeper' ? p.kind : ''}`, p);
    }
  return [...found];
}

describe('shaking a paw', () => {
  it('has a hand at the paw, and what they hold (and that arm) moves with them', () => {
    const people = everyone();
    expect(people.length).toBeGreaterThanOrEqual(STANDING_ROLES.length);
    for (const [who, person] of people) {
      const view = new StandingView(person, 1);
      const paw = new Point(person.side * 42, -72);
      const figure = view['figure'].root;
      for (const layer of ['wareBack', 'ware', 'hands'] as const)
        expect(view[layer].parent).toBe(figure);
      for (let t = 0; t < 3; t += 1 / 60) {
        view.takePaw(t > 0.3 && t < 2 ? paw : null);
        view.update(person.side * 0.7, false, 1, 1 / 60);
        if (t > 1.2 && t < 2) {
          const hand = view.handGlobal(new Point());
          expect(Math.hypot(hand.x - paw.x, hand.y - paw.y), who).toBeLessThan(16);
        }
      }
    }
  });
});
