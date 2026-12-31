import {
  Container,
  Graphics,
  ImageSource,
  Rectangle,
  Text,
  Texture,
  type FederatedPointerEvent,
} from 'pixi.js';
import type { Album } from '@/app/album';
import type { FriendsBook } from '@/app/friendsBook';
import { damp } from '@/core/math';
import { aboutFriend, FRIEND_PAGES, type FriendKey, type FriendPage } from './friends/everybody';
import { portrait } from './friends/portrait';
import { PALETTE, UI_FONT, UI_FONT_SCALE } from './palette';
import { about, ALBUM_KINDS, ALBUM_PAGES, type AlbumKind, type AlbumPage } from './photos/pages';
import { emptySlot, polaroid, polaroidHeight } from './photos/polaroid';

const U = PALETTE.ui;
const PICK = 0x8fc6a8;
/** Every page: photos first, then everybody she's met. */
const PAGES: readonly (AlbumPage | FriendPage)[] = [...ALBUM_PAGES, ...FRIEND_PAGES];

/** Columns, a slot's width, spacing, the first row's centre, and the hints' size. */
interface Slots {
  cols: number;
  slotW: number;
  dx: number;
  dy: number;
  top: number;
  hint: number;
}

interface Layout {
  panelW: number;
  panelH: number;
  titleSize: number;
  /** The slots on each page. */
  slots: readonly Slots[];
  /** …and on the friends' pages: across, a portrait's size, spacing, the first row's centre, the names. */
  people: readonly {
    cols: number;
    size: number;
    dx: number;
    dy: number;
    top: number;
    name: number;
  }[];
  btn: { w: number; h: number; size: number };
  /** The pages' names along the bottom, and Back. */
  tab: { w: number; gap: number; size: number };
  /** One photo, big. */
  big: { w: number; y: number };
  note: number;
}

/** Desktop and tablets: the options screen's panel, four across (the endings, three). */
const COLUMN: Layout = {
  panelW: 1060,
  panelH: 890,
  titleSize: 46,
  slots: [
    { cols: 4, slotW: 226, dx: 246, dy: 222, top: 216, hint: 19 },
    { cols: 3, slotW: 236, dx: 310, dy: 222, top: 216, hint: 20 },
  ],
  people: [
    { cols: 9, size: 92, dx: 112, dy: 150, top: 200, name: 16 },
    { cols: 8, size: 112, dx: 126, dy: 190, top: 224, name: 18 },
  ],
  btn: { w: 240, h: 64, size: 25 },
  tab: { w: 188, gap: 10, size: 20 },
  big: { w: 690, y: 388 },
  note: 19,
};
/** Phones in landscape: six across, thumb-sized buttons. */
const WIDE: Layout = {
  panelW: 2000,
  panelH: 1000,
  titleSize: 76,
  slots: [
    { cols: 6, slotW: 300, dx: 318, dy: 306, top: 306, hint: 28 },
    { cols: 5, slotW: 316, dx: 366, dy: 312, top: 312, hint: 28 },
  ],
  people: [
    { cols: 11, size: 142, dx: 176, dy: 214, top: 270, name: 24 },
    { cols: 8, size: 146, dx: 236, dy: 214, top: 270, name: 28 },
  ],
  btn: { w: 380, h: 112, size: 42 },
  tab: { w: 364, gap: 18, size: 36 },
  big: { w: 860, y: 430 },
  note: 28,
};

const label = (text: string, size: number, color: number = U.text, weight = '600') =>
  new Text({
    text,
    style: {
      fontFamily: UI_FONT,
      fontSize: size * UI_FONT_SCALE,
      fontWeight: weight as '600',
      fill: color,
    },
  });

/** How the app shares a photo: `label` for the button, and whether it worked out. */
export interface PhotoSharer {
  label: string;
  share: (card: Container, kind: AlbumKind) => Promise<string | null>;
}

/**
 * Miwa's album: a slot for each kind of moment, filled as you catch them (empty ones say
 * how), a page for the endings, and one photo at a time up close, to share. Over the options screen or the end
 * card; it owns the keyboard while it's open.
 */
export class AlbumPanel {
  readonly root = new Container();
  onTick: (() => void) | null = null;
  onClosed: (() => void) | null = null;
  sharer: PhotoSharer | null = null;

