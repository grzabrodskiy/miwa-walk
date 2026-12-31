import { Container, Graphics, type PointData } from 'pixi.js';
import { clamp01, damp, lerp, smoothstep } from '@/core/math';
import { Spring } from '@/core/Spring';
import { type Box, liftClear } from './clearance';
import { drawMark, drawNoGo, MARK_H, MARK_UP } from './messageBox';
import { PALETTE, shade } from './palette';
import { GROUND_Y } from './projection';
import {
  DOOR_GLASS_H,
  DOOR_GLASS_INSET,
  DOOR_GLASS_Y0,
  DOOR_H_PX,
  DOOR_W_PX,
  drawGlazing,
  drawShopRoom,
  shopOpenings,
  WIN_Y0,
  WIN_Y1,
} from './shopWindows';
import { tinted } from './light';

/** Slack around the door for a tap (design px): doors are narrow for a thumb. */
const DOOR_TAP_MARGIN_PX = 30;
/**
 * The shop on an errand: the door swings open onto a warm interior and spills
 * light on the step; once they're in, the shop lights show through the door glass
 * and the shop window. Whoever is inside is clipped to those openings (the wall
 * hides the rest) and drawn *behind* the door panel and window glass (`panel`,
 * which goes in the actors container below everyone on the street). Also shows
 * the arrow over a door she's standing at.
 *
 * Drawn in world-container space; the scene positions it on the door's left edge.
 */
export class DoorView {
  /** Interior, swung door and light spill: between the facade and the actors. */
  readonly root = new Container();
  /** Prompt over the door (above the actors). */
  readonly prompt = new Container();
  /** Door panel and window glass, in front of whoever's inside (actors container). */
  readonly panel = new Graphics();
  /** Doorway + window clips for the walkers and leash (a Pixi mask serves one container). */
  readonly ownerMask = new Graphics();
  readonly shibaMask = new Graphics();
  readonly leashMask = new Graphics();
  /** Which side the shop window is on (screen: -1 left, 1 right), and its glass (local px). */
  windowDir: -1 | 1 = 1;
  private winX0 = 0;
  private winX1 = 0;

  /** The room inside (per kind of shop), clipped to the doorway and the window. */
  private readonly interior = new Graphics();
  private readonly interiorMask = new Graphics();
  private readonly g = new Graphics();
  private readonly promptArrow = drawMark(new Graphics(), 'enter');
  private readonly promptNoGo = drawNoGo(new Graphics());
  private promptTime = 0;
  /** Bigger on phones, where the world is drawn small (set by the scene). */
  promptScale = 1;
  /** Up out of the way of what somebody's saying (px). */
  private promptLift = 0;
  private readonly promptPop = new Spring(0, 260, 18);
  /** Hinge on the side away from the handle (the art puts the handle on the far side). */
  private hingeLeft = true;
  private chunk = Number.NaN;
  /** The street's light on the storefront, and how opaque its glass is (see light.ts). */
  private tint = 0xffffff;
  private glass = 1;

  constructor() {
    this.root.addChild(
      this.interior,
      this.interiorMask,
      this.g,
      this.ownerMask,
      this.shibaMask,
      this.leashMask,
    );
    this.interior.mask = this.interiorMask;
    this.interior.visible = this.interiorMask.visible = false;
    this.prompt.addChild(this.promptArrow, this.promptNoGo);
    this.promptNoGo.y = 26;
    this.promptNoGo.visible = false;
    this.prompt.scale.set(0);
    for (const m of this.masks) m.visible = false; // an unused mask draws as a white rect
  }

  private get masks(): Graphics[] {
    return [this.ownerMask, this.shibaMask, this.leashMask];
  }

  /** Window centre relative to the door centre (px, signed): where they go to browse. */
  get windowOffsetPx(): number {
    return (this.winX0 + this.winX1) / 2 - DOOR_W_PX / 2;
  }

