import { Container, Graphics, Point, Text } from 'pixi.js';
import { clamp01, damp, smoothstep } from '@/core/math';
import type { GagId } from '@/sim/gags';
import type { SimEvent } from '@/sim/types';
import type { WalkSim } from '@/sim/WalkSim';
import { PALETTE, UI_FONT, UI_FONT_SCALE } from '../palette';
import type { ShibaScript, ShibaView } from '../ShibaView';
import { WIN_Y1 } from '../shopWindows';
import { GROUND_Y } from '../projection';
import { ACT, GAG_STYLE, HOWLS, PRESSES } from './gagActs';
import {
  BITS,
  drawArm,
  drawBridge,
  drawDaisy,
  drawLens,
  drawMouthful,
  drawNosePrint,
  drawNote,
  drawPawPrint,
  drawSmudge,
  drawTongue,
} from './gagArt';

/** Bites, back on the street (s after they're out), and how long a slurp takes. */
const BITES = [0.7, 1.4, 2.1] as const;
const SLURP = [0.7, 1.9] as const;
/** Handed over to the owner. */
const HAND_AT = 2.3;
/** Licks: each one takes some of it off. */
const LICKS = [1.4, 1.95, 2.5] as const;
const LICK_S = 0.34;
const SNEEZE_AT = 1.3;
/** Muddy paws leave this many prints, fainter and fainter. */
const PRINTS = 34;
/** The breath on the glass clears (s). */
const FOG_S = 5;
const GRAVITY = 1500;

export type GagSound =
  'crunch' | 'slurp' | 'squeak' | 'sniff' | 'sneeze' | 'howl' | 'lick' | 'yawn';

export interface GagFrame {
  anchorX: number;
  cameraPx: number;
  viewW: number;
  tint: number;
  dt: number;
}

interface Bit {
  g: Graphics;
  x: number;
  y: number;
  vx: number;
  vy: number;
  floor: number;
  t: number;
  /** Indoors: gone once it's below the window. */
  inside: boolean;
}
interface Floater {
  g: Text;
  x: number;
  y: number;
  t: number;
  sway: number;
}
/** Marks that stay where they were made: street px. */
interface Mark {
  g: Container;
  x: number;
  fog?: Graphics;
  t: number;
}

/**
 * Miwa's moments in the shops (sim/gags.ts), drawn: what's in her mouth, on her nose or
 * round her eyes; the crumbs, notes and prints; and how each one ends out on the street.
 * Her poses are in gagActs.
 */
export class GagView {
  private id: GagId | null = null;
  /** Seconds since they came out with it (−1: still inside). */
  private outT = -1;
  private item: Graphics | null = null;
  private tongue: Graphics | null = null;
  private left = 1;
  private smudge = 1;
  private worn: GagId | null = null;
  private wornParts: Container[] = [];
  private muddy = 0;
  private lastInside = -1;
  private noteT = 0;
  /** What she's stolen is what they came for. */
  private wanted = false;
  private readonly bits: Bit[] = [];
  private readonly floaters: Floater[] = [];
  private readonly marks: Mark[] = [];
  private readonly tmp = new Point();
  private f!: GagFrame;

  constructor(
    private readonly sim: WalkSim,
    private readonly parent: Container,
    private readonly miwa: ShibaView,
    /** From her mouth into the owner's basket. */
    private readonly give: (g: Graphics) => void,
    private readonly sound: (s: GagSound) => void,
  ) {
    miwa.onPawDown.push((p) => this.pawDown(p));
  }

  onEvent(e: SimEvent): void {
    if (e.type === 'shopExit' && this.id) this.outT = 0;
    // Got away with it, and it's what they came for: into the basket, not into Miwa.
    if (e.type === 'theft') this.wanted = e.needed;
    if (e.type === 'theftEnd') {
      if (e.how === 'away' && this.wanted) this.handOver();
      this.wanted = false;
    }
    // Something else wants her mouth: this is over.
    if (e.type === 'scream' || e.type === 'treat' || (e.type === 'find' && this.outT >= 0))
      this.cutShort();
  }

  /** Her pose on the street while she's still at it (null: her own). */
  get script(): ShibaScript | null {
    const t = this.outT;
    if (t < 0 || this.sim.visit || this.sim.shiba.behavior !== 'trot') return null;
    if (this.id === 'nap' && t > 0.5 && t < 1.9) {
      const k = smoothstep(clamp01((t - 0.5) / 0.4)) * (1 - smoothstep(clamp01((t - 1.5) / 0.4)));
      return { head: -0.45 * k, ears: -0.5 * k, jaw: 0.9 * k, sleep: k > 0.35 };
    }
    if (this.id === 'howl' && t > 0.5 && t < 1.5) return { head: -0.8, ears: -0.5, jaw: 0.75 };
    if (this.licking(t) >= 0) return { head: -0.18 };
    return null;
  }

