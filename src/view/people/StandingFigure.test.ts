import { Point } from 'pixi.js';
import { describe, expect, it, vi } from 'vitest';
import { OwnerFacing } from '../OwnerFacing';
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

describe('going down on their haunches', () => {
  it("brings a jacket's shoulders down with the rest of them", () => {
    for (const [who, person] of everyone()) {
      const view = new StandingView(person, 1);
      const figure = view['figure'];
      const yoke = vi.spyOn(figure as unknown as { yoke: (...a: unknown[]) => void }, 'yoke');
      view.takePaw(new Point(person.side * 42, -72));
      for (let t = 0; t < 1.5; t += 1 / 60) view.update(person.side * 0.7, false, 1, 1 / 60);
      for (const [, , , down] of yoke.mock.calls.slice(-2))
        expect(down, who).toBeCloseTo(view['crouch'], 0);
    }
  });
});

describe('something that takes two hands', () => {
  it('goes to one, without a jump, while the other waves or takes a paw', () => {
    const both = everyone().filter(([, p]) => ['teatray', 'crate'].includes(p.look.held ?? ''));
    expect(both.length).toBe(2);
    for (const [who, person] of both)
      for (const busy of ['wave', 'paw']) {
        const view = new StandingView(person, 1);
        const figure = view['figure'];
        const other = -person.side as -1 | 1;
        for (let i = 0; i < 30; i++) view.update(person.side * 0.7, false, 1, 1 / 60);
        if (busy === 'wave') view.wave();
        else view.takePaw(new Point(person.side * 42, -72));
        let last = figure.palm(other);
        for (let i = 0; i < 150; i++) {
          if (busy === 'paw' && i === 90) view.takePaw(null);
          view.update(person.side * 0.7, false, 1, 1 / 60);
          const now = figure.palm(other);
          expect(Math.hypot(now.x - last.x, now.y - last.y), `${who} ${busy}`).toBeLessThan(9);
          last = now;
        }
      }
  });
});

describe('sitting down', () => {
  it('reaches from where the shoulder is, without tipping over', () => {
    const fig = new OwnerFacing();
    fig.draw({
      view: 'front',
      phase: 0,
      walk: 0,
      leashSide: -1,
      blink: false,
      seat: { height: 132 },
      reach: { side: -1, x: 20, y: -160, amount: 1 },
    });
    expect(fig.root.rotation).toBe(0);
  });
});
