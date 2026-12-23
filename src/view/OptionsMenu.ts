import { Container, Graphics, Point, Rectangle, Text, type FederatedPointerEvent } from 'pixi.js';
import { damp } from '@/core/math';
import { Rng } from '@/core/Rng';
import { OWNER_IDS, type OwnerId } from '@/scenes/voices';
import { Owner } from '@/sim/Owner';
import { Shiba } from '@/sim/Shiba';
import { DURATIONS, type Duration } from '@/sim/tuning';
import { AboutPanel } from './AboutPanel';
import { OwnerView } from './OwnerView';
import { PALETTE, UI_FONT, UI_FONT_SCALE, shade } from './palette';
import { ShibaView, type ShibaScript } from './ShibaView';

const U = PALETTE.ui;
const PICK = 0x8fc6a8; // (the HUD's "done" green: the chosen card and duration)

export interface MenuChoice {
  owner: OwnerId;
  duration: Duration;
}
/** What the player asked for: start / resume the walk, or a new walk with this duration. */
export type MenuAction = 'start' | 'resume' | 'newWalk';

const DURATION_NAMES: Record<Duration, string> = { short: 'Short', normal: 'Normal', long: 'Long' };

/** Card size (its own units: a card is scaled as a whole by the layout). */
const CARD_W = 400;
const CARD_H = 370;
/** On a card: where the owner and Miwa stand (card units), the ground, and their scale. */
const CARD_OWNER_X = 128;
const CARD_MIWA_X = 296;
const CARD_GROUND = CARD_H - 34;
const CARD_FIG_SCALE = 0.74;
/**
 * Miwa beside each of them: sitting, turned three-quarters toward them and looking up.
 * With her: tail going, ears up. With him: sitting tall and attentive, a calmer wag.
 */
const CARD_MIWA: Record<OwnerId, ShibaScript> = {
  woman: { sit: 1, head: -0.4, ears: 0.4, tail: 0.6, wag: 0.9 },
  samurai: { sit: 1, head: -0.3, ears: 0.3, tail: 0.5, wag: 0.35 },
};
const CARD_MIWA_YAW = Math.PI - 0.5;

interface Spot {
  x: number;
  y: number;
}
/** Where everything goes (panel units: x from the centre, y from the top). */
interface Layout {
  panelW: number;
  panelH: number;
  title: Spot & { size: number };
  ask: Spot & { size: number };
  cardScale: number;
  cards: [Spot, Spot];
  durationTitle: Spot & { size: number };
  pill: { w: number; h: number; size: number; y: number; xs: [number, number, number] };
  note: Spot & { size: number; wrap: number };
  btn: { w: number; h: number; size: number };
  /** Button spots: one alone, or the pair when the duration changed mid-walk. */
  one: Spot;
  pair: [Spot, Spot];
  hint: Spot | null;
  /** Sound and music switches, top left: the first one's centre, radius, spacing. */
  sound: { x: number; y: number; r: number; gap: number };
  /** The About button, top right: its top-left corner. */
  about: Spot & { w: number; h: number; size: number };
  /** The vibration switch (touch screens that can vibrate): its top-left corner. */
  vib: Spot & { w: number; h: number; size: number };
}

/** Desktop (and tablets): one column, cards above the duration and the button. */
const COLUMN: Layout = {
  panelW: 1060,
  panelH: 890,
  title: { x: 0, y: 34, size: 60 },
  ask: { x: 0, y: 112, size: 26 },
  cardScale: 1,
  cards: [
    { x: -CARD_W - 14, y: 164 },
    { x: 14, y: 164 },
  ],
  durationTitle: { x: 0, y: 566, size: 24 },
  pill: { w: 210, h: 64, size: 26, y: 602, xs: [-333, -105, 123] },
  note: { x: 0, y: 690, size: 21, wrap: 1000 },
  btn: { w: 330, h: 78, size: 28 },
  one: { x: -165, y: 750 },
  pair: [
    { x: -342, y: 750 },
    { x: 12, y: 750 },
  ],
  hint: { x: 0, y: 842 },
  vib: { x: -150, y: 830, w: 300, h: 50, size: 22 },
  about: { x: 1060 / 2 - 36 - 126, y: 36, w: 126, h: 54, size: 22 },
  sound: { x: -1060 / 2 + 36 + 27, y: 36 + 27, r: 27, gap: 66 },
};

