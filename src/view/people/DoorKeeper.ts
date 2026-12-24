import { type Container, type Graphics } from 'pixi.js';
import { approach, clamp01, lerp, smoothstep } from '@/core/math';
import { doorAt } from '@/sim/street';
import type { SimEvent } from '@/sim/types';
import type { WalkSim } from '@/sim/WalkSim';
import { DoorView } from '../DoorView';
import type { LineMemory } from '../LineMemory';
import { PX_PER_M } from '../projection';
import { DOOR_H_PX, DOOR_W_PX } from '../shopWindows';
import { keeperOf } from './cast';
import { linesFor, type PeopleMoment } from './lines';
import { SpeechBubble } from './SpeechBubble';
import { StandingView } from './StandingView';

/** The door bursts open, and is shut again with a sigh (s). */
const OPEN_S = 0.3;
const SHUT_S = 0.55;
/** A beat after they're out before anybody notices (s). */
const NOTICE_S = 0.35;
/** Shouting again while you make up your mind (s). */
const AGAIN_S = 4.5;
/** Seen off, or thanked: how long they stay at the door (s). */
const AFTER_S = 2.8;
/** Feet, size and place in the doorway (px from the ground line and the middle). */
const STAND_Y = -4;
const SCALE = 0.82;
/** The bubble's above the door's sign (px). */
const BUBBLE_Y = -DOOR_H_PX - 84;

export interface KeeperFrame {
  anchorX: number;
  cameraPx: number;
  /** The street's light: facade, glass, rooms, people. */
  light: { facade: number; glass: number; rooms: number; actors: number };
  textScale: number;
  ownerTalking: boolean;
  dt: number;
}

/**
 * Whoever keeps the shop Miwa's just walked out of without paying: at the door in a moment,
 * an arm in the air, till you've come back in or got away.
 */
export class DoorKeeper {
  readonly door = new DoorView();
  readonly bubble = new SpeechBubble();
  private view: StandingView | null = null;
  private chunk = 0;
  private open = 0;
  /** Seconds since the last thing happened, and what to say (when the owner's finished). */
  private t = 0;
  private say: PeopleMoment | null = null;
  private lastSaid = 0;
  private leaving = false;

  constructor(
    private readonly sim: WalkSim,
    private readonly actors: Container,
    private readonly memory: LineMemory,
    /** They're out in front already (StreetPeople has the shouting, then). */
    private readonly outside: (chunk: number) => boolean,
  ) {
    this.door.panel.zIndex = 7.45;
  }

  /** The door panel, in front of whoever's in the doorway. */
  get panel(): Graphics {
    return this.door.panel;
  }

  onEvent(e: SimEvent): void {
    if ((e.type !== 'theft' && e.type !== 'theftEnd') || this.outside(e.chunk)) return;
    if (e.type === 'theft') this.appear(e.chunk, 'stolen');
    else this.appear(e.chunk, e.how);
  }

  private appear(chunk: number, say: PeopleMoment): void {
    if (chunk !== this.chunk || !this.view) {
      this.view?.root.destroy({ children: true });
      this.chunk = chunk;
      // (Hands free: whatever they were holding's on the counter.)
      const who = keeperOf(this.sim.seed, chunk);
      const look = { ...who.look, held: undefined, greet: undefined, idle: 'hip' as const };
      this.view = new StandingView({ ...who, look }, this.sim.seed);
      this.view.root.mask = this.door.ownerMask;
      this.actors.addChild(this.view.root);
    }
    this.view.cross = say !== 'paid';
    this.t = 0;
    this.say = say;
    this.leaving = say !== 'stolen';
  }

  update(f: KeeperFrame): void {
    const { view, sim, door } = this;
    if (!view) return;
    const { dt } = f;
    const { visit } = sim;
    this.t += dt;
    // (In they come to pay: back behind the counter.)
    const wanted =
      visit?.chunk !== this.chunk && this.t > NOTICE_S && (!this.leaving || this.t < AFTER_S);
    this.open = approach(this.open, wanted ? 1 : 0, dt / (wanted ? OPEN_S : SHUT_S));
    const d = doorAt(sim.seed, this.chunk);
    const x = f.anchorX + d.x0 * PX_PER_M - f.cameraPx;
    door.setDoor(sim.seed, this.chunk, x);
    door.setLight(f.light.facade, f.light.glass, f.light.rooms);
    // (Not over the real thing, when that's the one they're using.)
    const shown = this.open > 0 && visit?.chunk !== this.chunk;
    door.update(shown ? this.open : 0, shown ? this.open : 0, null, dt);
    door.ownerMask.visible = view.root.visible = shown;
    view.root.zIndex = 5.5;
    // In the doorway, clear of the door folded back on its hinge.
    const side = door.handleSide;
    const from = lerp(0.8, 1, smoothstep(clamp01(this.open)));
    view.root.position.set(x + DOOR_W_PX / 2 + side * 6, door.root.y + STAND_Y);
    view.root.scale.set(SCALE);
    const c = Math.round(255 * from);
    view.root.tint = multiply(f.light.actors, (c << 16) | (c << 8) | c);
    const toMiwa = visit ? null : sim.shiba.x - d.x;
    if (dt > 0) view.update(toMiwa, false, f.textScale, dt);

    if (this.say === null && !this.leaving && this.t - this.lastSaid > AGAIN_S) this.say = 'stolen';
    if (this.say && this.open > 0.7 && (!f.ownerTalking || this.say !== 'paid')) {
      const { own, others } = linesFor(this.say, 'keeper', keeperOf(sim.seed, this.chunk).kind);
      const text = this.memory.pick(own, others);
      this.memory.said(text);
      this.bubble.say(text, 2);
      view.wave();
      this.lastSaid = this.t;
      this.say = null;
    }
    if (!shown) this.bubble.hush();
    this.bubble.root.position.set(x + DOOR_W_PX / 2, door.root.y + BUBBLE_Y);
    if (dt > 0) this.bubble.update(f.textScale, dt);
    const quiet = !this.bubble.talking && Math.abs(this.bubble.root.scale.x) < 0.01;
    if (this.leaving && this.t > AFTER_S && this.open <= 0 && quiet) this.gone();
  }

  private gone(): void {
    this.view?.root.destroy({ children: true });
    this.view = null;
    this.door.ownerMask.visible = false;
  }
}

function multiply(a: number, b: number): number {
  const ch = (s: number) => Math.round((((a >> s) & 255) * ((b >> s) & 255)) / 255) << s;
  return ch(16) | ch(8) | ch(0);
}
