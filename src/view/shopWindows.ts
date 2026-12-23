import { Container, Graphics, Rectangle, Sprite, Texture } from 'pixi.js';
import { hash2, Rng } from '@/core/Rng';
import { DOOR_INSET, DOOR_W, facadeLayout, GROUND_CHUNK_M, shopAt, streetProp } from '@/sim/street';
import { tinted } from './light';
import { PALETTE } from './palette';
import { GROUND_Y, PX_PER_M } from './projection';
import { drawShopInterior } from './shopInteriors';
import { floorGlow, softGlow } from './textures';

/**
 * The shops as seen from the street: what's inside, through the window and the door
 * glass, and the light they (and the street lamps) throw at night. The room is the very
 * one DoorView opens the door onto, so nothing changes as they go in.
 */

const M = PX_PER_M;

/** A storefront's openings (px above the street's ground line, negative up). */
export const DOOR_W_PX = DOOR_W * M;
export const DOOR_H_PX = 2.1 * M;
/** Shop window glass: 0.3 m to 1.95 m above the ground (low, so you can see a dog inside). */
export const WIN_Y0 = -1.95 * M;
export const WIN_Y1 = -0.3 * M;
/** The pane in the door: inset from its sides and top, and this tall. */
export const DOOR_GLASS_INSET = 18;
export const DOOR_GLASS_Y0 = -DOOR_H_PX + 22;
export const DOOR_GLASS_H = DOOR_H_PX * 0.42;

/** A shop's window and room (px), measured from its door's left edge. */
export function shopOpenings(
  seed: number,
  chunk: number,
): { doorLeft: boolean; doorX: number; winX0: number; winX1: number; x0: number; x1: number } {
  const l = facadeLayout(seed, chunk);
  const door = l.doorLeft ? DOOR_INSET : l.width - DOOR_INSET - DOOR_W;
  const winX0 = (l.windowX - door) * M;
  const winX1 = winX0 + l.windowW * M;
  return {
    doorLeft: l.doorLeft,
    doorX: door * M,
    winX0,
    winX1,
    // The room runs a little past both openings.
    x0: Math.min(0, winX0) - 20,
    x1: Math.max(DOOR_W_PX, winX1) + 20,
  };
}

/** Draws a shop's room (coordinates as in shopOpenings). */
export function drawShopRoom(g: Graphics, seed: number, chunk: number): void {
  const { x0, x1 } = shopOpenings(seed, chunk);
  drawShopInterior(g, shopAt(seed, chunk).kind, x0, x1, chunk, seed);
}

/** Renders `target` once into a texture covering `frame` (the app owns the renderer). */
export type Bake = (target: Container, frame: Rectangle, resolution?: number) => Texture;

/**
 * What's in each shop, behind its window and door glass. A room is hundreds of shapes, so
 * it's rendered once into a texture as its building comes up; two sprites show the parts
 * of it you can see.
 */
export function roomBuilder(seed: number, bake: Bake): (i: number) => Container {
  return (i) => {
    const o = shopOpenings(seed, i);
    const room = new Graphics();
    drawShopRoom(room, seed, i);
    const fx = Math.floor(o.x0);
    const fy = Math.floor(Math.min(WIN_Y0, DOOR_GLASS_Y0)) - 2;
    const baked = bake(room, new Rectangle(fx, fy, Math.ceil(o.x1) - fx, -fy));
    room.destroy();
    const c = new Container();
    const views: Texture[] = [];
    const show = (x: number, y: number, w: number, h: number) => {
      const view = new Texture({
        source: baked.source,
        frame: new Rectangle(x - fx, y - fy, w, h),
      });
      views.push(view);
      const s = new Sprite(view);
      s.position.set(o.doorX + x, GROUND_Y + y);
      c.addChild(s);
    };
    show(o.winX0, WIN_Y0, o.winX1 - o.winX0, WIN_Y1 - WIN_Y0);
    show(DOOR_GLASS_INSET, DOOR_GLASS_Y0, DOOR_W_PX - 2 * DOOR_GLASS_INSET, DOOR_GLASS_H);
    c.once('destroyed', () => {
      for (const v of views) v.destroy();
      baked.destroy(true);
    });
    return c;
  };
}

/** The glass itself (the scene sets the layer's alpha: clearer as it gets dark). */
export function glassBuilder(seed: number): (i: number) => Container {
  return (i) => {
    const o = shopOpenings(seed, i);
    const g = new Graphics();
    g.rect(o.doorX + o.winX0, GROUND_Y + WIN_Y0, o.winX1 - o.winX0, WIN_Y1 - WIN_Y0);
    g.rect(
      o.doorX + DOOR_GLASS_INSET,
      GROUND_Y + DOOR_GLASS_Y0,
      DOOR_W_PX - 2 * DOOR_GLASS_INSET,
      DOOR_GLASS_H,
    );
    g.fill(PALETTE.glass);
    return new Container({ children: [g] });
  };
}

