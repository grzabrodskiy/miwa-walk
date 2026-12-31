import { Container, Graphics } from 'pixi.js';
import { clamp01, damp, lerp, smoothstep } from '@/core/math';
import { hash2, Rng } from '@/core/Rng';
import { FACADE_CHUNK_M, facadeLayout } from '@/sim/street';
import type { StreetLight } from '../light';
import { CURB_Y, GROUND_Y, PX_PER_M, ROAD_Y } from '../projection';
import { TWO_STOREY_CHANCE } from '../shopWindows';
import { MID_FACTOR, midRoofline } from '../streetGraybox';
import type { Sighting, SightingId } from './plan';
import {
  drawDrain,
  drawGiant,
  drawGiantGlow,
  drawPrint,
  drawSaucer,
  drawShaggy,
  drawTentacle,
  drawVisitor,
  drawVisitorHand,
  drawWings,
  drawWingsEyes,
  inAndOut,
} from './sightingArt';

export interface SightingFrame {
  /** Street metres, and which way they're walking. */
  ownerX: number;
  shibaX: number;
  heading: 1 | -1;
  anchorX: number;
  cameraPx: number;
  viewW: number;
  light: StreetLight;
  /** In a shop: whatever's out there can wait. */
  away: boolean;
  /** She's just screamed; and how long they've been standing still (s). They notice. */
  screamed: boolean;
  still: number;
  dt: number;
}

/** Built this far off (m), well before it could be on the screen; and what it's near when it starts. */
const BUILD_M = 15;
const START_M: Record<SightingId, number> = {
  giant: 3,
  saucer: 3,
  shaggy: 4.4,
  visitor: 5.6,
  drain: BUILD_M,
  wings: BUILD_M,
  prints: BUILD_M,
};
/** This near (m) and whoever's peeping thinks better of it. */
const SHY_M = { visitor: 1.25, drain: 1.7, wings: 1.2 };

const GIANT_S = { rise: 3.6, end: 13, fall: 5 };
const SAUCER_S = { up: 4, off: 10, zip: 0.32 };
/** They come up where the roofs across the way are no higher than this (px), over this much of it. */
const LOW = { giant: [178, -84, 130], saucer: [150, -70, 70] } as const;
/** Stand still this long (s), no nearer than this (m), and somebody may wave. */
const STILL_S = 1.4;
/** The big shaggy one, startled: stands and looks, this long (s). The one in the drain: hides. */
const STARE_S = 1.5;
const HIDE_S = 2.6;
const SEARCH_S = 0.25;
/** …somewhere here across the screen (from behind them to ahead). */
const ACROSS = [0.62, 0.8] as const;
/** px/s, and px a step. */
const STROLL = 78;
const STEP = 92;

interface Live {
  id: SightingId;
  root: Container;
  body: Graphics;
  /** Its own light: not dimmed with the evening. */
  glow: Graphics;
  /** Street metres; or, among the blocks across the way, where in their own px. */
  x: number;
  across: number | null;
  t: number;
  /** Gone shy, for so long (s). */
  shy: number | null;
  /** Since she screamed at it (s); how far it's got (px); and it's waving (0..1). */
  heard: number | null;
  gone: number;
  wave: number;
}

/**
 * Whatever's odd out there today (see plan.ts). Scenery: it reads where the walk's got to, and
 * that's all. Each layer goes in its own place in the scene.
 */
export class Sightings {
  /** Behind the blocks across the way; behind the houses; in the road. */
  readonly far = new Container();
  readonly gaps = new Container();
  readonly ground = new Container();
  private readonly todo: Sighting[];
  private readonly live: Live[] = [];
  /** Till the roofs across the way are looked over again (s): there's no hurry. */
  private searchIn = 0;

  constructor(
    private readonly seed: number,
    plan: readonly Sighting[],
  ) {
    this.todo = [...plan];
  }

  /** Debug: this one, at the next house along. */
  spawn(id: SightingId, ownerX: number): void {
    this.todo.length = 0;
    for (const l of this.live.splice(0)) l.root.destroy({ children: true });
    this.todo.push({ id, chunk: Math.floor(ownerX / FACADE_CHUNK_M) + 1 });
  }