  private readonly dim = new Graphics();
  private readonly panel = new Container();
  private L: Layout = COLUMN;
  private touch = false;
  private size = { width: 1920, height: 1080 };
  private baseScale = 1;
  private shown = 0;
  private open_ = false;
  /** The photo up close (null: all the slots). */
  private at: AlbumKind | null = null;
  /** Somebody up close. */
  private who: FriendKey | null = null;
  /** The page it's open at (PAGES). */
  private pageAt = 0;
  /** Opened straight on a photo (from the end card): Back goes back there. */
  private direct = false;
  /** Slot picked with the arrow keys (-1: none yet). */
  private cursor = -1;
  private readonly textures = new Map<AlbumKind, Texture>();
  private status: Text | null = null;
  private generation = 0;
  private readonly keys = (e: KeyboardEvent) => this.onKey(e);

  constructor(
    private readonly album: Album,
    private readonly friends: FriendsBook,
  ) {
    this.root.visible = false;
    this.root.eventMode = 'static';
    this.root.on('pointerdown', (e: FederatedPointerEvent) => e.stopPropagation());
    this.root.addChild(this.dim, this.panel);
  }

  private get page(): AlbumPage {
    return ALBUM_PAGES[this.pageAt]!;
  }
  /** The friends' page it's open at, if it's one of those. */
  private get people(): FriendPage | null {
    return FRIEND_PAGES[this.pageAt - ALBUM_PAGES.length] ?? null;
  }
  private get slots(): Slots {
    return this.L.slots[this.pageAt]!;
  }

  get isOpen(): boolean {
    return this.open_;
  }

  open(kind: AlbumKind | null = null): void {
    if (this.open_) return;
    this.open_ = true;
    this.direct = kind !== null;
    this.at = kind;
    this.who = null;
    if (kind) this.pageAt = ALBUM_PAGES.findIndex((p) => p.kinds.includes(kind));
    this.cursor = -1;
    this.root.visible = true;
    this.root.eventMode = 'static';
    window.addEventListener('keydown', this.keys, true);
    this.build();
    void this.load(++this.generation);
  }

  /** Straight to everybody she's met. */
  openFriends(): void {
    if (!this.open_) this.pageAt = ALBUM_PAGES.length;
    this.open();
  }

  close(): void {
    if (!this.open_) return;
    this.open_ = false;
    this.root.eventMode = 'none';
    window.removeEventListener('keydown', this.keys, true);
    this.onClosed?.();
  }

  update(dt: number): void {
    if (!this.root.visible) return;
    this.shown = damp(this.shown, this.open_ ? 1 : 0, 14, dt);
    this.root.alpha = this.shown;
    this.panel.scale.set(this.baseScale * (0.96 + 0.04 * this.shown));
    if (!this.open_ && this.shown < 0.01) {
      this.root.visible = false;
      this.generation++;
      this.clear();
      for (const t of this.textures.values()) t.destroy(true);
      this.textures.clear();
    }
  }

  setTouch(touch: boolean): void {
    this.touch = touch;
  }

  resize(width: number, height: number): void {
    this.size = { width, height };
    this.dim.clear().rect(0, 0, width, height).fill({ color: 0x0e1214, alpha: 0.72 });
    this.root.hitArea = new Rectangle(0, 0, width, height);
    const L = this.touch && width / height >= 1.6 ? WIDE : COLUMN;
    const changed = L !== this.L;
    this.L = L;
    this.baseScale = Math.min(1, (height - 32) / L.panelH, (width - 40) / L.panelW);
    this.panel.scale.set(this.baseScale);
    this.panel.pivot.set(0, L.panelH / 2);
    this.panel.position.set(width / 2, height / 2);
    if (changed && this.open_) this.build();
  }

  /** The pictures come in from their data URLs (a moment later), then fill their slots. */
  private async load(generation: number): Promise<void> {
    await Promise.all(
      ALBUM_KINDS.map(async (kind) => {
        const entry = this.album.get(kind);
        if (!entry) return;
        const img = new Image();
        img.src = entry.img;
        try {
          await img.decode();
        } catch {
          return; // (damaged: its print stays blank)
        }
        if (generation !== this.generation) return;
        this.textures.get(kind)?.destroy(true);
        this.textures.set(
          kind,
          new Texture({ source: new ImageSource({ resource: img, autoGenerateMipmaps: true }) }),
        );
      }),
    );
    if (generation === this.generation && this.open_) this.build();
  }

  private clear(): void {
    for (const c of this.panel.removeChildren()) c.destroy({ children: true });
    this.status = null;
  }