  update(f: GagFrame): void {
    this.f = f;
    for (const m of this.marks) m.g.x = m.x + this.offset;
    if (f.dt <= 0) return;
    const v = this.sim.visit;
    if (v?.phase === 'inside') this.inside(v.t, v.gag ?? null);
    else this.lastInside = -1;
    // (Not a bite till it's settled whose it is.)
    if (this.outT >= 0 && !v && !this.sim.theft) this.outside((this.outT += f.dt));
    this.redraw();
    this.stepBits();
    this.stepFloaters();
    this.stepMarks();
  }

  private get offset(): number {
    return this.f.anchorX - this.f.cameraPx;
  }
  private get scale(): number {
    return this.miwa.root.scale.y;
  }
  private at(p: Point): { x: number; y: number } {
    this.parent.toLocal(p, undefined, p);
    return { x: p.x - this.offset, y: p.y };
  }
  private mouth = () => this.at(this.miwa.mouthGlobal(this.tmp));

  // ---------------------------------------------------------------- in the shop

  private inside(t: number, gag: GagId | null): void {
    const was = this.lastInside;
    this.lastInside = t;
    const now = (at: number) => was < at && t >= at;
    // Between the door and the window nobody sees her: last time's hat comes off there.
    if (now(1.2)) this.undress();
    if (!gag) return;
    if (now(1.3)) {
      this.finish();
      this.id = gag;
      this.outT = -1;
    }
    if (this.id !== gag) return;
    if (now(ACT.from + 0.1)) this.sound('sniff');
    if (now(ACT.on)) this.putOn(gag);
    if (gag === 'mud' && t > ACT.from + 0.2 && t < 3.6 && Math.floor(t * 9) !== Math.floor(was * 9))
      this.burst(this.at(this.miwa.noseGlobal(this.tmp)), gag, 3, true, 1.5);
    if (gag === 'duck' && now(3.1)) this.sound('squeak');
    if (gag === 'nap' && t > 3.1 && t < 5.1) this.every(0.65, () => this.float('z', 0xc9d4e2));
    if (gag === 'howl')
      for (const [a, b] of HOWLS) {
        if (now(a)) this.sound('howl');
        if (t >= a && t < b) this.every(0.24, () => this.float('♪', 0xf2c46b));
      }
    if (gag === 'prints') for (const p of PRESSES) if (now(p.at)) this.print();
  }

  private every(s: number, fn: () => void): void {
    this.noteT -= this.f.dt;
    if (this.noteT > 0) return;
    this.noteT = s;
    fn();
  }

  private putOn(id: GagId): void {
    const style = GAG_STYLE[id];
    if (style === 'eaten' || style === 'handed') {
      this.left = 1;
      this.item = new Graphics();
      this.miwa.carry(this.item);
    } else if (style === 'nose') {
      this.smudge = 1;
      this.item = drawSmudge(new Graphics(), id);
      this.miwa.wear('nose', this.item);
      if (id === 'mud') this.muddy = PRINTS;
    } else if (style === 'worn') this.dress(id);
  }

  private dress(id: GagId): void {
    this.worn = id;
    const g = () => {
      const x = new Graphics();
      this.wornParts.push(x);
      return x;
    };
    if (id === 'daisy') this.miwa.wear('ear', drawDaisy(g()));
    else if (id === 'note') this.miwa.stickOnSide(drawNote(g()));
    else {
      this.miwa.wear('lensNear', drawLens(g()));
      this.miwa.wear('lensFar', drawLens(g()));
      this.miwa.wear('bridge', drawBridge(g()));
      this.miwa.wear('armNear', drawArm(g()));
      this.miwa.wear('armFar', drawArm(g()));
    }
  }

  private undress(): void {
    if (!this.worn) return;
    for (const s of ['ear', 'lensNear', 'lensFar', 'bridge', 'armNear', 'armFar'] as const)
      this.miwa.wear(s, null);
    this.miwa.stickOnSide(null);
    for (const p of this.wornParts) p.destroy();
    this.wornParts = [];
    this.worn = null;
  }

  // ---------------------------------------------------------------- back on the street