  update(f: SightingFrame): void {
    this.searchIn = this.searchIn > 0 ? this.searchIn - f.dt : SEARCH_S;
    for (const s of [...this.todo]) {
      const x = this.place(s);
      const d = (x - f.ownerX) * f.heading;
      if (f.away || d > START_M[s.id]) continue;
      let across: number | null = null;
      if (s.id === 'giant' || s.id === 'saucer') {
        if (this.searchIn > 0) continue;
        across = this.lowRoofs(s.id, f);
        if (across === null) continue; // (a bit further along, then)
      } else if (d < -2) continue;
      this.todo.splice(this.todo.indexOf(s), 1);
      this.live.push(this.build(s.id, x, across, f));
    }
    for (const l of [...this.live]) {
      l.t += f.dt;
      if (l.shy !== null) l.shy += f.dt;
      if (l.heard !== null) l.heard += f.dt;
      if (f.screamed && !f.away && l.t > 0.8) l.heard = 0;
      l.wave = damp(l.wave, f.still > STILL_S && !f.away && l.shy === null ? 1 : 0, 6, f.dt);
      l.root.x =
        l.across === null
          ? f.anchorX + l.x * PX_PER_M - f.cameraPx
          : f.anchorX + l.across - f.cameraPx * MID_FACTOR;
      const on = this.act(l, f);
      const far = l.across === null && Math.abs(l.x - f.ownerX) > BUILD_M + 3;
      if (on && !far) continue;
      l.root.destroy({ children: true });
      this.live.splice(this.live.indexOf(l), 1);
    }
  }

  /** Where it is (m): the corner of the house, the gap after it, the roof, the road outside. */
  private place(s: Sighting): number {
    if (s.id === 'wings') while (this.roof(s.chunk) === null) s.chunk++;
    const x0 = s.chunk * FACADE_CHUNK_M;
    const { width } = facadeLayout(this.seed, s.chunk);
    if (s.id === 'visitor') return x0 + width;
    if (s.id === 'wings') return x0 + width * 0.68;
    if (s.id === 'drain') return x0 + width * 0.5;
    return x0 + (width + FACADE_CHUNK_M) / 2;
  }

  /** Somewhere to come up behind, across the way: the furthest ahead there is, if any. */
  private lowRoofs(id: 'giant' | 'saucer', f: SightingFrame): number | null {
    const [low, from, to] = LOW[id];
    const h = f.heading;
    for (let u: number = ACROSS[1]; u > ACROSS[0]; u -= 0.02) {
      const at = f.viewW * (h > 0 ? u : 1 - u) - f.anchorX + f.cameraPx * MID_FACTOR;
      const [a, b] = h > 0 ? [at + from, at + to] : [at - to, at - from];
      if (midRoofline(this.seed, a, b) >= low) return at;
    }
    return null;
  }

  /** The top of this house (px), if it's low enough to be on the screen. */
  private roof(chunk: number): number | null {
    // (The facade's own stream: see buildFacade.)
    const rng = new Rng(hash2(this.seed ^ 0x4, chunk));
    if (rng.chance(TWO_STOREY_CHANCE)) return null;
    return GROUND_Y - rng.range(3.15, 3.45) * PX_PER_M - 20;
  }

  private build(id: SightingId, x: number, across: number | null, f: SightingFrame): Live {
    const root = new Container();
    const [body, glow] = [new Graphics(), new Graphics()];
    const l: Live = {
      id,
      root,
      body,
      glow,
      x,
      across,
      t: 0,
      shy: null,
      heard: null,
      gone: 0,
      wave: 0,
    };
    root.addChild(body, glow);
    const low = id === 'drain' || id === 'prints';
    (across !== null ? this.far : low ? this.ground : this.gaps).addChild(root);
    if (id === 'giant') {
      drawGiant(body);
      root.scale.x = f.heading; // (it's going the other way)
    } else if (id === 'saucer') {
      root.y = 104;
    } else if (id === 'prints') {
      for (let k = 0; k < 5; k++)
        drawPrint(body, (k - 2) * 46 + (k % 2 ? 24 : -24), 850 + k * 32, k % 2 ? -1 : 1);
    } else if (id === 'drain') {
      drawDrain(body);
      root.y = (CURB_Y + ROAD_Y) / 2 + 26;
    } else if (id === 'wings') {
      root.y = this.roof(Math.floor(x / FACADE_CHUNK_M)) ?? 0;
    } else root.y = GROUND_Y;
    return l;
  }