  private build(): void {
    const { L } = this;
    this.clear();
    this.panel.addChild(
      new Graphics()
        .roundRect(-L.panelW / 2, 0, L.panelW, L.panelH, 32)
        .fill({ color: U.panel, alpha: 0.98 })
        .roundRect(-L.panelW / 2, 0, L.panelW, L.panelH, 32)
        .stroke({ width: 2, color: U.textDim, alpha: 0.18 }),
    );
    if (this.who) this.buildFriend(this.who);
    else if (this.people) this.buildPeople(this.people);
    else if (this.at) this.buildOne(this.at);
    else this.buildSlots();
  }

  private buildSlots(): void {
    const { L, album, page, slots: S } = this;
    this.heading(page, album.countOf(page.kinds), page.kinds.length);
    const h = polaroidHeight(S.slotW);
    page.kinds.forEach((kind, i) => {
      const has = album.has(kind);
      const slot = has
        ? polaroid({
            w: S.slotW,
            texture: this.textures.get(kind) ?? null,
            caption: about(kind).title,
          })
        : emptySlot(S.slotW, about(kind).hint, S.hint);
      slot.position.set(
        ((i % S.cols) - (S.cols - 1) / 2) * S.dx,
        S.top + Math.floor(i / S.cols) * S.dy,
      );
      if (has) {
        slot.rotation = (((i * 37) % 7) - 3) * 0.007; // (stuck in by hand)
        slot.eventMode = 'static';
        slot.cursor = 'pointer';
        slot.on('pointertap', () => this.show(kind));
      }
      if (i === this.cursor)
        slot.addChild(
          new Graphics()
            .roundRect(-S.slotW / 2 - 5, -h / 2 - 5, S.slotW + 10, h + 10, 8)
            .stroke({ width: 4, color: PICK }),
        );
      this.panel.addChild(slot);
    });
    const y = this.tabs();
    if (!album.kept) {
      const n = label(
        'This browser isn’t saving photos: they’ll last until you close the page.',
        L.note - 2,
        U.strength,
        '500',
      );
      n.anchor.set(0.5, 1);
      n.position.set(0, y - L.btn.h / 2 - 8);
      this.panel.addChild(n);
    }
  }

  private heading(page: { name: string; full: string }, got: number, of: number): void {
    const { L } = this;
    const title = label('Miwa’s album', L.titleSize);
    title.anchor.set(0.5, 0);
    title.position.set(0, L.titleSize * 0.5);
    const full = got === of;
    const count = label(
      full ? page.full : `${page.name}: ${got} of ${of}`,
      L.note + 2,
      full ? PICK : U.textDim,
      '500',
    );
    count.anchor.set(0.5, 0);
    count.position.set(0, L.titleSize * 0.5 + title.height + 2);
    this.panel.addChild(title, count);
  }

  /** The pages' names along the bottom (the one it's open at lit), and Back. Returns how high up. */
  private tabs(): number {
    const { L } = this;
    const { w, gap, size } = L.tab;
    const y = L.panelH - L.btn.h / 2 - 28;
    const x0 = (-PAGES.length / 2) * (w + gap);
    PAGES.forEach((p, i) => {
      const x = x0 + i * (w + gap);
      const shape = { w, h: L.btn.h, size };
      const b = this.button(p.name, x, y, false, () => this.flip(i), shape);
      if (i === this.pageAt)
        b.addChild(
          new Graphics()
            .roundRect(-w / 2, -L.btn.h / 2, w, L.btn.h, L.btn.h / 2)
            .stroke({ width: 3, color: PICK }),
        );
      this.panel.addChild(b);
    });
    const back = { w, h: L.btn.h, size };
    this.panel.addChild(
      this.button('Back', x0 + PAGES.length * (w + gap), y, true, () => this.close(), back),
    );
    return y;
  }

