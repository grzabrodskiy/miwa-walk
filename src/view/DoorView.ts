import { Container, Graphics, Text, type PointData } from 'pixi.js';
import { clamp01, lerp, smoothstep } from '@/core/math';
import { Spring } from '@/core/Spring';
import { DOOR_INSET, DOOR_W, facadeLayout, shopAt } from '@/sim/street';
import { PALETTE, shade, UI_FONT, UI_FONT_SCALE } from './palette';
import { GROUND_Y, PX_PER_M } from './projection';
import { drawShopInterior } from './shopInteriors';

/** Door geometry (px), matching the facade art in streetGraybox.ts. */
export const DOOR_W_PX = DOOR_W * PX_PER_M;
export const DOOR_H_PX = 2.1 * PX_PER_M;
/** Slack around the door for a tap (design px): doors are narrow for a thumb. */
const DOOR_TAP_MARGIN_PX = 30;
/** Shop window glass, matching streetGraybox.ts: 0.3 m to 1.95 m above the ground. */
const WIN_Y0 = -1.95 * PX_PER_M;
const WIN_Y1 = -0.3 * PX_PER_M;

/**
 * The shop on an errand: the door swings open onto a warm interior and spills
 * light on the step; once they're in, the shop lights show through the door glass
 * and the shop window. Whoever is inside is clipped to those openings (the wall
 * hides the rest) and drawn *behind* the door panel and window glass (`panel`,
 * which goes in the actors container below everyone on the street). Also shows
 * the "Enter" prompt over a door she's standing at.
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
  private readonly promptBg = new Graphics();
  /** Bigger on phones, where the world is drawn small (set by the scene). */
  promptScale = 1;
  private readonly promptText = new Text({
    text: '',
    style: {
      fontFamily: UI_FONT,
      fontWeight: '600',
      fontSize: 24 * UI_FONT_SCALE,
      fill: PALETTE.ui.text,
    },
  });
  private readonly promptPop = new Spring(0, 260, 18);
  /** Hinge on the side away from the handle (the art puts the handle on the far side). */
  private hingeLeft = true;
  private chunk = Number.NaN;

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
    this.promptText.anchor.set(0.5);
    this.prompt.addChild(this.promptBg, this.promptText);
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
      const l = facadeLayout(seed, chunk);
      this.hingeLeft = l.doorLeft;
      const doorLocal = l.doorLeft ? DOOR_INSET : l.width - DOOR_INSET - DOOR_W;
      this.winX0 = (l.windowX - doorLocal) * PX_PER_M;
      this.winX1 = this.winX0 + l.windowW * PX_PER_M;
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
      const x0 = Math.min(0, this.winX0) - 20;
      const x1 = Math.max(DOOR_W_PX, this.winX1) + 20;
      drawShopInterior(this.interior.clear(), shopAt(seed, chunk).kind, x0, x1, chunk, seed);
    }
    this.root.position.set(screenX, GROUND_Y);
    this.panel.position.set(screenX, GROUND_Y);
    this.prompt.position.set(screenX + DOOR_W_PX / 2, GROUND_Y - DOOR_H_PX - 46);
  }

  /**
   * Whether a screen point is on the door (with a finger's worth of margin) or its
   * "Enter" sign. Only meaningful while the sign is up (a door you can enter).
   */
  hit(global: PointData): boolean {
    const p = this.root.toLocal(global);
    const m = DOOR_TAP_MARGIN_PX;
    if (p.x >= -m && p.x <= DOOR_W_PX + m && p.y >= -DOOR_H_PX - m && p.y <= m) return true;
    return this.prompt.getBounds().containsPoint(global.x, global.y);
  }

  /** Which side of the door the handle is on (screen: -1 left, 1 right). */
  get handleSide(): -1 | 1 {
    return this.hingeLeft ? 1 : -1;
  }

  /**
   * `open`: door swing 0 (shut) .. 1 (open); `lit`: shop lights showing through the
   * glass (0..1); `promptLabel`: show "Enter …" or null.
   */
  update(open: number, lit: number, promptLabel: string | null, dt: number): void {
    this.draw(clamp01(open), clamp01(lit));

    if (promptLabel && this.promptText.text !== promptLabel) {
      this.promptText.text = promptLabel;
      const w = this.promptText.width + 30;
      this.promptBg
        .clear()
        .roundRect(-w / 2, -22, w, 44, 18)
        .fill({ color: PALETTE.ui.panel, alpha: 0.9 })
        .poly([-8, 20, 8, 20, 0, 32])
        .fill({ color: PALETTE.ui.panel, alpha: 0.9 });
    }
    const p = this.promptPop.update(promptLabel ? 1 : 0, dt);
    this.prompt.scale.set(Math.max(0, p) * this.promptScale);
    this.prompt.visible = p > 0.01;
  }

  private draw(o: number, lit: number): void {
    const g = this.g.clear();
    const p = this.panel.clear();
    const show = o >= 0.01 || lit >= 0.01;
    this.interior.visible = this.interiorMask.visible = show;
    if (!show) return;
    const w = DOOR_W_PX;
    const h = DOOR_H_PX;

    // Glass: opaque as the facade paints it when the shop is dark, see-through lit.
    const glassAlpha = lerp(1, 0.3, lit);
    // Window glass over whoever's inside, with the facade's reflection and mullion.
    const wx = this.winX0;
    const ww = this.winX1 - this.winX0;
    const wh = WIN_Y1 - WIN_Y0;
    p.rect(wx, WIN_Y0, ww, wh).fill({ color: PALETTE.glass, alpha: glassAlpha });
    p.poly([
      wx + ww * 0.2,
      WIN_Y0,
      wx + ww * 0.36,
      WIN_Y0,
      wx + ww * 0.16,
      WIN_Y1,
      wx,
      WIN_Y1,
    ]).fill({
      color: 0xffffff,
      alpha: 0.12,
    });
    p.rect(wx + ww / 2 - 4, WIN_Y0, 8, wh).fill(PALETTE.windowFrame);

    // The door swings inward on its hinge: it narrows (foreshortened), its far edge
    // reads a little shorter (perspective) and it darkens as it turns from the light.
    // Shut and dark, it's pixel-identical to the facade's door, so nothing pops.
    const turn = smoothstep(o);
    const at = (u: number, v: number) => this.doorPoint(turn, u, v);
    const quad = (u0: number, v0: number, u1: number, v1: number) => [
      ...at(u0, v0),
      ...at(u1, v0),
      ...at(u1, v1),
      ...at(u0, v1),
    ];
    // Wood around the glass (four strips), so the glass itself can be see-through.
    const gu0 = 18 / w;
    const gu1 = 1 - 18 / w;
    const gv0 = 22 / h;
    const gv1 = gv0 + 0.42;
    const wood = shade(PALETTE.door, 0.3 * turn);
    p.poly(quad(0, 0, 1, gv0)).fill(wood);
    p.poly(quad(0, gv1, 1, 1)).fill(wood);
    p.poly(quad(0, gv0, gu0, gv1)).fill(wood);
    p.poly(quad(gu1, gv0, 1, gv1)).fill(wood);
    p.poly(quad(gu0, gv0, gu1, gv1)).fill({
      color: shade(PALETTE.glass, 0.25 * turn),
      alpha: glassAlpha,
    });
    const [kx, ky] = at(HANDLE_U, HANDLE_V);
    p.ellipse(kx!, ky!, 6 * (1 - 0.6 * turn), 6).fill(PALETTE.hydrant); // handle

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