  /** Which door this is (chunk index), so the hinge side matches the art. */
  setDoor(seed: number, chunk: number, screenX: number): void {
    if (chunk !== this.chunk) {
      this.chunk = chunk;
      const o = shopOpenings(seed, chunk);
      this.hingeLeft = o.doorLeft;
      this.winX0 = o.winX0;
      this.winX1 = o.winX1;
      this.windowDir = this.windowOffsetPx > 0 ? 1 : -1;
      // Clip: the doorway (plus the step in front of it) and the window glass.
      for (const m of this.masks) {
        m.clear()
          .rect(0, -DOOR_H_PX, DOOR_W_PX, DOOR_H_PX + 260)
          .rect(this.winX0, WIN_Y0, this.winX1 - this.winX0, WIN_Y1 - WIN_Y0)
          .fill(0xffffff);
      }
      // The room behind both openings, drawn once per shop.
      this.interiorMask
        .clear()
        .rect(0, -DOOR_H_PX, DOOR_W_PX, DOOR_H_PX)
        .rect(this.winX0, WIN_Y0, this.winX1 - this.winX0, WIN_Y1 - WIN_Y0)
        .fill(0xffffff);
      drawShopRoom(this.interior.clear(), seed, chunk);
    }
    this.root.position.set(screenX, GROUND_Y);
    this.panel.position.set(screenX, GROUND_Y);
    this.prompt.position.set(screenX + DOOR_W_PX / 2, GROUND_Y - DOOR_H_PX - 46 - this.promptLift);
  }

  /**
   * Whether a screen point is on the door (with a finger's worth of margin) or its
   * arrow. Only meaningful at a door in reach. `shift`:
   * ask about the door this far along the street instead (px).
   */
  hit(global: PointData, shift = 0): boolean {
    const p = this.root.toLocal(global);
    p.x -= shift;
    const m = DOOR_TAP_MARGIN_PX;
    if (p.x >= -m && p.x <= DOOR_W_PX + m && p.y >= -DOOR_H_PX - m && p.y <= m) return true;
    return shift === 0 && this.prompt.getBounds().containsPoint(global.x, global.y);
  }

  /** Match the storefront it stands in: its tint and its glass (from the street). */
  setLight(tint: number, glass: number, room: number): void {
    this.interior.tint = room;
    this.tint = tint;
    this.glass = glass;
  }

  /** Which side of the door the handle is on (screen: -1 left, 1 right). */
  get handleSide(): -1 | 1 {
    return this.hingeLeft ? 1 : -1;
  }

  /**
   * `open`: door swing 0 (shut) .. 1 (open); `lit`: shop lights showing through the
   * glass (0..1); `prompt`: over it, an arrow (in here), or a no-go sign (not just now).
   */
  update(
    open: number,
    lit: number,
    prompt: 'in' | 'no' | null,
    bubbles: readonly Box[],
    dt: number,
  ): void {
    this.draw(clamp01(open), clamp01(lit));
    const { x0, x1, y0, y1 } = this.promptBox;
    const at = { x0, x1, y0: y0 + this.promptLift, y1: y1 + this.promptLift };
    const lift = prompt ? liftClear(at, bubbles, 10) : 0;
    this.promptLift = damp(this.promptLift, lift, lift > this.promptLift ? 24 : 7, dt);

    this.promptTime += dt;
    this.promptArrow.y = 26 + Math.sin(this.promptTime * 4) * 6;
    if (prompt) {
      this.promptArrow.visible = prompt === 'in';
      this.promptNoGo.visible = prompt === 'no';
    }
    const p = this.promptPop.pop(prompt ? 1 : 0, dt);
    this.prompt.scale.set(Math.max(0, p) * this.promptScale);
    this.prompt.visible = p > 0.01;
  }

  /** Where the sign over the door is, by its edges (street px). */
  get promptBox(): Box {
    const { x, y } = this.prompt;
    const s = this.promptScale;
    const half = (MARK_H + 2) * s;
    return { x0: x - half, x1: x + half, y0: y + (26 - MARK_UP - MARK_H - 2) * s, y1: y + 26 * s };
  }