  private outside(t: number): void {
    const id = this.id;
    if (!id) return;
    const now = (at: number) => t >= at && t - this.f.dt < at;
    const style = GAG_STYLE[id];
    if (id === 'noodle') {
      this.left = 1 - smoothstep(clamp01((t - SLURP[0]) / (SLURP[1] - SLURP[0])));
      if (now(SLURP[0])) this.sound('slurp');
      if (now(SLURP[1])) {
        this.miwa.munch();
        this.finish();
      }
    } else if (style === 'eaten') {
      BITES.forEach((at, i) => {
        if (!now(at)) return;
        this.left = 1 - (i + 1) / BITES.length;
        this.miwa.munch();
        this.sound('crunch');
        this.burst(this.mouth(), id, 7);
        if (this.left <= 0) this.finish();
      });
    } else if (style === 'handed') {
      if (id === 'duck' && (now(0.5) || now(1.3))) {
        this.sound('squeak');
        this.miwa.munch();
      }
      if (now(HAND_AT)) this.handOver();
    } else if (id === 'pollen') {
      if (now(SNEEZE_AT)) {
        this.miwa.sneeze();
        this.sound('sneeze');
        this.burst(this.at(this.miwa.noseGlobal(this.tmp)), id, 26, false, 2);
        this.finish();
      }
    } else if (style === 'nose') {
      for (const at of LICKS) if (now(at)) this.sound('lick');
    } else if (id === 'howl') {
      if (now(0.5)) this.sound('howl');
      if (t > 0.5 && t < 1.5) this.every(0.24, () => this.float('♪', 0xf2c46b));
      if (t > 1.6) this.finish();
    } else if (id === 'nap') {
      if (now(0.6)) this.sound('yawn');
      if (t > 2) this.finish();
    } else if (t > 0.1) this.finish(); // (what she's wearing stays on)
  }

  /** How far through a lick (0..1), or −1. */
  private licking(t: number): number {
    if (!this.id || GAG_STYLE[this.id] !== 'nose' || this.id === 'pollen') return -1;
    const at = LICKS.find((a) => t >= a && t < a + LICK_S);
    return at === undefined ? -1 : (t - at) / LICK_S;
  }

  private redraw(): void {
    const { id, item } = this;
    if (!id || !item) return;
    const style = GAG_STYLE[id];
    if (style !== 'nose') {
      drawMouthful(item.clear(), id, this.left, this.sim.time);
      return;
    }
    // Licked off a third at a time, as the tongue goes over it.
    const u = this.licking(this.outT);
    const done = LICKS.filter((at) => this.outT >= at + LICK_S * 0.55).length;
    this.smudge = damp(this.smudge, 1 - done / LICKS.length, 26, this.f.dt);
    item.scale.y = this.smudge;
    item.alpha = clamp01(this.smudge * 4);
    if (u >= 0 && !this.tongue) {
      this.tongue = drawTongue(new Graphics());
      this.miwa.wear('tongue', this.tongue);
    }
    if (this.tongue) this.tongue.scale.y = u < 0 ? 0 : Math.sin(u * Math.PI);
    if (this.outT > LICKS[2] + LICK_S) this.finish();
  }

  private handOver(): void {
    if (!this.item || !this.id) return;
    const g = drawMouthful(new Graphics(), this.id);
    this.give(g);
    this.finish();
  }

  /** Something else is up: hand it over, or swallow it. */
  private cutShort(): void {
    if (!this.id || !this.item || this.outT < 0) return;
    const style = GAG_STYLE[this.id];
    if (style === 'handed') this.handOver();
    else if (style === 'eaten') {
      this.burst(this.mouth(), this.id, 8);
      this.finish();
    }
  }

  /** Whatever was in her mouth or on her nose is gone. (What she's wearing stays.) */
  private finish(): void {
    if (this.item && this.id) {
      if (GAG_STYLE[this.id] === 'nose') this.miwa.wear('nose', null);
      else this.miwa.carry(null);
      this.item.destroy();
    }
    if (this.tongue) {
      this.miwa.wear('tongue', null);
      this.tongue.destroy();
    }
    this.item = this.tongue = null;
    this.id = null;
    this.outT = -1;
  }

  // ---------------------------------------------------------------- bits, notes, prints