  /** Everybody on the page: their portraits, or just the shape of whoever's still to meet. */
  private buildPeople(page: FriendPage): void {
    const P = this.L.people[FRIEND_PAGES.indexOf(page)]!;
    this.heading(page, this.friends.countOf(page.keys), page.keys.length);
    page.keys.forEach((key, i) => {
      const met = this.friends.get(key) !== null;
      const slot = new Container();
      const row = Math.floor(i / P.cols);
      // (The last row's in the middle, if it's short.)
      const across = Math.min(P.cols, page.keys.length - row * P.cols);
      slot.position.set(((i % P.cols) - (across - 1) / 2) * P.dx, P.top + row * P.dy);
      const name = label(
        met ? aboutFriend(key).name : '?',
        P.name,
        met ? U.text : U.textDim,
        '500',
      );
      name.anchor.set(0.5, 0);
      name.y = P.size / 2 + 5;
      if (name.width > P.dx - 6) name.scale.set((P.dx - 6) / name.width);
      slot.addChild(portrait(key, P.size, met), name);
      if (i === this.cursor)
        slot.addChild(
          new Graphics()
            .roundRect(-P.size / 2 - 5, -P.size / 2 - 5, P.size + 10, P.size + 10, P.size * 0.18)
            .stroke({ width: 4, color: PICK }),
        );
      slot.eventMode = 'static';
      slot.cursor = 'pointer';
      slot.on('pointertap', () => this.showFriend(key));
      this.panel.addChild(slot);
    });
    this.tabs();
  }

  /** Somebody up close: who they are, or where to look. */
  private buildFriend(key: FriendKey): void {
    const { L } = this;
    const met = this.friends.get(key);
    const { name, line, hint } = aboutFriend(key);
    const size = L.big.w * 0.6;
    const top = L.panelH * 0.09;
    const face = portrait(key, size, met !== null);
    face.position.set(0, top + size / 2);
    this.panel.addChild(face);
    let y = top + size + L.note * 1.1;
    const write = (text: string, big: number, color: number, weight = '500') => {
      const t = label(text, big, color, weight);
      t.style.wordWrap = true;
      t.style.wordWrapWidth = L.panelW * 0.8;
      t.style.align = 'center';
      t.anchor.set(0.5, 0);
      t.position.set(0, y);
      y += t.height + L.note * 0.5;
      this.panel.addChild(t);
    };
    write(met ? name : 'Not met yet', L.titleSize * 0.8, U.text, '600');
    write(met ? line : hint, L.note * 1.3, met ? U.text : U.textDim);
    if (met) {
      const day = niceDay(met.first);
      const walks = met.walks === 1 ? 'Met on one walk' : `Met on ${met.walks} walks`;
      write(day ? `${walks}, first on ${day}` : walks, L.note, U.textDim);
    }
    this.arrows(top + size / 2, size / 2, (d) => this.turnFriend(d));
    this.panel.addChild(
      this.button('Back', 0, L.panelH - L.btn.h / 2 - 28, true, () => this.backToAll()),
    );
  }

  private showFriend(key: FriendKey): void {
    this.onTick?.();
    this.who = key;
    this.cursor = this.people?.keys.indexOf(key) ?? -1;
    this.build();
  }

  private turnFriend(d: -1 | 1): void {
    const keys = this.people?.keys;
    if (keys && this.who)
      this.showFriend(keys[(keys.indexOf(this.who) + d + keys.length) % keys.length]!);
  }

  private backToAll(): void {
    this.onTick?.();
    this.who = null;
    this.build();
  }

  /** ◀ and ▶ either side of something `half` wide. */
  private arrows(y: number, half: number, turn: (d: -1 | 1) => void): void {
    const r = this.L.btn.h * 0.5;
    for (const d of [-1, 1] as const) {
      const b = new Container();
      b.addChild(
        new Graphics()
          .circle(0, 0, r)
          .fill(U.buttonHi)
          .moveTo(-d * r * 0.18, -r * 0.36)
          .lineTo(d * r * 0.2, 0)
          .lineTo(-d * r * 0.18, r * 0.36)
          .stroke({ width: r * 0.14, color: U.text, cap: 'round', join: 'round' }),
      );
      b.position.set(d * (half + r + 34), y);
      b.eventMode = 'static';
      b.cursor = 'pointer';
      b.on('pointertap', () => turn(d));
      this.panel.addChild(b);
    }
  }

  private buildOne(kind: AlbumKind): void {
    const { L } = this;
    const card = this.print(kind, L.big.w);
    card.position.set(0, L.big.y);
    card.rotation = -0.012;
    this.panel.addChild(card);
    const all = this.filled();
    if (all.length > 1 && !this.direct) this.arrows(L.big.y, L.big.w / 2, (d) => this.turn(d));
    const y = L.panelH - L.btn.h / 2 - 28;
    const gap = L.btn.w / 2 + 14;
    const { sharer } = this;
    this.panel.addChild(
      this.button('Back', sharer ? -gap : 0, y, !sharer, () => this.back()),
      ...(sharer
        ? [this.button(sharer.label, gap, y, true, () => void this.share(kind, sharer))]
        : []),
    );
    this.status = label('', L.note, U.textDim, '500');
    this.status.anchor.set(0.5, 1);
    this.status.position.set(0, y - L.btn.h / 2 - 8);
    this.panel.addChild(this.status);
  }