  private draw(o: number, lit: number): void {
    const g = this.g.clear();
    const p = this.panel.clear();
    const show = o >= 0.01 || lit >= 0.01;
    this.interior.visible = this.interiorMask.visible = show;
    if (!show) return;
    const w = DOOR_W_PX;
    const h = DOOR_H_PX;

    // Glass: as it looks from the street, clearing as we follow them in.
    const glassAlpha = lerp(this.glass, Math.min(this.glass, 0.3), lit);
    const glass = tinted(PALETTE.glass, this.tint);
    const doorColor = tinted(PALETTE.door, this.tint);
    // Window glass over whoever's inside, with the facade's reflection and mullion.
    const wx = this.winX0;
    const ww = this.winX1 - this.winX0;
    const wh = WIN_Y1 - WIN_Y0;
    p.rect(wx, WIN_Y0, ww, wh).fill({ color: glass, alpha: glassAlpha });
    drawGlazing(p, wx, ww, 0, this.tint);

    // The door swings inward on its hinge: it narrows (foreshortened), its far edge
    // reads a little shorter (perspective) and it darkens as it turns from the light.
    // Shut, it's pixel-identical to the facade's door, so nothing pops.
    const turn = smoothstep(o);
    const at = (u: number, v: number) => this.doorPoint(turn, u, v);
    const quad = (u0: number, v0: number, u1: number, v1: number) => [
      ...at(u0, v0),
      ...at(u1, v0),
      ...at(u1, v1),
      ...at(u0, v1),
    ];
    // Wood around the glass (four strips), so the glass itself can be see-through.
    const gu0 = DOOR_GLASS_INSET / w;
    const gu1 = 1 - DOOR_GLASS_INSET / w;
    const gv0 = (DOOR_GLASS_Y0 + h) / h;
    const gv1 = gv0 + DOOR_GLASS_H / h;
    const wood = shade(doorColor, 0.3 * turn);
    p.poly(quad(0, 0, 1, gv0)).fill(wood);
    p.poly(quad(0, gv1, 1, 1)).fill(wood);
    p.poly(quad(0, gv0, gu0, gv1)).fill(wood);
    p.poly(quad(gu1, gv0, 1, gv1)).fill(wood);
    p.poly(quad(gu0, gv0, gu1, gv1)).fill({
      color: shade(glass, 0.25 * turn),
      alpha: glassAlpha,
    });
    const [kx, ky] = at(HANDLE_U, HANDLE_V);
    p.ellipse(kx!, ky!, 6 * (1 - 0.6 * turn), 6).fill(tinted(PALETTE.hydrant, this.tint)); // handle

    // Light spilling out over the step and onto the sidewalk.
    g.poly([0, 0, w, 0, w + 40, 70, -40, 70]).fill({ color: LAMP, alpha: 0.18 * o });
  }

  /**
   * A point on the door panel (local px) at swing `turn` (0 shut .. 1 open, eased):
   * u across from the hinge (0) to the free edge (1), v down from the top (0) to the
   * bottom (1). The panel narrows as it swings in and its free edge sags (perspective).
   */
  private doorPoint(turn: number, u: number, v: number): [number, number] {
    const w = DOOR_W_PX;
    const h = DOOR_H_PX;
    const pw = w * (1 - 0.82 * turn);
    const sag = 16 * turn;
    const x0 = this.hingeLeft ? 0 : w;
    const dir = this.hingeLeft ? 1 : -1;
    return [x0 + dir * pw * u, -h + v * h + sag * u * (1 - v) - sag * 0.5 * u * v];
  }

  /** Where the handle is (local px) with the door swung `open` (0..1): her hand goes here. */
  handlePoint(open: number): { x: number; y: number } {
    const [x, y] = this.doorPoint(smoothstep(clamp01(open)), HANDLE_U, HANDLE_V);
    return { x, y };
  }
}

/** The handle, on the panel (see doorPoint): near the free edge, about waist high. */
const HANDLE_U = 1 - 18 / DOOR_W_PX;
const HANDLE_V = 0.52;
const LAMP = 0xffd9a0;
