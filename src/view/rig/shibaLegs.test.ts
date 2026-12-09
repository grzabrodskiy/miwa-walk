import { describe, expect, it } from 'vitest';
import { Gait, makeLegs, restU } from './shibaLegs';

describe('shiba legs', () => {
  const V = [16, 16, -16, -16];
  const screenX = (u: number, i: number, yaw: number) => u * Math.cos(yaw) - V[i]! * Math.sin(yaw);

  it('turning round on the spot, planted paws stay put and the others step', () => {
    const legs = makeLegs(0, 0);
    const rest = legs.map((l) => restU(l.front, l.u));
    const gait = new Gait();
    const dt = 1 / 60;
    let yaw = 0;
    let steps = 0;
    let worst = 0;
    for (let f = 0; f < 120; f++) {
      // ~0.7 s for 180°, held back whenever a paw is waiting for its step.
      const rate = gait.blocked ? 4.5 * 0.25 : 4.5;
      const next = Math.min(Math.PI, yaw + rate * dt);
      const before = legs.map((l, i) => (l.swing < 0 ? screenX(l.footU, i, yaw) : NaN));
      const swinging = legs.map((l) => l.swing >= 0);
      yaw = next;
      gait.step(legs, {
        forwardPx: 0,
        speed: 0,
        dt,
        hold: false,
        rest,
        pin: { screenDx: 0, depthPx: 0, yaw, v: V },
      });
      legs.forEach((l, i) => {
        if (!swinging[i] && l.swing < 0 && !Number.isNaN(before[i]!))
          worst = Math.max(worst, Math.abs(screenX(l.footU, i, yaw) - before[i]!));
        if (!swinging[i] && l.swing >= 0) steps++;
      });
    }
    expect(steps).toBeGreaterThanOrEqual(4); // every paw stepped round
    expect(worst).toBeLessThan(6); // (head-on, a waiting paw slips a little before it steps)
    // Facing the other way now, paws back under her.
    legs.forEach((l, i) => expect(Math.abs(l.footU - rest[i]!)).toBeLessThan(20));
  });

  it('walking, a planted paw keeps its spot whichever way the sim says she faces', () => {
    const legs = makeLegs(0, 0);
    const rest = legs.map((l) => restU(l.front, l.u));
    const gait = new Gait();
    // Drawn facing right (yaw 0), root moving left 1.5 px a frame (backing up), so in
    // world terms (root + local) a planted paw doesn't move.
    for (let f = 0; f < 30; f++) {
      const before = legs.map((l, i) => (l.swing < 0 ? screenX(l.footU, i, 0) - 1.5 * f : NaN));
      const swinging = legs.map((l) => l.swing >= 0);
      gait.step(legs, {
        forwardPx: -1.5,
        speed: 0.45,
        dt: 1 / 60,
        hold: false,
        rest,
        pin: { screenDx: -1.5, depthPx: 0, yaw: 0, v: V },
      });
      legs.forEach((l, i) => {
        if (!swinging[i] && l.swing < 0)
          expect(Math.abs(screenX(l.footU, i, 0) - 1.5 * (f + 1) - before[i]!)).toBeLessThan(0.01);
      });
    }
  });
});
