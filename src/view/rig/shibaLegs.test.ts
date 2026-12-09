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
  it('trotting along, every leg strides: real stance time, and each swing travels forward', () => {
    for (const speed of [0.5, 1.35, 2.2]) {
      const legs = makeLegs(0, 0);
      const rest = legs.map((l) => restU(l.front, l.u));
      const gait = new Gait();
      const px = (speed * 200) / 60;
      const planted = [0, 0, 0, 0];
      const swings: number[][] = [[], [], [], []];
      const from = [NaN, NaN, NaN, NaN]; // (a swing already under way isn't measured)
      for (let f = 0; f < 600; f++) {
        const was = legs.map((l) => l.swing >= 0);
        gait.step(legs, {
          forwardPx: px,
          speed,
          dt: 1 / 60,
          hold: false,
          rest,
          pin: { screenDx: px, depthPx: 0, yaw: 0, v: V, fast: speed > 1.2 }, // (as the view sets it)
        });
        if (f < 120) continue;
        legs.forEach((l, i) => {
          if (l.swing < 0) planted[i]!++;
          if (!was[i] && l.swing >= 0) from[i] = l.footU;
          if (was[i] && l.swing < 0 && !Number.isNaN(from[i]!)) swings[i]!.push(l.footU - from[i]!);
        });
      }
      legs.forEach((_, i) => {
        // (Duty factor: ~0.45 at a trot, ~0.6 at a walk.)
        expect(planted[i]! / 480, `leg ${i} at ${speed} m/s`).toBeGreaterThan(0.35);
        expect(swings[i]!.length).toBeGreaterThan(2);
        for (const d of swings[i]!) expect(d, `leg ${i} swing at ${speed} m/s`).toBeGreaterThan(10);
      });
    }
  });
});