/**
 * Phones (landscape): two columns filling the screen height, so the owners are big,
 * the type reads at arm's length and every button is a comfortable thumb target.
 */
const WIDE: Layout = {
  panelW: 2000,
  panelH: 1000,
  title: { x: 0, y: 30, size: 92 },
  ask: { x: 0, y: 140, size: 42 },
  cardScale: 1.55,
  cards: [
    { x: -960, y: 240 },
    { x: -960 + CARD_W * 1.55 + 24, y: 240 },
  ],
  durationTitle: { x: 650, y: 240, size: 42 },
  pill: { w: 180, h: 120, size: 38, y: 304, xs: [360, 560, 760] },
  note: { x: 650, y: 470, size: 30, wrap: 580 },
  btn: { w: 580, h: 128, size: 48 },
  one: { x: 360, y: 700 },
  pair: [
    { x: 360, y: 664 },
    { x: 360, y: 818 },
  ],
  hint: null,
  vib: { x: -563, y: 860, w: 470, h: 100, size: 36 }, // (centred under the cards)
  about: { x: 2000 / 2 - 50 - 250, y: 46, w: 250, h: 100, size: 38 },
  sound: { x: -1000 + 50 + 50, y: 46 + 50, r: 50, gap: 122 },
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

/** An on/off setting the app owns. */
export interface Switch {
  get: () => boolean;
  set: (on: boolean) => void;
}

interface Card {
  id: OwnerId;
  c: Container;
  bg: Graphics;
  /** Dims the card when it isn't picked (over the figure, so it stays solid). */
  veil: Graphics;
  view: OwnerView;
  standIn: Owner;
  miwa: ShibaView;
  miwaStandIn: Shiba;
  leash: Graphics;
}
interface Pill {
  id: Duration;
  c: Container;
  bg: Graphics;
  text: Text;
}

/**
 * The options screen: who walks Miwa (each owner standing on a card, as they look in
 * the game) and how long a walk. Shown before the first walk and over a paused walk (the
 * portrait on the strength card, O or Esc). Keyboard: ← → owner, ↑ ↓ duration, Enter.
 */
export class OptionsMenu {
  readonly root = new Container();
  onChoose: ((choice: MenuChoice, action: MenuAction) => void) | null = null;

  private readonly dim = new Graphics();
  private readonly panel = new Container();
  private readonly cards: Card[] = [];
  private readonly pills: Pill[] = [];
  private readonly note = label('', 21, U.strength, '400');
  private readonly hint = label('← → who  ·  ↑ ↓ duration  ·  Enter', 19, U.textDim, '400');
  private readonly primary: { c: Container; text: Text };
  private readonly secondary: { c: Container; text: Text };
  private readonly bg = new Graphics();
  private readonly title = label('Miwa Walk', 60);
  private readonly ask = label("Who's walking Miwa today?", 26, U.textDim, '400');
  private readonly durationTitle = label('Duration', 24, U.textDim, '600');
  private readonly mainBg = new Graphics();
  private readonly altBg = new Graphics();
  /** The vibration switch, when the app offers one (phones that can vibrate). */
  private vibration: { get: () => boolean; set: (on: boolean) => void } | null = null;
  private readonly vib = { c: new Container(), bg: new Graphics(), text: label('', 22) };
  private readonly aboutBtn = { c: new Container(), bg: new Graphics(), text: label('About', 22) };
  /** The album button (when the app has one to open). */
  private readonly albumBtn = { c: new Container(), bg: new Graphics(), text: label('Album', 22) };
  onAlbum: (() => void) | null = null;
  /** Something's open over this screen and has the keyboard. */
  covered: () => boolean = () => false;
  private readonly about = new AboutPanel();
  /** Sound and music on/off (set by the app). */
  private audio: { sound: Switch; music: Switch } | null = null;
  private readonly soundBtn = new Container();
  private readonly musicBtn = new Container();
  private readonly soundIcon = new Graphics();
  private readonly musicIcon = new Graphics();
  /** A tap landed on something (for the click sound). */
  onTick: (() => void) | null = null;
  private L: Layout = COLUMN;
  private touch = false;
  private choice: MenuChoice = { owner: 'woman', duration: 'normal' };
  /** How long the current walk is (pause mode): changing it needs a new walk. */
  private walkDuration: Duration | null = null;
  private shown = 0;
  private baseScale = 1;
  private wanted = 0;
  private readonly keys = (e: KeyboardEvent) => this.onKey(e);
  private readonly collarPt = new Point();
  private readonly handPt = new Point();

  constructor() {
    this.root.visible = false;
    this.root.eventMode = 'static';
    this.root.on('pointerdown', (e: FederatedPointerEvent) => e.stopPropagation());
    this.root.addChild(this.dim, this.panel);

    this.title.anchor.set(0.5, 0);
    this.ask.anchor.set(0.5, 0);
    this.panel.addChild(this.bg, this.title, this.ask);

    OWNER_IDS.forEach((id) => {
      const c = new Container();
      const cardBg = new Graphics();
      const view = new OwnerView(id);
      view.root.position.set(CARD_OWNER_X, CARD_GROUND);
      view.root.scale.set(CARD_FIG_SCALE);
      // Miwa sits beside them on the leash, looking up at them.
      const miwaStandIn = new Shiba(new Rng(7), () => undefined, { x: 0, bond: 70 });
      miwaStandIn.mood = 0.85;
      miwaStandIn.facing = miwaStandIn.heading = -1;
      const miwa = new ShibaView();
      miwa.root.position.set(CARD_MIWA_X, CARD_GROUND);
      miwa.root.scale.set(CARD_FIG_SCALE);
      miwa.setScript(CARD_MIWA[id]);
      miwa.setYawOverride(CARD_MIWA_YAW);
      for (let i = 0; i < 90; i++) miwa.update(miwaStandIn, 0, 1 / 60); // (settle her pose)
      const leash = new Graphics();
      // (Just the figure: no name or description, the picture says who.)
      // (Dimmed with a veil, not alpha: alpha on the rig shows its layers through
      // each other, an x-ray look.)
      const veil = new Graphics().roundRect(0, 0, CARD_W, CARD_H, 24).fill(U.panel);
      c.addChild(cardBg, leash, view.root, miwa.root, veil);
      c.eventMode = 'static';
      c.cursor = 'pointer';
      c.hitArea = new Rectangle(0, 0, CARD_W, CARD_H);
      c.on('pointertap', () => this.pickOwner(id));
      this.panel.addChild(c);
      this.cards.push({
        id,
        c,
        bg: cardBg,
        veil,
        view,
        standIn: new Owner(),
        miwa,
        miwaStandIn,
        leash,
      });
    });

    this.durationTitle.anchor.set(0.5, 0);
    this.panel.addChild(this.durationTitle);
    DURATIONS.forEach((id) => {
      const c = new Container();
      const pillBg = new Graphics();
      const text = label(DURATION_NAMES[id], 26);
      text.anchor.set(0.5);
      c.addChild(pillBg, text);
      c.eventMode = 'static';
      c.cursor = 'pointer';
      c.on('pointertap', () => this.pickDuration(id));
      this.panel.addChild(c);
      this.pills.push({ id, c, bg: pillBg, text });
    });
    this.note.anchor.set(0.5, 0);
    this.note.style.align = 'center';
    this.note.style.wordWrap = true;
    this.panel.addChild(this.note);

    this.primary = this.button(this.mainBg, true, () => this.confirm());
    this.secondary = this.button(this.altBg, false, () => this.done('newWalk'));
    this.hint.anchor.set(0.5, 0);
    this.panel.addChild(this.primary.c, this.secondary.c, this.hint);

    this.vib.text.anchor.set(0.5);
    this.vib.c.addChild(this.vib.bg, this.vib.text);
    this.vib.c.eventMode = 'static';
    this.vib.c.cursor = 'pointer';
    this.vib.c.visible = false;
    this.vib.c.on('pointertap', () => {
      if (!this.vibration) return;
      this.vibration.set(!this.vibration.get());
      this.refresh();
    });
    this.panel.addChild(this.vib.c);

    // About Miwa: her story and how to walk her (a panel in place of this one).
    this.aboutBtn.text.anchor.set(0.5);
    this.aboutBtn.c.addChild(this.aboutBtn.bg, this.aboutBtn.text);
    this.aboutBtn.c.eventMode = 'static';
    this.aboutBtn.c.cursor = 'pointer';
    this.aboutBtn.c.on('pointertap', () => {
      this.onTick?.();
      this.showAbout(true);
    });
    this.panel.addChild(this.aboutBtn.c);
    this.albumBtn.text.anchor.set(0.5);
    this.albumBtn.c.addChild(this.albumBtn.bg, this.albumBtn.text);
    this.albumBtn.c.eventMode = 'static';
    this.albumBtn.c.cursor = 'pointer';
    this.albumBtn.c.on('pointertap', () => {
      this.onTick?.();
      this.onAlbum?.();
    });
    this.panel.addChild(this.albumBtn.c);
    this.about.onClose = () => {
      this.onTick?.();
      this.showAbout(false);
    };
    for (const [btn, icon, which] of [
      [this.soundBtn, this.soundIcon, 'sound'],
      [this.musicBtn, this.musicIcon, 'music'],
    ] as const) {
      btn.addChild(icon);
      btn.eventMode = 'static';
      btn.cursor = 'pointer';
      btn.visible = false;
      btn.on('pointertap', () => {
        const sw = this.audio?.[which];
        if (!sw) return;
        sw.set(!sw.get());
        this.onTick?.();
        this.refresh();
      });
      this.panel.addChild(btn);
    }
    this.root.addChild(this.about.root);
    this.layout();
  }

  /** Offer the sound and music switches (top left). */
  setAudio(a: { sound: Switch; music: Switch } | null): void {
    this.audio = a;
    this.soundBtn.visible = this.musicBtn.visible = a !== null;
    this.refresh();
  }

  private showAbout(on: boolean): void {
    this.about.show(on);
    this.panel.visible = !on;
  }

  /** Offer the vibration switch (only shown on touch screens). */
  setVibration(v: { get: () => boolean; set: (on: boolean) => void } | null): void {
    this.vibration = v;
    this.refresh();
  }

  /** Touch screens get no key hints (and, when wide enough, the two-column layout). */
  setTouch(touch: boolean): void {
    this.touch = touch;
    this.layout();
  }

  /** Places everything for the current layout (sizes, spots, hit areas). */
  private layout(): void {
    const L = this.L;
    const at = (t: Text, p: Spot & { size: number }) => {
      t.style.fontSize = p.size * UI_FONT_SCALE;
      t.position.set(p.x, p.y);
    };
    this.bg
      .clear()
      .roundRect(-L.panelW / 2, 0, L.panelW, L.panelH, 32)
      .fill({ color: U.panel, alpha: 0.97 })
      .roundRect(-L.panelW / 2, 0, L.panelW, L.panelH, 32)
      .stroke({ width: 2, color: U.textDim, alpha: 0.18 });
    at(this.title, L.title);
    at(this.ask, L.ask);
    at(this.durationTitle, L.durationTitle);
    this.cards.forEach((card, i) => {
      card.c.scale.set(L.cardScale);
      card.c.position.set(L.cards[i]!.x, L.cards[i]!.y);
    });
    this.pills.forEach((pill, i) => {
      pill.c.position.set(L.pill.xs[i]!, L.pill.y);
      pill.c.hitArea = new Rectangle(0, 0, L.pill.w, L.pill.h);
      pill.text.style.fontSize = L.pill.size * UI_FONT_SCALE;
      pill.text.position.set(L.pill.w / 2, L.pill.h / 2);
    });
    at(this.note, L.note);
    this.note.style.wordWrapWidth = L.note.wrap;
    for (const [b, g, main] of [
      [this.primary, this.mainBg, true],
      [this.secondary, this.altBg, false],
    ] as const) {
      g.clear()
        .roundRect(0, 0, L.btn.w, L.btn.h, L.btn.h / 2)
        .fill({ color: main ? U.strength : U.buttonHi, alpha: 1 });
      b.text.style.fontSize = L.btn.size * UI_FONT_SCALE;
      b.text.position.set(L.btn.w / 2, L.btn.h / 2);
      b.c.hitArea = new Rectangle(0, 0, L.btn.w, L.btn.h);
    }
    this.hint.visible = L.hint !== null && !this.touch;
    if (L.hint) this.hint.position.set(L.hint.x, L.hint.y);
    const A = L.about;
    // (The album beside it.)
    for (const [b, x] of [
      [this.aboutBtn, A.x],
      [this.albumBtn, A.x - A.w - A.h * 0.22],
    ] as const) {
      b.c.position.set(x, A.y);
      b.c.hitArea = new Rectangle(0, 0, A.w, A.h);
      b.text.style.fontSize = A.size * UI_FONT_SCALE;
      b.text.position.set(A.w / 2, A.h / 2);
      b.bg
        .clear()
        .roundRect(0, 0, A.w, A.h, A.h / 2)
        .fill({ color: U.button, alpha: 1 })
        .roundRect(0, 0, A.w, A.h, A.h / 2)
        .stroke({ width: 2, color: U.textDim, alpha: 0.25 });
    }
    this.about.setMode(this.touch, L === WIDE, { w: L.panelW, h: L.panelH });
    const So = L.sound;
    this.soundBtn.position.set(So.x, So.y);
    this.musicBtn.position.set(So.x + So.gap, So.y);
    for (const b of [this.soundBtn, this.musicBtn]) {
      const h = So.r + 8;
      b.hitArea = new Rectangle(-h, -h, h * 2, h * 2);
    }
    this.vib.c.position.set(L.vib.x, L.vib.y);
    this.vib.c.hitArea = new Rectangle(0, 0, L.vib.w, L.vib.h);
    this.vib.text.style.fontSize = L.vib.size * UI_FONT_SCALE;
    this.vib.text.position.set(L.vib.w / 2, L.vib.h / 2);
    this.refresh();
  }

  get isOpen(): boolean {
    return this.wanted > 0;
  }

  /**
   * Opens it with the current choice. `walkDuration`: the duration of the walk under it
   * (null before the first walk, when the button starts the walk).
   */
  open(choice: MenuChoice, walkDuration: Duration | null): void {
    this.choice = { ...choice };
    this.walkDuration = walkDuration;
    this.wanted = 1;
    this.root.visible = true;
    this.root.eventMode = 'static';
    this.showAbout(false);
    window.addEventListener('keydown', this.keys, true);
    this.refresh();
  }

  update(dt: number): void {
    this.shown = damp(this.shown, this.wanted, 14, dt);
    if (this.wanted === 0 && this.shown < 0.01) this.root.visible = false;
    this.root.alpha = this.shown;
    this.panel.scale.set(this.baseScale * (0.96 + 0.04 * this.shown));
    if (!this.root.visible) return;
    // The owners stand at ease on their cards (breathing, blinking), Miwa sitting by
    // them on a slack leash.
    for (const card of this.cards) {
      card.miwa.update(card.miwaStandIn, 0, dt);
      card.miwa.collarPosition(card.c, this.collarPt);
      card.view.update({
        owner: card.standIn,
        movedPx: 0,
        collar: this.collarPt,
        tension: 0,
        frameDt: dt,
      });
      card.view.handPosition(card.c, this.handPt);
      drawSlackLeash(card.leash, this.handPt, this.collarPt, CARD_GROUND - 6);
    }
  }

  resize(width: number, height: number): void {
    this.dim.clear().rect(0, 0, width, height).fill({ color: 0x0e1214, alpha: 0.62 });
    this.root.hitArea = new Rectangle(0, 0, width, height);
    // Phones in landscape (a wide, short design space): the big two-column layout.
    const L = this.touch && width / height >= 1.6 ? WIDE : COLUMN;
    if (L !== this.L) {
      this.L = L;
      this.layout();
    }
    this.baseScale = Math.min(1, (height - 32) / L.panelH, (width - 40) / L.panelW);
    this.panel.scale.set(this.baseScale);
    this.panel.pivot.set(0, L.panelH / 2);
    this.panel.position.set(width / 2, height / 2);
    // (About takes the panel's place: the same size, at the same spot.)
    this.about.root.scale.set(this.baseScale);
    this.about.root.pivot.set(0, L.panelH / 2);
    this.about.root.position.set(width / 2, height / 2);
  }

  /** A speaker and a note in round buttons; switched off: dimmed, with a slash. */
  private drawAudioIcons(): void {
    const r = this.L.sound.r;
    const k = r / 27;
    const draw = (g: Graphics, on: boolean, art: (g: Graphics, c: number) => void) => {
      const c = on ? U.text : U.textDim;
      g.clear()
        .circle(0, 0, r)
        .fill({ color: U.button, alpha: 1 })
        .circle(0, 0, r)
        .stroke({ width: 2, color: on ? PICK : U.textDim, alpha: on ? 0.9 : 0.25 });
      art(g, c);
      if (!on)
        g.moveTo(-13 * k, 13 * k)
          .lineTo(13 * k, -13 * k)
          .stroke({ width: 3.2 * k, color: c, cap: 'round' });
    };
    draw(this.soundIcon, this.audio?.sound.get() ?? false, (g, c) => {
      g.poly([
        -12 * k,
        -5 * k,
        -6 * k,
        -5 * k,
        2 * k,
        -12 * k,
        2 * k,
        12 * k,
        -6 * k,
        5 * k,
        -12 * k,
        5 * k,
      ]).fill(c);
      g.arc(4 * k, 0, 6 * k, -0.9, 0.9).stroke({ width: 2.6 * k, color: c, cap: 'round' });
      g.arc(4 * k, 0, 11 * k, -0.9, 0.9).stroke({ width: 2.6 * k, color: c, cap: 'round' });
    });
    draw(
      this.musicIcon,
      (this.audio?.music.get() ?? false) && (this.audio?.sound.get() ?? false),
      (g, c) => {
        g.circle(-6 * k, 8 * k, 5 * k)
          .fill(c)
          .circle(8 * k, 5 * k, 5 * k)
          .fill(c);
        g.poly([
          -2 * k,
          8 * k,
          -2 * k,
          -11 * k,
          12 * k,
          -14 * k,
          12 * k,
          5 * k,
          10 * k,
          5 * k,
          10 * k,
          -9 * k,
          0,
          -7 * k,
          0,
          8 * k,
        ]).fill(c);
      },
    );
  }

  private pickOwner(id: OwnerId): void {
    this.onTick?.();
    this.choice.owner = id;
    this.refresh();
  }

  private pickDuration(id: Duration): void {
    this.onTick?.();
    this.choice.duration = id;
    this.refresh();
  }

  private get durationChanged(): boolean {
    return this.walkDuration !== null && this.walkDuration !== this.choice.duration;
  }

  private confirm(): void {
    this.done(this.walkDuration === null ? 'start' : 'resume');
  }

  private done(action: MenuAction): void {
    this.wanted = 0;
    this.root.eventMode = 'none'; // (fading out: taps go straight through to the walk)
    window.removeEventListener('keydown', this.keys, true);
    this.onChoose?.({ ...this.choice }, action);
  }

  private onKey(e: KeyboardEvent): void {
    if (this.covered()) return;
    // The menu has the keyboard while it's open (nothing reaches the walk).
    e.stopPropagation();
    e.preventDefault();
    if (e.repeat) return;
    if (this.about.root.visible) {
      if (['Escape', 'Enter', 'Space', 'Backspace', 'KeyO'].includes(e.code)) this.showAbout(false);
      return;
    }
    const owners = OWNER_IDS;
    const oi = owners.indexOf(this.choice.owner);
    const li = DURATIONS.indexOf(this.choice.duration);
    switch (e.code) {
      case 'ArrowLeft':
      case 'KeyA':
        this.pickOwner(owners[Math.max(0, oi - 1)]!);
        break;
      case 'ArrowRight':
      case 'KeyD':
        this.pickOwner(owners[Math.min(owners.length - 1, oi + 1)]!);
        break;
      case 'ArrowUp':
      case 'KeyW':
        this.pickDuration(DURATIONS[Math.min(DURATIONS.length - 1, li + 1)]!);
        break;
      case 'ArrowDown':
      case 'KeyS':
        this.pickDuration(DURATIONS[Math.max(0, li - 1)]!);
        break;
      case 'Digit1':
      case 'Digit2':
      case 'Digit3':
        this.pickDuration(DURATIONS[Number(e.code.slice(5)) - 1]!);
        break;
      case 'Enter':
      case 'Space':
        this.confirm();
        break;
      case 'KeyN':
        if (this.durationChanged) this.done('newWalk');
        break;
      case 'Escape':
      case 'KeyO':
        if (this.walkDuration !== null) this.done('resume');
        break;
    }
  }

  private refresh(): void {
    for (const card of this.cards) {
      const on = card.id === this.choice.owner;
      card.bg
        .clear()
        .roundRect(0, 0, CARD_W, CARD_H, 24)
        .fill({ color: on ? 0x2c3a36 : 0x262d31, alpha: 1 })
        .roundRect(0, 0, CARD_W, CARD_H, 24)
        .stroke({ width: on ? 4 : 2, color: on ? PICK : U.textDim, alpha: on ? 1 : 0.2 });
      card.veil.alpha = on ? 0 : 0.42;
    }
    for (const pill of this.pills) {
      const on = pill.id === this.choice.duration;
      const { w, h } = this.L.pill;
      pill.bg
        .clear()
        .roundRect(0, 0, w, h, h / 2)
        .fill({ color: on ? PICK : U.button, alpha: 1 })
        .roundRect(0, 0, w, h, h / 2)
        .stroke({ width: 2, color: on ? PICK : U.textDim, alpha: on ? 1 : 0.25 });
      pill.text.style.fill = on ? U.panel : U.text;
    }
    const pausing = this.walkDuration !== null;
    const changed = this.durationChanged;
    this.note.text = changed
      ? `This walk stays ${DURATION_NAMES[this.walkDuration!]}: ${DURATION_NAMES[this.choice.duration]} starts with the next one`
      : '';
    this.primary.text.text = pausing ? 'Resume' : 'Start walk';
    this.secondary.text.text = this.touch ? 'New walk now' : 'New walk now (N)';
    this.secondary.c.visible = changed;
    const L = this.L;
    if (changed) {
      this.primary.c.position.set(L.pair[0].x, L.pair[0].y);
      this.secondary.c.position.set(L.pair[1].x, L.pair[1].y);
    } else {
      this.primary.c.position.set(L.one.x, L.one.y);
    }
    this.note.visible = changed;
    this.drawAudioIcons();
    const vibOn = this.vibration?.get() ?? false;
    this.vib.c.visible = this.vibration !== null && this.touch;
    this.vib.text.text = `Vibration: ${vibOn ? 'On' : 'Off'}`;
    this.vib.text.style.fill = vibOn ? U.text : U.textDim;
    this.vib.bg
      .clear()
      .roundRect(0, 0, L.vib.w, L.vib.h, L.vib.h / 2)
      .fill({ color: U.button, alpha: 1 })
      .roundRect(0, 0, L.vib.w, L.vib.h, L.vib.h / 2)
      .stroke({ width: 2, color: vibOn ? PICK : U.textDim, alpha: vibOn ? 0.9 : 0.25 });
    this.hint.text = pausing
      ? '← → who  ·  ↑ ↓ duration  ·  Enter / Esc to resume'
      : '← → who  ·  ↑ ↓ duration  ·  Enter to start';
  }

  private button(g: Graphics, main: boolean, run: () => void): { c: Container; text: Text } {
    const c = new Container();
    const text = label('', 28, main ? U.panel : U.text, '600');
    text.anchor.set(0.5);
    c.addChild(g, text);
    c.eventMode = 'static';
    c.cursor = 'pointer';
    c.on('pointertap', run);
    return { c, text };
  }
}

/**
 * A slack leash from her hand to Miwa's collar: it falls from the hand, sags in a loose
 * curve no lower than `floor`, and rises to the collar (as LeashView draws it: an edge
 * stroke under the body colour).
 */
function drawSlackLeash(g: Graphics, hand: Point, collar: Point, floor: number): void {
  const sag = Math.min(floor, Math.max(hand.y, collar.y) + 70);
  const dx = collar.x - hand.x;
  g.clear();
  for (const [width, color] of [
    [5.5, shade(PALETTE.leash, 0.45)],
    [3, PALETTE.leash],
  ] as const) {
    g.moveTo(hand.x, hand.y)
      .bezierCurveTo(hand.x + dx * 0.12, sag, collar.x - dx * 0.3, sag, collar.x, collar.y)
      .stroke({ width, color, cap: 'round', join: 'round' });
  }
}