  /** One frame of it. False once it's over. */
  private act(l: Live, f: SightingFrame): boolean {
    const { root, body, glow, t } = l;
    const { light } = f;
    const near = Math.abs(l.x - f.shibaX);
    switch (l.id) {
      case 'giant': {
        const { rise, end, fall } = GIANT_S;
        body.tint = light.far;
        // (Up it comes, a step at a time.)
        const up = inAndOut(t, rise, end, fall);
        root.y = lerp(330, 88, up) + 5 * Math.sin(t * 1.5);
        root.rotation = 0.018 * Math.sin(t * 0.75) * f.heading;
        glow.clear();
        const u = (t - rise - 0.8) / 2.6;
        if (u > 0 && u < 1) drawGiantGlow(glow, u);
        // (Called to: all the way down its back, and faster.)
        else if (l.heard !== null && l.heard < 1.7 && up > 0.6) drawGiantGlow(glow, l.heard / 1.7);
        return t < end + fall;
      }
      case 'saucer': {
        const { up, zip } = SAUCER_S;
        if (l.heard === 0 && t < SAUCER_S.off) l.gone = t + 0.45; // (that's enough of that)
        const off = l.gone || SAUCER_S.off;
        body.tint = light.clouds;
        const rise = smoothstep(clamp01(t / up));
        const go = clamp01((t - off) / zip);
        const side = f.heading;
        body.position.set(
          side * (18 * Math.sin(t * 0.6) + 1500 * go * go),
          170 * (1 - rise) + 5 * Math.sin(t * 2.2) - 420 * go * go,
        );
        body.rotation = side * (0.06 * Math.sin(t * 1.4) - 0.22 * clamp01((t - off + 0.5) / 0.5));
        body.scale.x = 1 + 1.4 * go;
        drawSaucer(body.clear(), t);
        return go < 1;
      }
      case 'shaggy': {
        const { width } = facadeLayout(this.seed, Math.floor(l.x / FACADE_CHUNK_M));
        const half = ((FACADE_CHUNK_M - width) / 2) * PX_PER_M + 90;
        const stare = l.heard !== null && l.heard < STARE_S;
        if (!stare) l.gone += STROLL * f.dt;
        const at = -half + l.gone;
        const walked = l.gone / STROLL;
        // (The glance: a beat past the middle, as in the famous picture.)
        const look = inAndOut(Math.max(0, walked - half / STROLL + 0.3), 0.35, 1.1, 0.4);
        const startled = l.heard === null ? 0 : inAndOut(l.heard, 0.2, STARE_S, 0.4);
        body.tint = light.mid;
        body.x = f.heading * -at;
        // (Some way back from the street, and as hazy as everything else over there.)
        body.scale.set(-f.heading * 0.86, 0.86);
        body.y = -26;
        drawShaggy(
          body.clear(),
          (at / STEP) * Math.PI,
          Math.max(walked > half / STROLL - 0.3 ? look : 0, startled),
        );
        return at < half;
      }
      case 'visitor': {
        const enough = near < SHY_M.visitor || l.heard !== null || (t > 8 && l.wave < 0.1);
        if (l.shy === null && t > 0.9 && enough) l.shy = 0;
        const out =
          l.shy === null ? smoothstep(clamp01((t - 0.3) / 1.1)) : 1 - clamp01(l.shy / 0.22);
        const blink = Math.max(0, 1 - Math.abs(((t + 1.2) % 2.7) - 0.12) / 0.09);
        body.tint = light.facade;
        body.position.set(lerp(-48, 31, out), -296 + 3 * Math.sin(t * 1.1));
        body.rotation = 0.2 * out + 0.03 * Math.sin(t * 0.9);
        drawVisitor(body.clear(), clamp01(blink));
        drawVisitorHand(body, l.shy === null ? l.wave * out : 0, t);
        return l.shy === null || l.shy < 0.4;
      }
      case 'drain': {
        if (l.shy === null && (near < SHY_M.drain || l.heard === 0)) l.shy = 0;
        // (Only the noise? Then out it comes again, when it's quiet.)
        if (l.shy !== null && l.shy > HIDE_S && near > SHY_M.drain + 0.5) {
          l.shy = null;
          l.gone = t;
        }
        const back = l.gone ? smoothstep(clamp01((t - l.gone) / 1.2)) : 1;
        const out =
          l.shy === null ? back * (0.86 + 0.14 * Math.sin(t * 0.8)) : 1 - clamp01(l.shy / 0.5);
        body.tint = glow.tint = light.ground;
        if (l.shy === null || l.shy < 1) drawTentacle(glow.clear(), out, t, l.wave);
        return true;
      }
      case 'wings': {
        if (l.shy === null && (near < SHY_M.wings || l.heard === 0)) l.shy = 0;
        const s = l.shy ?? 0;
        const open = smoothstep(clamp01(s / 0.4));
        const up = Math.max(0, s - 0.35);
        const blink = clamp01(1 - Math.abs(((t + 2) % 3.4) - 0.15) / 0.1);
        body.tint = light.mid;
        body.position.set(-f.heading * 150 * up * up, 2 - 520 * up * up);
        glow.position.copyFrom(body.position);
        drawWings(body.clear(), open, Math.cos(up * 15));
        drawWingsEyes(glow.clear(), 1 - blink);
        glow.alpha = clamp01(light.lamps + 0.6);
        return s < 1.6;
      }
      case 'prints':
        body.tint = light.ground;
        root.zIndex = 0;
        return true;
    }
  }
}