  private burst(from: { x: number; y: number }, id: GagId, n: number, inside = false, k = 1): void {
    const colors = BITS[id];
    if (!colors) return;
    for (let i = 0; i < n; i++) {
      const r = 1.6 + Math.random() * 2.2;
      const g = new Graphics().circle(0, 0, r).fill(colors[i % colors.length]!);
      g.zIndex = inside ? 7.4 : this.miwa.root.zIndex + 0.7;
      this.parent.addChild(g);
      this.bits.push({
        g,
        ...from,
        vx: (Math.random() - 0.4) * 190 * k * this.sim.shiba.facing,
        vy: -(60 + Math.random() * 150) * k,
        floor: inside ? GROUND_Y + WIN_Y1 : this.miwa.root.y - 2 + Math.random() * 10,
        t: 0,
        inside,
      });
    }
  }

  private stepBits(): void {
    const { dt, tint } = this.f;
    for (const b of [...this.bits]) {
      b.t += dt;
      b.vy += GRAVITY * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      const down = b.y >= b.floor;
      if (down) {
        b.y = b.floor;
        b.vx = b.vy = 0;
      }
      b.g.position.set(b.x + this.offset, b.y);
      b.g.tint = tint;
      b.g.alpha = 1 - smoothstep(clamp01((b.t - 1.6) / 1.2));
      if ((down && b.inside) || b.t > 2.8) {
        b.g.destroy();
        this.bits.splice(this.bits.indexOf(b), 1);
      }
    }
  }

  private float(glyph: string, color: number): void {
    const g = new Text({
      text: glyph,
      style: {
        fontFamily: UI_FONT,
        fontWeight: '600',
        fontSize: 30 * UI_FONT_SCALE,
        fill: color,
        stroke: { color: PALETTE.ui.panel, width: 5 },
      },
    });
    g.anchor.set(0.5);
    g.zIndex = this.sim.visit ? 9 : this.miwa.root.zIndex + 0.8;
    const p = this.mouth();
    this.parent.addChild(g);
    this.floaters.push({ g, x: p.x, y: p.y - 26, t: 0, sway: Math.random() * 6 });
  }

  private stepFloaters(): void {
    for (const n of [...this.floaters]) {
      n.t += this.f.dt;
      const u = n.t / 1.5;
      n.g.position.set(
        n.x + this.offset + Math.sin(n.t * 3 + n.sway) * 14 + 22 * u,
        n.y - 95 * smoothstep(u),
      );
      n.g.scale.set(Math.min(1, n.t * 6) * (0.75 + 0.35 * u));
      n.g.alpha = 1 - smoothstep(clamp01((u - 0.6) / 0.4));
      if (u >= 1) {
        n.g.destroy();
        this.floaters.splice(this.floaters.indexOf(n), 1);
      }
    }
  }

  /** Nose to the glass: a print, in a patch of breath. */
  private print(): void {
    const p = this.at(this.miwa.noseGlobal(this.tmp));
    const g = new Container();
    const fog = new Graphics();
    for (const [r, a] of [
      [24, 0.07],
      [18, 0.08],
      [11, 0.1],
    ] as const)
      fog.ellipse(0, 4, r, r * 0.75).fill({ color: 0xffffff, alpha: a });
    g.addChild(fog, drawNosePrint(new Graphics()));
    g.zIndex = 7.6;
    this.parent.addChild(g);
    g.position.set(p.x + this.offset, p.y);
    this.marks.push({ g, x: p.x, fog, t: 0 });
    this.sound('sniff');
  }

  private pawDown(p: Point): void {
    if (this.muddy <= 0 || !this.f || this.outT < 0 || this.sim.visit) return;
    const { x, y } = this.at(p);
    const g = drawPawPrint(new Graphics());
    g.scale.set(this.sim.shiba.facing * this.scale * 1.25, this.scale * 1.25);
    g.alpha = 0.75 * (this.muddy / PRINTS) ** 0.7;
    g.zIndex = 1.5;
    g.position.set(x + this.offset, y + 4);
    this.parent.addChild(g);
    this.marks.push({ g, x, t: 0 });
    this.muddy--;
  }

  private stepMarks(): void {
    for (const m of [...this.marks]) {
      m.t += this.f.dt;
      m.g.tint = this.f.tint;
      if (m.fog) {
        const k = smoothstep(clamp01(m.t / 0.25)) * (1 - smoothstep(clamp01((m.t - 1) / FOG_S)));
        m.fog.alpha = k;
        m.fog.scale.set(0.6 + 0.4 * k);
      }
      const sx = m.x + this.offset;
      if (sx < -300 || sx > this.f.viewW + 300) {
        m.g.destroy({ children: true });
        this.marks.splice(this.marks.indexOf(m), 1);
      }
    }
  }
}