/** Over the glass: the sky's reflection and the window's centre bar. */
export function glazingBuilder(seed: number): (i: number) => Container {
  return (i) => {
    const o = shopOpenings(seed, i);
    const g = new Graphics();
    drawGlazing(g, o.doorX + o.winX0, o.winX1 - o.winX0, GROUND_Y);
    return new Container({ children: [g] });
  };
}

/** `tint`: the street's light on it, where no layer does that (the open door's panel). */
export function drawGlazing(
  g: Graphics,
  x: number,
  w: number,
  base: number,
  tint = 0xffffff,
): void {
  const y0 = base + WIN_Y0;
  const y1 = base + WIN_Y1;
  g.poly([x + w * 0.2, y0, x + w * 0.36, y0, x + w * 0.16, y1, x, y1]).fill({
    color: tint,
    alpha: 0.12,
  });
  g.rect(x + w / 2 - 4, y0, 8, y1 - y0).fill(tinted(PALETTE.windowFrame, tint));
}

const WARM = 0xffab58;

/** Warm light from each shop's window and door, lying on the pavement (an additive layer). */
export function spillBuilder(seed: number): (i: number) => Container {
  return (i) => {
    const o = shopOpenings(seed, i);
    // (Brightest under the sill, fading out toward the curb.)
    const pool = (x0: number, x1: number, alpha: number) => {
      const s = new Sprite(floorGlow());
      s.anchor.set(0.5, 0);
      s.width = (x1 - x0) * 1.25;
      s.height = 165;
      s.position.set(o.doorX + (x0 + x1) / 2, GROUND_Y);
      s.tint = WARM;
      s.alpha = alpha;
      return s;
    };
    const c = new Container({
      children: [pool(o.winX0, o.winX1, 0.42), pool(0, DOOR_W_PX, 0.2)],
    });
    return c;
  };
}

/** Where a lamp's light is: the centre of its head (px above the ground line). */
const LAMP_HEAD_Y = 14 - 3.7 * M - 24;

/**
 * Street lamps lit (additive layers): `pools`, the light at their feet, goes under
 * everyone on the pavement; `heads`, the bright lamp and its halo, over everything.
 */
export function lampLightBuilder(
  seed: number,
  part: 'pools' | 'heads',
): (i: number, rng: Rng) => Container {
  return (i, rng) => {
    const c = new Container();
    const prop = streetProp(seed, i, rng); // (the chunk's stream, as the ground's)
    if (prop?.kind !== 'lamp') return c;
    const x = (prop.x - i * GROUND_CHUNK_M) * M;
    const glow = (y: number, w: number, h: number, alpha: number) => {
      const s = new Sprite(softGlow());
      s.anchor.set(0.5);
      s.width = w;
      s.height = h;
      s.position.set(x, GROUND_Y + y);
      s.tint = WARM;
      s.alpha = alpha;
      c.addChild(s);
    };
    if (part === 'pools') {
      glow(86, 620, 172, 0.32);
    } else {
      glow(LAMP_HEAD_Y, 460, 460, 0.5);
      glow(LAMP_HEAD_Y, 130, 130, 0.9);
    }
    return c;
  };
}

/** The windows upstairs, on a two-storey shop: across its width, and px above the ground. */
export const UPSTAIRS_AT = [0.22, 0.62] as const;
export const UPSTAIRS_Y = -4.9 * M;
export const UPSTAIRS_W = 0.9 * M;
export const UPSTAIRS_H = 1.2 * M;
export const TWO_STOREY_CHANCE = 0.35;

/**
 * Somebody's home upstairs: lamplight and drawn curtains in some of the windows. Give it
 * the facade layer's own seed: whether there's an upstairs is that stream's first roll.
 */
export function upstairsBuilder(seed: number): (i: number, rng: Rng) => Container {
  return (i, rng) => {
    const c = new Container();
    if (!rng.chance(TWO_STOREY_CHANCE)) return c;
    const g = new Graphics();
    const home = new Rng(hash2(seed ^ 0x40e, i));
    for (const at of UPSTAIRS_AT) {
      if (!home.chance(0.65)) continue;
      const x = facadeLayout(seed, i).width * M * at;
      const y = GROUND_Y + UPSTAIRS_Y;
      g.rect(x, y, UPSTAIRS_W, UPSTAIRS_H).fill(0xf6c987);
      const open = home.range(0.16, 0.34) * UPSTAIRS_W;
      for (const cx of [x, x + UPSTAIRS_W - open])
        g.rect(cx, y, open, UPSTAIRS_H).fill({ color: 0xc98f5a, alpha: 0.75 });
      g.rect(x + UPSTAIRS_W / 2 - 3, y, 6, UPSTAIRS_H).fill({ color: 0x8a6a4a, alpha: 0.8 });
    }
    c.addChild(g);
    return c;
  };
}
