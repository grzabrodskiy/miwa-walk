import { Container, Graphics } from 'pixi.js';
import type { FriendId } from '@/sim/Friend';
import { type Breed, NpcDog } from '@/sim/NpcDog';
import { CatView } from '../CatView';
import { palView } from '../finds/FriendView';
import { KittenBox } from '../finds/KittenBox';
import { NpcDogView } from '../NpcDogView';
import { BUBBLE } from '../palette';
import { type Look, lookOf } from '../people/cast';
import { drawHead, Turned } from '../people/face';
import type { FriendKey } from './everybody';

/** A backdrop each, so the page looks like a page of portraits. Nothing red (see palette.ts). */
const BACKS = [0x9fc0c4, 0xc9c08f, 0xa9b9d6, 0xb4cba0, 0xc5b0cf, 0xd9c7a4] as const;
const UNMET = 0x39454b;
const SHADE = 0x171d20;

/**
 * Somebody's portrait, `size` px square, centred on (0, 0). Not met yet: just their shape.
 * (Drawn once, by the same art as on the street: they look like themselves.)
 */
export function portrait(key: FriendKey, size: number, met: boolean): Container {
  const c = new Container();
  const h = size / 2;
  const r = size * 0.14;
  const n = [...key].reduce((sum, ch) => sum + ch.charCodeAt(0), 0);
  const back = new Graphics()
    .roundRect(-h, -h, size, size, r)
    .fill(met ? BACKS[n % BACKS.length]! : UNMET);
  const mask = new Graphics().roundRect(-h, -h, size, size, r).fill(0xffffff);
  const [kind, id = ''] = key.split(':');
  const person = kind === 'keeper' || kind === 'local' || kind === 'walker';
  const art = person ? bust(lookOf(key)) : animal(kind!, id);
  const holder = new Container();
  holder.addChild(art);
  // (Nothing to say, for a picture.)
  for (const said of holder.getChildrenByLabel(BUBBLE, true)) said.visible = false;
  const b = holder.getLocalBounds();
  if (person) {
    // (Every face the same size, however much hat there is.)
    const k = size / 118;
    holder.scale.set(k);
    holder.position.set(0, h - 50 * k);
  } else {
    const k = Math.min((size * 0.84) / b.width, (size * 0.84) / b.height);
    holder.scale.set(k);
    holder.position.set(-(b.x + b.width / 2) * k, -(b.y + b.height / 2) * k);
  }
  if (!met) holder.tint = SHADE;
  holder.mask = mask;
  c.addChild(back, holder, mask);
  return c;
}

/** Head and shoulders, face on; the middle of the face is at (0, 0). */
function bust(look: Look): Graphics {
  const g = new Graphics();
  const w = 34 * look.build + 8;
  g.roundRect(-8, 20, 16, 24, 6)
    .fill(look.skin)
    .roundRect(-w, 37, w * 2, 60, 20)
    .fill(look.over?.color ?? look.top)
    .poly([-13, 36, 13, 36, 0, 54])
    .fill(look.over ? look.top : look.skin);
  drawHead(g, look, new Turned(1, 0), 0, { blink: false, joy: 0.5, hatLift: 0, petHop: 0 });
  return g;
}

function animal(kind: string, id: string): Container {
  if (kind === 'pal') return palView(id as FriendId);
  if (kind === 'dog') {
    const view = new NpcDogView(new NpcDog(0, 0, 'friendly', id as Breed), { free: true });
    for (let i = 0; i < 30; i++) view.update(9, false, 1 / 30);
    return view.root;
  }
  if (kind === 'cat') return new CatView(Number(id)).root;
  if (kind === 'mame') return new CatView(0, false, 0).root;
  const box = new KittenBox();
  for (let i = 0; i < 40; i++) box.update(1, true, false, 1 / 30);
  return box.root;
}