  /** The photo as a print, with its title and date. */
  private print(kind: AlbumKind, w: number): Container {
    return polaroid({
      w,
      texture: this.textures.get(kind) ?? null,
      caption: about(kind).title,
      note: niceDay(this.album.get(kind)?.day ?? ''),
      captionSize: w * 0.068,
    });
  }

  private async share(kind: AlbumKind, sharer: PhotoSharer): Promise<void> {
    if (!this.textures.has(kind)) return; // (still loading)
    this.onTick?.();
    const card = this.print(kind, 900);
    const message = await sharer.share(card, kind);
    card.destroy({ children: true });
    if (message && this.status && !this.status.destroyed) this.status.text = message;
  }

  private filled(): AlbumKind[] {
    return this.page.kinds.filter((k) => this.album.has(k));
  }

  private show(kind: AlbumKind): void {
    this.onTick?.();
    this.at = kind;
    this.cursor = this.page.kinds.indexOf(kind);
    this.build();
  }

  /** To another page (the next one, unless it's said which). */
  private flip(to = (this.pageAt + 1) % PAGES.length): void {
    if (to === this.pageAt) return;
    this.onTick?.();
    this.pageAt = to;
    this.cursor = -1;
    this.build();
  }

  private turn(d: -1 | 1): void {
    const all = this.filled();
    if (!this.at || all.length < 2 || this.direct) return;
    this.show(all[(all.indexOf(this.at) + d + all.length) % all.length]!);
  }

  private back(): void {
    if (this.direct) {
      this.onTick?.();
      this.close();
      return;
    }
    this.onTick?.();
    this.at = null;
    this.build();
  }

  private button(
    name: string,
    x: number,
    y: number,
    main: boolean,
    run: () => void,
    { w, h, size } = this.L.btn,
  ): Container {
    const c = new Container();
    const t = label(name, size, main ? U.panel : U.text);
    t.anchor.set(0.5);
    if (t.width > w - 40) t.scale.set((w - 40) / t.width);
    c.addChild(
      new Graphics().roundRect(-w / 2, -h / 2, w, h, h / 2).fill(main ? U.strength : U.buttonHi),
      t,
    );
    c.position.set(x, y);
    c.eventMode = 'static';
    c.cursor = 'pointer';
    c.on('pointertap', run);
    return c;
  }

  private onKey(e: KeyboardEvent): void {
    e.stopPropagation();
    e.preventDefault();
    if (e.repeat) return;
    if (this.who) {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.turnFriend(-1);
      else if (e.code === 'ArrowRight' || e.code === 'KeyD') this.turnFriend(1);
      else if (['Escape', 'Backspace', 'Space', 'Enter', 'KeyO'].includes(e.code)) this.backToAll();
      return;
    }
    const keys = this.people?.keys;
    if (this.at) {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.turn(-1);
      else if (e.code === 'ArrowRight' || e.code === 'KeyD') this.turn(1);
      else if (e.code === 'Enter' && this.sharer) void this.share(this.at, this.sharer);
      else if (['Escape', 'Backspace', 'Space', 'KeyO'].includes(e.code)) this.back();
      return;
    }
    const { people: P } = this.L;
    const cols = keys ? P[this.pageAt - ALBUM_PAGES.length]!.cols : this.slots.cols;
    const step: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -cols,
      ArrowDown: cols,
    };
    const d = step[e.code];
    if (e.code === 'Tab') this.flip();
    else if (d !== undefined) {
      const next = this.cursor < 0 ? 0 : this.cursor + d;
      if (next >= 0 && next < (keys ?? this.page.kinds).length) {
        this.cursor = next;
        this.build();
      }
    } else if (e.code === 'Enter' || e.code === 'Space') {
      const kind = keys ? undefined : this.page.kinds[this.cursor];
      const friend = keys?.[this.cursor];
      if (friend) this.showFriend(friend);
      else if (kind && this.album.has(kind)) this.show(kind);
      else if (this.cursor < 0) this.close();
    } else if (e.code === 'Escape' || e.code === 'Backspace' || e.code === 'KeyO') this.close();
  }
}

/** "2026-12-23" → "23 Dec 2026", in the player's own language. */
function niceDay(day: string): string {
  const [y, m, d] = day.split('-').map(Number);
  if (!y || !m || !d) return '';
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}
