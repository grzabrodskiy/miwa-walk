import {
  Circle,
  Container,
  Graphics,
  Rectangle,
  Text,
  type Texture,
  type FederatedPointerEvent,
  type PointData,
} from 'pixi.js';
import { clamp01, damp, lerp } from '@/core/math';
import type { Action, InputManager } from '@/input/InputManager';
import { TUNING } from '@/sim/tuning';
import type { MoodState, SimEvent } from '@/sim/types';
import type { Verb, WalkSim } from '@/sim/WalkSim';
import { Notes } from './reading';
import { BOX_PAD, boxText, messageBox } from './messageBox';
import { KEY_COLORS, PALETTE, UI_FONT, UI_FONT_SCALE } from './palette';
import { ArrowPad } from './ArrowPad';
import type { PadGeometry, PadKey } from './padKeys';
import { buildEndCard, type EndCard, type EndCardOptions, END_H, END_W, moodWord } from './EndCard';
import { drawItem, itemName } from './shopItems';
import type { Activity } from './homePicture';
import type { Daylight } from './light';
import { Spring } from '@/core/Spring';
import { safeInsets } from './safeArea';
import {
  type Insets,
  NO_INSETS,
  padKey,
  SLOP,
  type TouchButton,
  touchLayout,
  type TouchLayout,
} from './touchLayout';
import { ChoiceStrip } from './ChoiceStrip';
import {
  answerTo,
  cardsFor,
  type Choice,
  DEED_WORDS,
  DOOR_WORDS,
  FRIEND_POWERS,
  type Lesson,
  lessonFor,
  type Notice,
} from './choices';
import { FRIEND_LOOKS } from './finds/FriendView';
import { Lessons } from './lessons';
import { polaroid, polaroidHeight } from './photos/polaroid';
import type { WalkDiary } from './walkDiary';
import { walletOwnerAt } from './people/cast';
import { WinsCard } from './WinsCard';
import { Tally, type Who } from './wins';
import type { OwnerId } from '@/scenes/voices';

const U = PALETTE.ui;
/** The card in the top-left corner: a face and a bar each, hers and then Miwa's. */
const CARD = { x: 16, y: 16, w: 286, h: 104 } as const;
const BAR = { x: 72, w: 214, h: 28 } as const;
const ROWS = [CARD.y + 28, CARD.y + 76] as const;
/** What's in the corners, for laying out round it. */
const CARD_R = CARD.x + CARD.w;
const CARD_B = CARD.y + CARD.h;
/** Action buttons (bottom right): radius. */
const BUTTON_R = 42;
/** Swipe up to go in: at least this share of the screen height, within this time. */
const SWIPE_FRAC = 0.09;
const SWIPE_MS = 450;
/** A new photo's print: its width, and how long it stays (s). */
const PRINT_W = 250;
const PRINT_S = 3.2;
/** The options (gear) button, along the bottom: radius. */
const OPTIONS_R = 23;
const OPTIONS_R_TOUCH = 36;

const label = (text: string, size: number, color: number = U.text, weight = '600') =>
  new Text({
    text,
    style: {
      fontFamily: UI_FONT,
      fontSize: size * UI_FONT_SCALE * HUD_TEXT,
      fontWeight: weight as '600',
      fill: color,
    },
  });

/** Written in a bar: cream, with a soft dark shadow, to read on it full or empty. */
function barWord(text: string): Text {
  const t = label(text, 18, 0xffffff, '700');
  t.style.letterSpacing = 0.6;
  t.style.dropShadow = { color: 0x1a1512, alpha: 0.85, angle: Math.PI / 2, distance: 1, blur: 4 };
  t.anchor.set(0, 0.5);
  return t;
}

type Button = Exclude<Verb, 'walk' | 'enter' | 'pet'>;
interface ButtonSpec {
  action: Button;
  title: string;
  key: string;
  color: number;
}

/** (Going places, and Miwa herself, are on the arrows.) */
const BUTTONS: ButtonSpec[] = [
  { action: 'act', title: DEED_WORDS.hi, key: 'E', color: KEY_COLORS.act },
  { action: 'treat', title: 'Treat', key: 'Space', color: U.treat },
  { action: 'scream', title: 'Scream', key: 'S', color: 0xa77bc8 },
];
/** How a control's named where it's written about. */
const KEYS: Readonly<Record<Exclude<Verb, 'walk'>, readonly [touch: string, keyboard: string]>> = {
  enter: ['Tap ▲', 'Press ↑'],
  pet: ['Tap ▼', 'Press ↓'],
  act: ['Tap the blue button', 'Press E'],
  treat: ['Tap Treat', 'Press Space'],
  scream: ['Tap Scream', 'Press S'],
};
/** The arrows with a mouse: a key and the room round it. */
const PAD_CELL = 72;
const PAD_ACTIONS: Readonly<Record<PadKey, Action>> = {
  back: 'walkBack',
  walk: 'walk',
  enter: 'enter',
  pet: 'pet',
};

/** Choices are up this long (s), then out of the way. */
const CARDS_S = 7;
/** How something works: up at least and at most this long (s), with a rest before the next. */
const LESSON_S = { least: 3.2, most: 6, rest: 5 } as const;

/**
 * Minimal HUD. Long-term most of this goes diegetic (owner posture shows
 * strength); see docs/GDD.md "UI & feedback".
 */
export class Hud {
  readonly root = new Container();
  private readonly walkArea = new Container();
  /** The arrows, and the no-walk zone round the buttons on a touch screen. */
  private readonly pad = new Container();
  private readonly arrows = new ArrowPad();
  private padAt: PadGeometry = { x: 0, y: 0, cell: PAD_CELL };
  private readonly buttonZone = new Container();
  private touch: TouchLayout | null = null;
  private deedPop = 0;
  /** Seconds each arrow stays lit for having been used. */
  private readonly padLit = { enter: 0, pet: 0 };
  /** Edges to keep out of (HUD units). */
  private insets: Insets = NO_INSETS;
  private readonly panel = new Graphics();
  private readonly faces = new Graphics();
  /** The owner's portrait doubles as the button that hands the leash to the other one. */
  private readonly ownerButton = new Container();
  private readonly ownerFace = new Graphics();
  private readonly optionsButton = new Container();
  private gearR = 23;
  /** The player tapped the portrait (or pressed O): switch owners. */
  /** The options button was pressed. */
  onOptions: (() => void) | null = null;
  /** Full screen, toggled by the button by the gear (also F). Set by the scene before layout. */
  private fullscreen: { toggle: () => void; isOn: () => boolean } | null = null;
  private readonly fsButton = new Container();
  private readonly fsIcon = new Graphics();
  private fsShown: boolean | null = null;
  private readonly bar = new Graphics();
  /** What's written in her bar. */
  private readonly strengthWord = barWord('Strength');
  /** How many treats there are, on their button. */
  private readonly treatBadge = new Container();
  private readonly treatCount = label('', 19, U.text, '700');
  /** Miwa's mood: a bar that runs from grumpy (cool) to delighted (warm), and a word. */
  private readonly moodBar = new Graphics();
  private readonly moodWord = barWord('');
  private shownMood = -1;
  private moodNudge = 0;
  private readonly moodNudgeText = barWord('');
  /** The errand (top right): how long there is, and what to buy, ticked off as it's bought. */
  private readonly list = new Container();
  private readonly listBg = new Graphics();
  private readonly listIcons = new Graphics();
  private readonly listRows: Text[] = [];
  private listKey = '';
  private readonly listPulse = new Graphics();
  private listW = LIST_W;
  private listH = 0;
  /** How far down there's room for cards on the right (HUD units). */
  private cardsEnd = Infinity;
  /** Under it, what she's won along the way. */
  private readonly wins = new WinsCard(label);
  private readonly tally = new Tally();
  /** Whoever of Miwa's friends is along: what that does, and how much longer. */
  private readonly pal = new Container();
  private readonly palFace = new Graphics();
  private readonly palBar = new Graphics();
  private readonly palWord = barWord('');
  private palOn = 0;
  /**
   * Folded, it's just the pictures; tap / click for the names. (null: till somebody does,
   * it's open as the walk starts, and then folds itself.)
   */
  private listFolded: boolean | null = null;
  private folded = false;
  private readonly listAt: { x: number; y: number }[] = [];
  private readonly listCount = label('', 18, U.textDim, '600');
  /** Whose walk it is (his book on the list is to his taste). */
  private ownerId: OwnerId = 'woman';
  /** The clock, at the head of the list: story minutes till she must be home. */
  private readonly clockPill = new Container();
  private readonly clockBg = new Graphics();
  private readonly timer = label('', 22, U.text, '600');
  private clockBar = 1;
  private shownLeft: number | null = null;
  private clockJump = 0;
  private tickKind: string | null = null;
  private tickPop = 0;
  /** The win card, once everything's in the basket. */
  private readonly win = new Container();
  private readonly winDim = new Graphics();
  /** The end card's picture, kept alive while it's up. */
  private endTick: ((dt: number) => void) | null = null;
  private winShown = false;
  /** Called when the player asks for a new walk from the win card. */
  onNewWalk: (() => void) | null = null;
  private readonly toastText = boxText();
  private visiting = false;
  private readonly buttons: {
    c: Container;
    spec: ButtonSpec;
    ring: Graphics;
    cost: Graphics;
    costKey: string;
    glow: Graphics;
    title: Text;
    /** Pressing it would do something; and how much longer it's lit from being used (s). */
    on: boolean;
    lit: number;
    /** It's what would help just now; and the hop it gives when it comes to that. */
    helps: boolean;
    pop: number;
  }[] = [];

  private shownStrength: number = TUNING.owner.maxStrength;
  private readonly notes = new Notes();
  private readonly toastBg = new Graphics();
  private toastBox = '';
  /** What you can do about her right now, and what each costs. */
  private readonly choices = new ChoiceStrip();
  /** The top of the one place for words, whatever they are; and the toast's gone for a choice (0..1). */
  private boxTop = 0;
  private away = 0;
  /** What the cards are about, for how long now (s); and what's being explained, and for how long. */
  private cardsAbout = '';
  private cardsUp = 0;
  private lesson: Lesson | null = null;
  private lessonFor = 0;
  /** What might need saying, and for how long it's been going on (s). */
  private puzzle = { id: '', t: 0 };
  private lessonRest = 1.5;
  /** Set by the scene: somebody's talking (messages wait), or shouting (choices do too). */
  talking = false;
  shouting = false;
  /** It's a snowy day. */
  snowy = false;
  /** How long they've stood about, and she'd have let you stroke her (s). */
  private idle = 0;
  private flash = 0;
  private width = 1920;
  private toastScale = 1;
  private toastMaxW = 1000;
  private height = 1080;
  /** The strength/mood panel, top left (scaled up on touch screens). */
  private readonly stats = new Container();
  /** HUD scale: 1 on desktop; on phones, enough for thumb-sized buttons and readable text. */
  private ui = 1;

  constructor(
    private readonly input: InputManager,
    private readonly isTouch: boolean,
    private readonly lessons = new Lessons(null),
  ) {
    // Hold the street (anywhere but the buttons) to walk toward your finger; press the shop
    // door you're at to go in.
    this.walkArea.eventMode = 'static';
    // Swipe up (from anywhere you'd hold to walk) goes in, too.
    const swipes = new Map<number, { x: number; y: number; at: number; done: boolean }>();
    const holdStart = (e: FederatedPointerEvent) => {
      if (this.pressCard(e) || this.pressDoor(e)) return;
      const local = this.root.toLocal(e.global);
      swipes.set(e.pointerId, { x: local.x, y: local.y, at: e.timeStamp, done: false });
      const walk = (this.streetSide?.(e.global) ?? 1) < 0 ? 'walkBack' : 'walk';
      const what = this.hitMiwa?.(e.global) ? 'pet' : this.hitSpecial?.(e.global) ? 'act' : walk;
      input.press(what, `pointer:${e.pointerId}`);
    };
    const holdMove = (e: FederatedPointerEvent) => {
      if (e.pointerType === 'mouse')
        this.walkArea.cursor =
          this.hitMiwa?.(e.global) || this.hitSpecial?.(e.global) ? 'pointer' : 'default';
      const s = swipes.get(e.pointerId);
      if (!s || s.done) return;
      const p = this.root.toLocal(e.global); // (HUD units, like this.height)
      const dx = p.x - s.x;
      const dy = p.y - s.y;
      if (e.timeStamp - s.at > SWIPE_MS) {
        swipes.delete(e.pointerId); // (too slow: it's a hold that wandered)
        return;
      }
      if (-dy >= this.height * SWIPE_FRAC && -dy > Math.abs(dx) * 1.5) {
        s.done = true;
        const src = `pointer:${e.pointerId}`;
        input.releaseSource(src); // (a swipe, not a walk: stop)
        input.press('enter', src);
        input.release('enter', src); // (the press is latched for the next tick)
      }
    };
    const holdEnd = (e: FederatedPointerEvent) => {
      swipes.delete(e.pointerId);
      input.releaseSource(`pointer:${e.pointerId}`);
    };
    this.walkArea.on('pointerdown', holdStart);
    this.walkArea.on('pointermove', holdMove);
    this.walkArea.on('pointerup', holdEnd);
    this.walkArea.on('pointerupoutside', holdEnd);
    this.walkArea.on('pointercancel', holdEnd);

    // One card: hers (strength) and Miwa's (mood), a little face by each.
    const [mine, hers] = ROWS;
    this.ownerButton.position.set(44, mine);
    this.ownerButton.addChild(this.ownerFace);
    this.strengthWord.position.set(BAR.x + 12, mine);
    this.moodWord.position.set(BAR.x + 12, hers);
    this.moodNudgeText.position.set(BAR.x + BAR.w - 12, hers);
    // The options button: a gear, out of the way along the bottom (also O / Esc).
    const gear = new Graphics().circle(0, 0, OPTIONS_R).fill({ color: U.panel, alpha: 0.86 });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      gear
        .moveTo(Math.cos(a - 0.22) * 11, Math.sin(a - 0.22) * 11)
        .lineTo(Math.cos(a - 0.15) * 16, Math.sin(a - 0.15) * 16)
        .lineTo(Math.cos(a + 0.15) * 16, Math.sin(a + 0.15) * 16)
        .lineTo(Math.cos(a + 0.22) * 11, Math.sin(a + 0.22) * 11)
        .fill(U.text);
    }
    gear.circle(0, 0, 12).fill(U.text).circle(0, 0, 5).fill(U.panel);
    // (Bigger under a thumb: about as wide as the action buttons' rings.)
    this.gearR = isTouch ? OPTIONS_R_TOUCH : OPTIONS_R;
    gear.scale.set(this.gearR / OPTIONS_R);
    this.optionsButton.addChild(gear);
    this.optionsButton.eventMode = 'static';
    this.optionsButton.cursor = 'pointer';
    const hit = this.gearR + (isTouch ? 18 : 6);
    this.optionsButton.hitArea = new Rectangle(-hit, -hit, hit * 2, hit * 2);
    this.optionsButton.on('pointerdown', (ev) => {
      ev.stopPropagation(); // (not a walk tap)
      this.onOptions?.();
    });
    // Full screen: a second round button beside the gear (corner brackets: out / in).
    const fsBg = new Graphics().circle(0, 0, OPTIONS_R).fill({ color: U.panel, alpha: 0.86 });
    const fsArt = new Container();
    fsArt.addChild(fsBg, this.fsIcon);
    fsArt.scale.set(this.gearR / OPTIONS_R);
    this.fsButton.addChild(fsArt);
    this.fsButton.eventMode = 'static';
    this.fsButton.cursor = 'pointer';
    this.fsButton.hitArea = new Rectangle(-hit, -hit, hit * 2, hit * 2);
    this.fsButton.visible = false;
    this.fsButton.on('pointerdown', (ev) => {
      ev.stopPropagation(); // (not a walk tap)
      this.fullscreen?.toggle();
    });

    this.setOwner('woman');
    drawMiwaFace(this.faces, 44, hers);

    this.toastText.anchor.set(0.5);
    this.toastText.alpha = 0;

    this.root.addChild(this.walkArea);
    this.addPad();
    this.root.addChild(this.stats);
    this.stats.addChild(this.panel, this.faces, this.ownerButton, this.bar, this.strengthWord);
    this.palWord.position.set(BAR.x + 12, PAL_ROW);
    this.palFace.position.set(44, PAL_ROW);
    this.pal.addChild(this.palFace, this.palBar, this.palWord);
    this.stats.addChild(this.pal);
    this.moodNudgeText.anchor.set(1, 0.5);
    this.moodNudgeText.alpha = 0;
    this.timer.anchor.set(0, 0.5);
    this.clockPill.position.set(18, LIST_TOP / 2 + 2);
    this.clockPill.addChild(this.clockBg, this.timer);
    this.listCount.anchor.set(1, 0.5);
    this.listCount.y = LIST_TOP / 2 + 2;
    this.list.addChild(this.listBg, this.listIcons, this.listPulse, this.clockPill, this.listCount);
    this.list.addChild(this.wins.root);
    this.list.eventMode = 'static';
    this.list.cursor = 'pointer';
    this.list.on('pointerdown', (ev) => {
      ev.stopPropagation(); // (a tap on the list doesn't walk her)
      this.listFolded = !this.folded;
    });
    this.win.visible = false;
    this.stats.addChild(this.moodBar, this.moodWord, this.moodNudgeText);
    this.root.addChild(
      this.list,
      this.optionsButton,
      this.fsButton,
      this.toastBg,
      this.toastText,
      this.choices.root,
      this.win,
    );

    for (const spec of BUTTONS) this.buttons.push(this.makeButton(spec, isTouch));
    const badge = new Graphics()
      .circle(0, 0, 15)
      .fill(U.panel)
      .stroke({ width: 2.5, color: U.treat });
    this.treatCount.anchor.set(0.5);
    this.treatBadge.addChild(badge, this.treatCount);
    this.treatBadge.eventMode = 'none';
    this.root.addChild(this.treatBadge);
  }

  private print: { c: Container; t: number; drop: Spring } | null = null;

  /**
   * Set by the scene: the door (its building) you can enter right now at a screen point, or
   * 'busy' for the one they're already going in or out of.
   */
  hitDoor: ((global: PointData) => number | 'busy' | null) | null = null;
  /** Set by the scene: is this on Miwa, when pressing her would do something? */
  hitMiwa: ((global: PointData) => boolean) | null = null;
  /** Is this point on something special close by, or on the words about it? */
  hitSpecial: ((global: PointData) => boolean) | null = null;
  /** Set by the scene: which way walks toward a point on the street. */
  streetSide: ((global: PointData) => -1 | 1) | null = null;

  /** A press on the shop door they're at is Enter. True if the door took the press. */
  private pressDoor(e: FederatedPointerEvent): boolean {
    const door = this.hitDoor?.(e.global) ?? null;
    if (typeof door === 'number') this.input.pressDoor(door, `pointer:${e.pointerId}`);
    return door !== null;
  }

  /** Give the HUD a full screen button (call before the first layout). */
  setFullscreen(fs: { toggle: () => void; isOn: () => boolean } | null): void {
    this.fullscreen = fs;
    this.fsButton.visible = fs !== null;
  }

  /** Four corner brackets: pointing out (go full screen) or in (leave it). */
  private drawFullscreenIcon(on: boolean): void {
    this.fsShown = on;
    const g = this.fsIcon.clear();
    const a = 10; // (half the icon's size)
    const l = 6; // (bracket arm)
    for (const [sx, sy] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ] as const) {
      // Out: the corner at the outside. In: the corner pulled in toward the middle.
      const cx = on ? sx * (a - l) : sx * a;
      const cy = on ? sy * (a - l) : sy * a;
      const dx = on ? sx * l : -sx * l;
      const dy = on ? sy * l : -sy * l;
      g.moveTo(cx + dx, cy)
        .lineTo(cx, cy)
        .lineTo(cx, cy + dy);
    }
    g.stroke({ color: U.text, width: 3.2, cap: 'round', join: 'round' });
  }

  /** Whose portrait is on the strength card. */
  setOwner(id: OwnerId): void {
    this.ownerId = id;
    this.listKey = ''; // (re-lay out the list: his choice of book)
    const g = this.ownerFace.clear();
    if (id === 'samurai') drawSamuraiFace(g, 0, 0);
    else drawOwnerFace(g, 0, 0);
  }

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.walkArea.hitArea = new Rectangle(0, 0, width, height);
    const px = window.innerWidth / width; // (real pixels per HUD unit)
    if (this.isTouch) {
      const safe = safeInsets();
      this.touch = touchLayout(width, height, px, safe);
      this.insets = {
        left: safe.left / px,
        right: safe.right / px,
        top: safe.top / px,
        bottom: safe.bottom / px,
      };
    }
    const { insets } = this;
    this.ui = this.uiScale(width, height);
    const ui = this.ui;
    this.stats.position.set(insets.left, insets.top);
    this.stats.scale.set(ui);
    this.list.scale.set(ui);
    this.optionsButton.scale.set(ui);
    this.padAt = this.touch?.pad ?? {
      x: 24 + PAD_CELL * 1.5,
      y: height - 24 - PAD_CELL / 2,
      cell: PAD_CELL,
    };
    this.arrows.place(this.padAt);
    // The gear's along the bottom, in the middle: the corners are for playing.
    const r = this.gearR;
    const step2 = (r * 2 + (this.touch ? 24 : 12)) * ui;
    const both = this.fsButton.visible ? step2 : 0;
    const gearX = this.touch
      ? (this.touch.padZone.x + this.touch.padZone.w + this.touch.buttonZone.x - both) / 2
      : (width - both) / 2;
    const rowY = height - insets.bottom - (16 + r) * ui;
    this.fsButton.scale.set(ui);
    this.optionsButton.position.set(gearX, rowY);
    this.fsButton.position.set(gearX + step2, rowY);
    this.optionsButton.alpha = this.fsButton.alpha = 0.7;
    // Toasts grow less (they're long), and wrap rather than run off a narrow screen.
    // (About the size of the choices' print.)
    const toastUi = Math.min(ui, 1.25) * (this.isTouch ? 1.25 : 1);
    this.toastScale = toastUi;
    this.toastText.style.align = 'center';
    // Between the two top cards when there's room (wide screens), else below them.
    const inner = width - insets.left - insets.right;
    const gap = inner - (CARD_R + LIST_W + 16) * ui;
    if (gap > width * 0.3) {
      // Up high, clear of her, centred in the gap (wrapping to fit it).
      this.toastMaxW = Math.min(width * 0.62, gap - 40 - BOX_PAD.x * 2 * toastUi);
      const x = insets.left + CARD_R * ui + gap / 2; // (centred in the gap, clear of both cards)
      this.toastText.x = x;
      this.boxTop = insets.top + CARD.y * ui; // (level with the cards)
    } else {
      this.toastMaxW = width * 0.9;
      const cards = Math.max(CARD_B, LIST_H + 16) * ui;
      this.toastText.x = width / 2;
      this.boxTop = cards + 30 * toastUi;
    }
    this.toastText.anchor.y = 0;
    this.toastText.y = this.boxTop + BOX_PAD.y * toastUi;
    this.fitToast();
    this.listKey = ''; // re-lay out the list
    this.wins.reset();
    const end = this.touch ? this.touch.top : height - 130 * ui;
    this.cardsEnd = (end - insets.top) / ui - CARD.y;
    if (this.winShown) this.placeWin();
    if (this.touch) {
      this.placeTouch(this.touch);
      return;
    }
    const { x: px0, y: py0, cell } = this.padAt;
    this.pad.hitArea = new Rectangle(px0 - cell * 1.5, py0 - cell * 1.5, cell * 3, cell * 2);
    const step = 104 * ui;
    const right = width - 64 * ui;
    const y = height - 70 * ui;
    this.buttons.forEach((b, i) => {
      b.c.scale.set(ui);
      b.c.position.set(right - (BUTTONS.length - 1 - i) * step, y);
    });
  }

  /**
   * On touch screens the whole game is scaled down to fit, which leaves the HUD tiny
   * on a phone. Size the cards in real screen pixels instead, as far as there's room
   * (the thumbs' controls have their own sizes: touchLayout.ts).
   */
  private uiScale(width: number, height: number): number {
    if (!this.touch) return 1;
    const cssPerUnit = window.innerWidth / width; // design units → CSS px
    const want = 30 / (BUTTON_R * cssPerUnit);
    // Room: the panel and the list side by side across the top, and the list plus the
    // buttons under it down the height.
    const { insets } = this;
    const across = (width - insets.left - insets.right - 48) / (CARD_R + LIST_W + 16);
    // (keeping a clear band of street between them for the walk itself).
    const street = (height - 330) / (16 + LIST_H + 70 + BUTTON_R);
    const down = (this.touch.top - insets.top - 8) / (16 + LIST_H);
    return Math.max(1, Math.min(want, across, street, down, 2.4));
  }

  /** The size every box with words in it is drawn at (messages, choices). */
  get boxScale(): number {
    return this.toastScale;
  }

  get scaleForTouch(): number {
    return this.ui;
  }

  private placeWin(): void {
    // Most of the screen, centred: as big as fits with a margin all round.
    const side = Math.max(this.insets.left, this.insets.right) * 2;
    const s = Math.min((this.width * 0.94 - side) / END_W, (this.height * 0.92) / END_H);
    this.win.scale.set(s);
    this.win.position.set(this.width / 2, this.height / 2);
    // The dim covers the whole screen (in the card's scaled space).
    this.winDim
      .clear()
      .rect(-this.width / 2 / s, -this.height / 2 / s, this.width / s, this.height / s)
      .fill({ color: 0x000000, alpha: 0.5 });
  }

  update(sim: WalkSim, frameDt: number): void {
    this.endTick?.(frameDt);
    this.updatePrint(frameDt);
    const { owner } = sim;
    const max = TUNING.owner.maxStrength;
    this.shownStrength = damp(this.shownStrength, owner.strength, 14, frameDt);
    this.flash = Math.max(0, this.flash - frameDt * 2);

    const { x, w: BAR_W, h: BAR_H } = BAR;
    const y = ROWS[0] - BAR_H / 2;
    const low = owner.strength < 25 || owner.exhausted;
    const pulse = low ? 0.5 + 0.5 * Math.sin(performance.now() * 0.012) : 0;
    const enduranceW = (owner.endurance / max) * BAR_W;
    this.bar
      .clear()
      .roundRect(x, y, BAR_W, BAR_H, BAR_H / 2)
      .fill(U.lost)
      .roundRect(x, y, enduranceW, BAR_H, BAR_H / 2)
      .fill({ color: 0x000000, alpha: 0.45 })
      .roundRect(x, y, Math.max(BAR_H, (this.shownStrength / max) * BAR_W), BAR_H, BAR_H / 2)
      .fill({ color: low ? U.strengthLow : U.strength, alpha: 0.75 + 0.25 * (1 - pulse) })
      .roundRect(x + enduranceW - 2, y - 4, 4, BAR_H + 8, 2)
      .fill({ color: U.text, alpha: 0.8 });
    if (this.flash > 0) {
      this.bar.roundRect(x - 4, y - 4, BAR_W + 8, BAR_H + 8, BAR_H).stroke({
        width: 3,
        color: U.strengthLow,
        alpha: this.flash,
      });
    }

    const word = owner.exhausted ? 'Out of breath' : 'Strength';
    if (this.strengthWord.text !== word) this.strengthWord.text = word;
    const treats = `${sim.treats}`;
    if (this.treatCount.text !== treats) this.treatCount.text = treats;

    this.updateMood(sim.shiba.mood, sim.shiba.moodState, frameDt);
    this.updatePal(sim, frameDt);
    this.updateList(sim, frameDt);

    this.notes.update(frameDt, this.crowded || this.talking);
    this.placeChoices(sim, frameDt);
    this.placeToast();

    const fsOn = this.fullscreen?.isOn() ?? false;
    if (fsOn !== this.fsShown) this.drawFullscreenIcon(fsOn);

    // One rule for all of them: always there, bright when pressing would do something, grey
    // (and dead) when it wouldn't.
    const visiting = sim.visit !== null;
    const wentIn = visiting && !this.visiting;
    this.visiting = visiting;
    if (wentIn) this.padLit.enter = LIT_S; // (pressed, and it's happening)
    if (sim.pet) this.padLit.pet = LIT_S;
    // (What would help just now glows: nobody has to be told.)
    const answer = answerTo(sim);
    for (const b of this.buttons) {
      const { action } = b.spec;
      const on = sim.allows(action);
      if (action === 'act') {
        if (sim.seeing) b.lit = LIT_S;
        this.nameDeed(b, sim, frameDt);
      }
      b.on = on;
      b.lit = Math.max(0, b.lit - frameDt);
      const down = b.lit > 0 || (on && this.input.isDown(action));
      b.c.alpha = down ? 1 : damp(b.c.alpha, on ? 1 : OFF_ALPHA, 10, frameDt);
      b.c.cursor = on ? 'pointer' : 'default';
      const helps = answer === action && on;
      if (helps && !b.helps) b.pop = 1;
      b.helps = helps;
      b.pop = damp(b.pop, 0, 5, frameDt);
      const pop = 0.22 * Math.max(b.pop, action === 'act' ? this.deedPop : 0);
      const size = (down ? 0.92 : 1) + pop;
      b.ring.scale.set(size);
      b.cost.position.copyFrom(b.c.position);
      b.cost.scale.set(b.c.scale.x * size);
      b.glow.scale.set(size);
      b.glow.alpha = down
        ? 1
        : Math.max(pop * 3, damp(b.glow.alpha, helps ? HELP_GLOW : 0, 12, frameDt));
    }
    this.showCosts(sim);
    const walks = sim.allows('walk');
    const { shiba, doorDeed } = sim;
    const { padLit, input } = this;
    padLit.enter = Math.max(0, padLit.enter - frameDt);
    padLit.pet = Math.max(0, padLit.pet - frameDt);
    const enter = sim.allows('enter');
    const pet = sim.allows('pet');
    this.arrows.update({
      keys: {
        back: { on: walks, down: walks && input.isDown('walkBack') },
        walk: { on: walks, down: walks && input.isDown('walk') },
        enter: {
          on: enter,
          down: padLit.enter > 0 || (enter && input.isDown('enter')),
          glow: answer === 'enter',
        },
        pet: {
          on: pet,
          down: padLit.pet > 0 || (pet && input.isDown('pet')),
          glow: answer === 'pet',
        },
      },
      door: DOOR_WORDS[doorDeed?.id ?? 'enter'],
      room: shiba.praisedOut ? 0 : Math.floor(shiba.praiseRoom + 1e-6),
      of: TUNING.praise.room,
      dt: frameDt,
    });
  }

  /** A row under Miwa's while a friend's along: their face, what that does, and the time left. */
  private updatePal(sim: WalkSim, dt: number): void {
    const { pal, company } = sim;
    this.palOn = damp(this.palOn, pal ? 1 : 0, 12, dt);
    const on = this.palOn;
    this.pal.visible = on > 0.02;
    this.pal.alpha = on * on;
    this.panel
      .clear()
      .roundRect(CARD.x, CARD.y, CARD.w, CARD.h + PAL_H * on, 18)
      .fill({ color: U.panel, alpha: 0.86 });
    if (!pal || !company) return;
    const word = FRIEND_POWERS[pal];
    if (this.palWord.text !== word) {
      this.palWord.text = word;
      this.palWord.scale.set(1);
      this.palWord.scale.set(Math.min(1, (BAR.w - 24) / this.palWord.width));
      const { coat } = FRIEND_LOOKS[pal];
      this.palFace.clear().circle(0, -1, 17).fill({ color: 0xfff8ee, alpha: 0.28 });
      drawShibaFace(this.palFace, 0, 0, coat.fur, coat.cream, coat.nose);
    }
    const { x, w, h } = BAR;
    const y = PAL_ROW - h / 2;
    const left = clamp01(1 - company.t / company.stay);
    this.palBar
      .clear()
      .roundRect(x, y, w, h, h / 2)
      .fill(PAL_BACK)
      .roundRect(x, y, Math.max(h, w * left), h, h / 2)
      .fill(KEY_COLORS.act);
  }

  /** The button says what it'll do here; a little hop when that's something new. */
  private nameDeed(b: Hud['buttons'][number], sim: WalkSim, dt: number): void {
    this.deedPop = damp(this.deedPop, 0, 5, dt);
    const { deed } = sim;
    // (Busy with somebody: it keeps its word till they're done.)
    const word = deed
      ? DEED_WORDS[deed.id]
      : sim.asking || sim.seeing
        ? b.title.text
        : DEED_WORDS.hi;
    if (b.title.text === word) return;
    b.title.text = word;
    fitTitle(b.title);
    if (deed) this.deedPop = 1;
  }

  /**
   * The ring round a button is what's left of what it costs. Treat: a piece for each one in
   * your pocket. Scream: her breath. (▼ has a dot for each more fuss she can take.)
   */
  private showCosts(sim: WalkSim): void {
    const { shiba } = sim;
    for (const b of this.buttons) {
      const { action } = b.spec;
      if (action === 'treat') {
        const k = b.cost.scale.x;
        this.treatBadge.position.set(b.c.x + 31 * k, b.c.y - 31 * k);
        this.treatBadge.scale.set(k);
        const n = Math.max(TUNING.shops.treatsMax, sim.treats);
        // (Dimmer while she's full: the next one won't go as far.)
        const full = shiba.treatFocus < TUNING.treats.focusTime * 0.75;
        const color = full ? RING_LOW : b.spec.color;
        this.drawRing(b, `${sim.treats}/${n}${full}`, sim.treats / n, color, n);
      } else if (action === 'scream') {
        const breath = 1 - clamp01(shiba.screamCooldown / TUNING.scream.cooldown);
        this.drawRing(b, breath.toFixed(2), breath, b.spec.color);
      }
    }
  }

  /** So much (0..1) of a button's ring, in `parts` pieces; drawn again only when `key` changes. */
  private drawRing(b: Hud['buttons'][number], key: string, k: number, color: number, parts = 1) {
    if (b.costKey === key) return;
    b.costKey = key;
    const g = b.cost.clear();
    if (k < 0.015) return;
    const turn = Math.PI * 2;
    const gap = parts > 1 ? 0.2 : 0;
    const pieces = parts > 1 ? Math.round(k * parts) : 1;
    const each = parts > 1 ? turn / parts : turn * Math.min(0.9999, k);
    for (let i = 0; i < pieces; i++) {
      const from = -Math.PI / 2 + i * each + gap / 2;
      g.moveTo(Math.cos(from) * BUTTON_R, Math.sin(from) * BUTTON_R)
        .arc(0, 0, BUTTON_R, from, from + each - gap)
        .stroke({ width: 5, color, cap: 'round' });
    }
  }

  /** `who`: whoever they've just met, if that's what this is. */
  onEvent(e: SimEvent, who: Who | null = null): void {
    for (const win of this.tally.onEvent(e, who)) this.wins.add(win);
    if (e.type === 'petStart') this.padLit.pet = LIT_S;
    // Used (by button, key or door): lit for a moment before it goes grey.
    const used = USED[e.type];
    for (const b of this.buttons) if (b.spec.action === used) b.lit = LIT_S;
    switch (e.type) {
      case 'praise':
        if (e.spoiled) this.toast('Too much fuss! It’s gone to her head', 2.4, 1);
        break;
      case 'ownerExhausted':
        this.toast('Out of breath! Miwa’s in charge', 2.4, 1);
        this.flash = 1;
        break;
      case 'treatEmpty':
        this.toast('Out of treats: the pet shop has more', 1.8, 1);
        break;
      case 'bought':
        // The tick lands with a pop (the scene's toast says what it was).
        this.tickKind = e.kind;
        this.tickPop = 1;
        break;
    }
  }

  private updateMood(mood: number, state: MoodState, dt: number): void {
    if (this.shownMood < 0) this.shownMood = mood;
    const before = this.shownMood;
    this.shownMood = damp(this.shownMood, mood, 6, dt);
    // A visible change gets a little ▲/▼ next to the word.
    if (Math.abs(mood - before) > 0.02 && Math.abs(mood - this.shownMood) > 0.015) {
      this.moodNudge = 1.4;
      this.moodNudgeText.text = mood > before ? '▲' : '▼';
      this.moodNudgeText.style.fill = mood > before ? MOOD_HAPPY : MOOD_GRUMPY;
    }
    this.moodNudge = Math.max(0, this.moodNudge - dt);
    this.moodNudgeText.alpha = clamp01(this.moodNudge);
    // A bar like her strength's, with how she's feeling written in it, and any ▲/▼.
    const { x, w, h: BAR_H } = BAR;
    const y = ROWS[1] - BAR_H / 2;
    const m = clamp01(this.shownMood);
    const color = lerpColor(MOOD_GRUMPY, MOOD_HAPPY, m);
    this.moodBar
      .clear()
      .roundRect(x, y, w, BAR_H, BAR_H / 2)
      .fill(U.lost)
      .roundRect(x, y, Math.max(BAR_H, w * m), BAR_H, BAR_H / 2)
      .fill(color);
    // Where she turns grumpy and where she turns happy: two small notches.
    for (const at of [TUNING.mood.grumpyAt, TUNING.mood.happyAt])
      this.moodBar.rect(x + w * at - 1, y + 3, 2, BAR_H - 6).fill({ color: 0xffffff, alpha: 0.55 });
    const word = moodWord(state);
    if (this.moodWord.text !== word) this.moodWord.text = word;
  }

  /** The errand: how long there is, and each thing to buy (its picture; opened, its name too). */
  private updateList(sim: WalkSim, dt: number): void {
    const n = sim.list.length;
    if (this.listRows.length !== n) {
      for (const r of this.listRows) r.destroy();
      this.listRows.length = 0;
      for (let i = 0; i < n; i++) {
        const name = label('', 20, U.text, '400');
        name.anchor.set(0, 0.5);
        this.list.addChild(name);
        this.listRows.push(name);
      }
    }
    const folded = (this.folded = this.listFolded ?? sim.time > LIST_OPEN_S);
    const key = sim.list.map((e) => `${e.kind}${e.got}`).join() + n + folded + this.wins.need;
    if (key !== this.listKey) {
      this.listKey = key;
      const got = sim.list.filter((e) => e.got).length;
      this.listCount.text = `${got}/${n} ${folded ? '▸' : '▾'}`;
      this.listCount.style.fill = got === n ? DONE : U.textDim;
      // Wide enough for this walk's longest name ("The Brothers Karamazov").
      sim.list.forEach(
        (e, i) => (this.listRows[i]!.text = itemName(e.kind, sim.seed, this.ownerId)),
      );
      const w = folded
        ? LIST_FOLDED_W
        : Math.max(
            LIST_W,
            66 + Math.max(...this.listRows.map((r) => r.width)) + 24,
            this.wins.need,
          );
      const across = n % 3 ? 4 : 3;
      const rows = folded ? Math.ceil(n / across) : n;
      this.listW = w;
      this.listCount.x = w - 16;
      this.listH = LIST_TOP + rows * LIST_ROW + 8;
      this.listBg.clear().roundRect(0, 0, w, this.listH, 18).fill({ color: U.panel, alpha: 0.86 });
      this.listIcons.clear();
      this.listAt.length = 0;
      sim.list.forEach((e, i) => {
        const cell = (w - 20) / across;
        const cx = folded ? 10 + cell * ((i % across) + 0.5) : 34;
        const cy = LIST_TOP + ((folded ? Math.floor(i / across) : i) + 0.5) * LIST_ROW;
        this.listAt.push({ x: cx, y: cy });
        this.listIcons
          .roundRect(cx - 18, cy - 18, 36, 36, 8)
          .fill({ color: e.got ? 0x3d5a4a : 0x2a3236, alpha: 0.9 });
        drawItem(this.listIcons, e.kind, cx, cy + 15, 0.62, 0, sim.seed);
        const name = this.listRows[i]!;
        name.visible = !folded;
        name.style.fill = e.got ? DONE : U.text;
        name.alpha = e.got ? 0.8 : 1;
        name.position.set(64, cy);
        if (!e.got) return;
        // A tick, and the name struck through.
        this.listIcons.circle(cx + 16, cy - 15, 9).fill(DONE);
        this.listIcons
          .moveTo(cx + 12, cy - 15)
          .lineTo(cx + 15, cy - 12)
          .lineTo(cx + 20, cy - 19)
          .stroke({ width: 2.5, color: U.panel, cap: 'round', join: 'round' });
        if (!folded)
          this.listIcons.rect(62, cy - 1, name.width + 4, 2.5).fill({ color: DONE, alpha: 0.8 });
      });
    }
    this.updateClock(sim, dt);
    this.list.position.set(
      this.width - this.insets.right - (this.listW + 16) * this.ui,
      this.insets.top + CARD.y * this.ui,
    );
    this.wins.update({
      top: this.listH,
      width: this.listW,
      room: this.cardsEnd - this.listH - 16,
      folded,
      seed: sim.seed,
      photo: sim.company?.kind === 'wallet' ? walletOwnerAt(sim.seed, 0).look : null,
      dt,
    });
    // A ring that pops out from the item just ticked off.
    this.tickPop = Math.max(0, this.tickPop - dt / 0.6);
    this.listPulse.clear();
    const at = this.listAt[sim.list.findIndex((e) => e.kind === this.tickKind)];
    if (this.tickPop > 0 && at)
      this.listPulse
        .circle(at.x, at.y, 22 + (1 - this.tickPop) * 18)
        .stroke({ width: 3, color: DONE, alpha: this.tickPop });
  }

  /**
   * How much of the time there is before she has to be home: a bar, like the others. Amber toward the
   * end, and red at the very end (with a beat to it, so you feel it running out).
   */
  private updateClock(sim: WalkSim, dt: number): void {
    const left = sim.minutesLeft;
    // (Minutes gone or come back all at once: it jumps, and says which.)
    if (this.shownLeft !== null && Math.abs(left - this.shownLeft) > 1)
      this.clockJump = left > this.shownLeft ? 1 : -1;
    this.shownLeft = left;
    this.clockJump = Math.sign(this.clockJump) * Math.max(0, Math.abs(this.clockJump) - dt / 1.6);
    const time = sim.won ? 'In time ✓' : sim.timeUp ? 'Time’s up' : '';
    const level = sim.won
      ? 'done'
      : left <= LATE_MIN
        ? 'late'
        : left <= LOW_TIME_MIN
          ? 'low'
          : 'ok';
    const color = { done: DONE, late: LATE, low: HURRY, ok: U.text }[level];
    const hurry = level === 'late' || level === 'low';
    if (this.timer.text !== time) this.timer.text = time;
    this.timer.style.fill = color;
    const shown = this.clockJump > 0 ? DONE : this.clockJump < 0 ? LATE : hurry ? color : CLOCK;
    this.clockBar = damp(this.clockBar, left / sim.deadlineMinutes, 6, dt);
    const w = this.listW - 18 - this.listCount.width - 16 - 14 - 32;
    const g = this.clockBg.clear();
    if (!time) {
      g.circle(11, 0, 10)
        .stroke({ width: 2.6, color: hurry ? color : U.text })
        .moveTo(11, -5.5)
        .lineTo(11, 0)
        .lineTo(15, 2.5)
        .stroke({ width: 2.4, color: hurry ? color : U.text, cap: 'round', join: 'round' })
        .roundRect(30, -7, w, 14, 7)
        .fill(U.lost)
        .roundRect(30, -7, Math.max(14, w * clamp01(this.clockBar)), 14, 7)
        .fill(shown);
    }
    const beat = hurry && !sim.timeUp ? Math.max(0, 1 - (Math.ceil(left) - left) * 4) : 0;
    this.clockPill.scale.set(
      1 + (level === 'late' ? 0.1 : 0.05) * beat + 0.12 * Math.abs(this.clockJump),
    );
  }

  /** The walk's over (everything bought in time, or out of time): the end card. */
  showWin(
    sim: WalkSim,
    reason: string,
    diary: WalkDiary,
    activity: Activity,
    light: Daylight,
    more: Pick<EndCardOptions, 'photos' | 'album' | 'ending' | 'openFriends' | 'bandana'>,
  ): EndCard['picture'] | null {
    if (this.winShown) return null;
    this.winShown = true;
    // A dim over the street behind it (sized in placeWin), then the card.
    const card = buildEndCard({
      sim,
      diary,
      reason,
      activity,
      light,
      owner: this.ownerId,
      isTouch: this.isTouch,
      awards: this.tally.all,
      onNewWalk: () => this.onNewWalk?.(),
      ...more,
    });
    this.endTick = card.tick;
    this.win.addChild(this.winDim, card.root);
    this.win.eventMode = 'static'; // (taps on the card don't walk her)
    // The play HUD steps aside (the card says it all), and the card goes on top.
    for (const c of this.root.children) c.visible = false;
    this.root.addChild(this.win);
    this.win.visible = true;
    this.placeWin();
    return card.picture;
  }

  /** A photo for an empty slot in the album: its print drops in by Miwa's card, then goes. */
  showPrint(texture: Texture, title: string): void {
    this.print?.c.destroy({ children: true });
    const c = polaroid({ w: PRINT_W, texture, caption: title });
    c.alpha = 0;
    c.eventMode = 'none';
    this.root.addChildAt(c, this.root.getChildIndex(this.win));
    this.print = { c, t: 0, drop: new Spring(1, 120, 15) };
  }

  private updatePrint(dt: number): void {
    const p = this.print;
    if (!p) return;
    p.t += dt;
    const s = this.ui * 0.96;
    const drop = p.drop.update(0, dt);
    p.c.alpha = Math.min(clamp01(p.t * 5), clamp01((PRINT_S - p.t) * 2.5));
    p.c.scale.set(s);
    p.c.position.set(
      this.insets.left + (16 + PRINT_W / 2 + 6) * this.ui,
      this.insets.top +
        (CARD_B + PAL_H * this.palOn + 26 + polaroidHeight(PRINT_W) / 2 + drop * 70) * this.ui,
    );
    p.c.rotation = -0.05 - drop * 0.12;
    if (p.t < PRINT_S) return;
    p.c.destroy({ children: true });
    this.print = null;
  }

  get winVisible(): boolean {
    return this.winShown;
  }

  /** At least `seconds`, and long enough to read. `keep` (> 0): news that matters: it'll wait its turn. */
  toast(text: string, seconds = 1.8, keep = 0): void {
    this.notes.add(text, seconds, keep > 0);
  }

  /** One thing to read at a time: with a choice or a notice up, messages wait. */
  get crowded(): boolean {
    return this.choices.up;
  }

  /** Something's up there to read (or about to be). */
  get reading(): boolean {
    return this.crowded || this.notes.showing;
  }

  /** The message, on a panel like the choices' so it reads against any shopfront. */
  private placeToast(): void {
    const { toastText: t, toastBg: bg, notes } = this;
    t.alpha = notes.alpha * (1 - this.away);
    bg.visible = t.alpha > 0.01;
    bg.alpha = t.alpha;
    if (!bg.visible) return;
    if (t.text !== notes.text) {
      t.text = notes.text;
      this.fitToast();
    }
    const [w, h] = [
      t.width + BOX_PAD.x * 2 * this.toastScale,
      t.height + BOX_PAD.y * 2 * this.toastScale,
    ];
    const box = `${Math.round(w)}×${Math.round(h)}`;
    if (box !== this.toastBox) {
      this.toastBox = box;
      messageBox(bg.clear(), -w / 2 / this.toastScale, 0, w / this.toastScale, h / this.toastScale);
      bg.scale.set(this.toastScale); // (corners and edge at the same size as the rest)
    }
    bg.position.set(t.x, this.boxTop);
  }

  /** What there is to read: something to decide, or how something works (once). */
  private cardsNow(sim: WalkSim, dt: number): readonly (Choice | Notice)[] | null {
    const here = sim.asking || sim.seeing || (sim.deed && !sim.deed.off);
    const cards = cardsFor(sim);
    // (Long enough to read, then out of the way, till there's something else to say.)
    const about = cards?.map((c) => c.title.replace(/[◀▶]/, '')).join() ?? '';
    this.cardsUp = about === this.cardsAbout ? this.cardsUp + dt : 0;
    this.cardsAbout = about;
    // (With the button lit for something, for as long as it is.)
    const show = cards && (here || this.cardsUp <= CARDS_S) ? cards : null;
    if (show) this.lesson = null; // (another time)
    return show ?? this.teach(sim, dt);
  }

  private teach(sim: WalkSim, dt: number): readonly Notice[] | null {
    const { lessons } = this;
    const name = (verb: Exclude<Verb, 'walk'>) => KEYS[verb][this.isTouch ? 0 : 1];
    if (!this.lesson) {
      this.lessonRest -= dt;
      if (this.lessonRest > 0 || this.notes.showing || this.talking) return null;
      const next = lessonFor(sim, name, (id) => lessons.knows(id));
      const { puzzle } = this;
      if (puzzle.id !== (next?.id ?? '')) this.puzzle = { id: next?.id ?? '', t: 0 };
      else puzzle.t += dt;
      if (!next || this.puzzle.t < next.after) return null;
      this.lesson = next;
      this.lessonFor = 0;
    }
    const { lesson } = this;
    if (!lesson) return null;
    this.lessonFor += dt;
    const over = lessonFor(sim, name, (id) => id !== lesson.id) === null;
    if (this.lessonFor < (over ? LESSON_S.least : LESSON_S.most)) return [lesson];
    lessons.learn(lesson.id);
    this.lesson = null;
    this.lessonRest = LESSON_S.rest;
    return null;
  }

  /** Pressing a card does what it says, for as long as it's held. */
  private pressCard(e: FederatedPointerEvent): boolean {
    const card = this.choices.at(e.global);
    if (!card) return false;
    if (!('act' in card)) return false;
    const { act, go } = card;
    const what = act !== 'stay' ? act : go && (go < 0 ? 'walkBack' : 'walk');
    if (what) this.input.press(what, `pointer:${e.pointerId}`);
    return true; // (standing still is standing still)
  }

  /** Whether a screen point's on the words at the top. */
  onCards(global: PointData): boolean {
    return this.choices.hit(global);
  }

  /** The choices take the toast's place: never both. */
  private placeChoices(sim: WalkSim, dt: number): void {
    const { choices, toastText: t } = this;
    const s = this.toastScale;
    const over = this.winShown || sim.won || sim.timeUp || this.shouting;
    choices.update(over ? null : this.cardsNow(sim, dt), s, this.toastMaxW + BOX_PAD.x * 2 * s, dt);
    choices.root.position.set(t.x, this.boxTop);
    this.away = damp(this.away, this.crowded ? 1 : 0, 24, dt);
  }

  /** One line if it fits, else wrapped. */
  private fitToast(): void {
    const t = this.toastText;
    t.style.wordWrap = false;
    t.scale.set(this.toastScale); // (never shrunk to fit: every box has the same print)
    const natural = t.width / this.toastScale;
    const room = this.toastMaxW / this.toastScale;
    if (natural <= room) return;
    // (Lines about as long as each other, not a word left over on the last.)
    t.style.wordWrap = true;
    t.style.wordWrapWidth = Math.min(room, natural / Math.ceil(natural / room) + 90);
  }

  /**
   * The arrows, under a thumb or a mouse. Walking, it can slide across to change its mind, and
   * stray off without letting go; ▲ and ▼ are for a press of their own.
   */
  private addPad(): void {
    const { pad, input, buttonZone, arrows } = this;
    pad.addChild(arrows.root);
    pad.eventMode = 'static';
    pad.cursor = 'pointer';
    const thumbs = new Map<number, -1 | 0 | 1>();
    const source = (id: number) => `pointer:${id}`;
    const steer = (e: FederatedPointerEvent, now: -1 | 0 | 1) => {
      const { x, y } = this.root.toLocal(e.global);
      const key = padKey(this.padAt, x, y, now);
      const dir = key === 'walk' ? 1 : key === 'back' ? -1 : 0;
      if (now !== 0 && dir === now) return;
      input.releaseSource(source(e.pointerId));
      input.press(PAD_ACTIONS[key], source(e.pointerId));
      thumbs.set(e.pointerId, dir);
    };
    // (A door that shows in the pad's empty corners, or behind the buttons, still takes its press.)
    const onDoor = (e: FederatedPointerEvent) => {
      const { x, y, cell } = this.padAt;
      const p = this.root.toLocal(e.global);
      return p.y < y - cell / 2 && Math.abs(p.x - x) > cell * 0.85 && this.pressDoor(e);
    };
    pad.on('pointerdown', (e: FederatedPointerEvent) => {
      e.stopPropagation();
      if (!onDoor(e)) steer(e, 0);
    });
    pad.on('globalpointermove', (e: FederatedPointerEvent) => {
      const now = thumbs.get(e.pointerId);
      if (now) steer(e, now);
    });
    const up = (e: FederatedPointerEvent) => {
      thumbs.delete(e.pointerId);
      input.releaseSource(source(e.pointerId));
    };
    pad.on('pointerup', up);
    pad.on('pointerupoutside', up);
    pad.on('pointercancel', up);
    if (this.isTouch) {
      // Between and round the buttons: a near miss mustn't set her walking.
      buttonZone.eventMode = 'static';
      buttonZone.on('pointerdown', (e: FederatedPointerEvent) => {
        e.stopPropagation();
        this.pressDoor(e);
      });
      for (const end of ['pointerup', 'pointerupoutside', 'pointercancel'] as const)
        buttonZone.on(end, up);
      this.root.addChild(buttonZone);
    }
    this.root.addChild(pad);
  }

  private placeTouch(t: TouchLayout): void {
    // One size of lettering too: whatever the longest name ("Scream") fits at.
    const titles = this.buttons.map((b) => b.title);
    const fit = Math.min(...titles.map((l) => l.scale.x));
    for (const l of titles) l.scale.set(fit);
    const { padZone: p, buttonZone: z } = t;
    this.pad.hitArea = new Rectangle(p.x, p.y, p.w, p.h);
    this.buttonZone.hitArea = new Rectangle(z.x, z.y, z.w, z.h);
    const place = (c: Container, action: TouchButton) => {
      const b = t.buttons[action];
      const s = b.r / BUTTON_R;
      const px = window.innerWidth / this.width;
      c.scale.set(s);
      c.position.set(b.x, b.y);
      c.hitArea = new Circle(0, 0, BUTTON_R + SLOP / px / s / 2);
    };
    for (const b of this.buttons) place(b.c, b.spec.action satisfies TouchButton);
  }

  private makeButton(spec: ButtonSpec, isTouch: boolean) {
    const c = new Container();
    c.eventMode = 'static';
    c.cursor = 'pointer';
    const ring = new Graphics()
      .circle(0, 0, BUTTON_R)
      .fill({ color: U.button, alpha: 0.85 })
      .circle(0, 0, BUTTON_R)
      .stroke({ width: 3, color: spec.color, alpha: spec.action === 'act' ? 1 : 0.22 });
    const title = label(spec.title, 19, U.text, '600');
    title.style.fontFamily = KEY_FONT;
    title.style.fontWeight = '700';
    title.anchor.set(0.5);
    fitTitle(title);
    title.y = isTouch ? 0 : -6;
    // Lit in its own colour while it's pressed.
    const glow = new Graphics().circle(0, 0, BUTTON_R - 1).fill({ color: spec.color, alpha: 0.6 });
    glow.alpha = 0;
    const cost = new Graphics(); // (what's left of what it costs: see showCosts)
    c.addChild(ring, glow, title);
    if (!isTouch) {
      const key = label(spec.key, 15, U.textDim, '600');
      key.style.fontFamily = KEY_FONT;
      key.style.fontWeight = '700';
      key.anchor.set(0.5);
      key.y = 15;
      c.addChild(key);
    }
    const source = (e: FederatedPointerEvent) => `pointer:${e.pointerId}:${spec.action}`;
    const b = {
      c,
      spec,
      ring,
      glow,
      cost,
      costKey: '',
      title,
      on: true,
      lit: 0,
      helps: false,
      pop: 0,
    };
    c.on('pointerdown', (e) => {
      e.stopPropagation();
      if (b.on) this.input.press(spec.action, source(e));
    });
    const up = (e: FederatedPointerEvent) => this.input.release(spec.action, source(e));
    c.on('pointerup', up);
    c.on('pointerupoutside', up);
    c.on('pointercancel', up);
    // (Not in the button: it's there to be read while that's grey, too.)
    cost.eventMode = 'none';
    this.root.addChild(c, cost);
    return b;
  }
}

/** Long names ("Scream") shrink to sit inside the ring. */
function fitTitle(title: Text): void {
  title.scale.set(1);
  title.scale.set(Math.min(1, (BUTTON_R * 2 - 14) / title.width));
}

const DONE = 0x8fc6a8;
/** Her attention, running out: a dusty mauve (she's tuning you out). */
const RING_LOW = 0xb88aa6;
/** Running low on time: warm amber… */
const HURRY = 0xf2b544;
/** …and nearly out: the warning red of her "AAAA!" (asked for; otherwise red is hers). */
const LATE = 0xe0533d;
/** The time that's left, while there's plenty. */
const CLOCK = 0x8fb8c9;
/** The clock turns amber, then red, with this many story minutes left. */
const LOW_TIME_MIN = 5;
const LATE_MIN = 2;
/** HUD text runs a size up from the design sizes, for reading at a glance. */
const HUD_TEXT = 1.15;
/** Buttons and key hints: the UI face, bold. */
const KEY_FONT = UI_FONT;
/** Shopping list card: width, header height, row height. */
const LIST_W = 276;
const LIST_TOP = 48;
const LIST_ROW = 46;
/** The list card at its longest (the long walk's list), for laying out round it. */
const LIST_H =
  LIST_TOP + Math.max(...Object.values(TUNING.durations).map((l) => l.count)) * LIST_ROW + 12;
/** Folded (just the pictures), this wide; and it's open this long as you set off (s). */
const LIST_FOLDED_W = 232;
const LIST_OPEN_S = 12;
/** What says a button was used. */
const USED: Partial<Record<SimEvent['type'], Action>> = {
  treat: 'treat',
  treatShared: 'treat',
  scream: 'scream',
};
/** A used button stays lit this long before it goes grey (s). */
const LIT_S = 0.3;
/** How brightly a button shines when it's what would help. */
const HELP_GLOW = 0.7;
/** A friend's row in the card, under Miwa's. */
const PAL_H = 48;
const PAL_ROW = ROWS[1] + PAL_H;
const PAL_BACK = 0x2c3a44;
/** How faint a control is while it does nothing. */
const OFF_ALPHA = 0.35;
const MOOD_GRUMPY = 0x7d8fa6;
const MOOD_HAPPY = 0xf2c46b;

function lerpColor(a: number, b: number, t: number): number {
  const ch = (c: number, s: number) => (c >> s) & 0xff;
  const mix = (s: number) => Math.round(lerp(ch(a, s), ch(b, s), t)) << s;
  return mix(16) | mix(8) | mix(0);
}

/** A little portrait of her for the card: face, red bob, fringe. */
function drawOwnerFace(g: Graphics, x: number, y: number): void {
  const O = PALETTE.owner;
  // Her red bob behind the face, cut level at the jaw, darker underneath.
  g.moveTo(x - 13, y + 11)
    .bezierCurveTo(x - 15, y - 2, x - 13, y - 14, x, y - 14)
    .bezierCurveTo(x + 13, y - 14, x + 15, y - 2, x + 13, y + 11)
    .quadraticCurveTo(x, y + 13.5, x - 13, y + 11)
    .fill(O.hair);
  g.moveTo(x - 12.5, y + 9)
    .quadraticCurveTo(x, y + 12, x + 12.5, y + 9)
    .lineTo(x + 13, y + 11)
    .quadraticCurveTo(x, y + 13.5, x - 13, y + 11)
    .fill(O.hairShade);
  // Neck and the cream scarf, the coat collar either side.
  g.rect(x - 3, y + 8, 6, 5).fill(O.skin);
  g.poly([x - 11, y + 16, x - 6, y + 11, x + 6, y + 11, x + 11, y + 16]).fill(O.scarf);
  g.poly([x - 13, y + 16, x - 9, y + 12.5, x - 6, y + 16]).fill(O.coat);
  g.poly([x + 13, y + 16, x + 9, y + 12.5, x + 6, y + 16]).fill(O.coat);
  // Face: a soft oval, a little narrower at the chin.
  g.moveTo(x - 8.5, y - 1)
    .bezierCurveTo(x - 8.5, y + 6, x - 4, y + 10.5, x, y + 10.5)
    .bezierCurveTo(x + 4, y + 10.5, x + 8.5, y + 6, x + 8.5, y - 1)
    .bezierCurveTo(x + 8.5, y - 8, x - 8.5, y - 8, x - 8.5, y - 1)
    .fill(O.skin);
  // Side-swept fringe, deeper on her left, with a highlight.
  g.moveTo(x - 10, y + 3)
    .bezierCurveTo(x - 11, y - 9, x - 3, y - 12, x + 4, y - 11)
    .bezierCurveTo(x + 9, y - 10, x + 11, y - 5, x + 10, y + 1)
    .bezierCurveTo(x + 7, y - 4, x + 3, y - 6, x - 2, y - 5)
    .bezierCurveTo(x - 5, y - 3, x - 7, y - 1, x - 10, y + 3)
    .fill(O.hair);
  // Brows, eyes (a lash flick each), blush and a small smile.
  g.moveTo(x - 6, y - 1.6)
    .quadraticCurveTo(x - 4, y - 2.6, x - 2, y - 1.8)
    .moveTo(x + 2, y - 1.8)
    .quadraticCurveTo(x + 4, y - 2.6, x + 6, y - 1.6)
    .stroke({ width: 1, color: O.hairShade, cap: 'round' });
  g.ellipse(x - 3.8, y + 1.6, 1.5, 1.9)
    .ellipse(x + 3.8, y + 1.6, 1.5, 1.9)
    .fill(O.eye);
  g.circle(x - 3.3, y + 1, 0.5)
    .circle(x + 4.3, y + 1, 0.5)
    .fill(0xffffff);
  g.moveTo(x - 5.4, y + 0.6)
    .lineTo(x - 6.4, y - 0.2)
    .moveTo(x + 5.4, y + 0.6)
    .lineTo(x + 6.4, y - 0.2)
    .stroke({ width: 0.8, color: O.eye, cap: 'round' });
  g.ellipse(x - 5.6, y + 5, 2, 1.3)
    .ellipse(x + 5.6, y + 5, 2, 1.3)
    .fill({ color: O.blush, alpha: 0.55 });
  g.moveTo(x - 2.4, y + 6.6)
    .quadraticCurveTo(x, y + 8.6, x + 2.4, y + 6.6)
    .stroke({ width: 1.2, color: 0xb8695a, cap: 'round' });
}

/** …or of him: bald head, white headband, browline glasses, a square jaw. */
function drawSamuraiFace(g: Graphics, x: number, y: number): void {
  const S = PALETTE.samurai;
  g.ellipse(x - 11.5, y + 1, 3, 4.5)
    .ellipse(x + 11.5, y + 1, 3, 4.5)
    .fill(S.skin) // ears
    .circle(x, y - 1, 11.5)
    .fill(S.skin)
    .roundRect(x - 10, y - 2, 20, 15, 6)
    .fill(S.skin) // the jaw, square
    .roundRect(x - 12, y - 8, 24, 5, 2.5)
    .fill(S.band)
    .rect(x - 6.5, y - 4, 5, 2)
    .rect(x + 1.5, y - 4, 5, 2)
    .fill(S.brow) // brows
    .ellipse(x - 4.3, y + 2.4, 3.5, 3)
    .ellipse(x + 4.3, y + 2.4, 3.5, 3)
    .stroke({ width: 1.3, color: S.glassesRim })
    .poly([x - 8.6, y - 1.2, x - 1, y + 0.2, x - 1, y + 1.4, x - 8, y + 1])
    .poly([x + 8.6, y - 1.2, x + 1, y + 0.2, x + 1, y + 1.4, x + 8, y + 1])
    .fill(S.glasses) // browline glasses
    .moveTo(x - 3.5, y + 8)
    .quadraticCurveTo(x, y + 10, x + 3.5, y + 8)
    .stroke({ width: 1.4, color: 0x8a4f3d, cap: 'round' });
}

/** …and of Miwa for hers: red head, pointed ears, cream cheeks. */
export function drawMiwaFace(g: Graphics, x: number, y: number): void {
  const { fur, cream, nose } = PALETTE.shiba;
  drawShibaFace(g, x, y, fur, cream, nose);
}

function drawShibaFace(
  g: Graphics,
  x: number,
  y: number,
  fur: number,
  cream: number,
  nose: number,
): void {
  g.poly([x - 12, y - 4, x - 9, y - 17, x - 2, y - 8])
    .poly([x + 12, y - 4, x + 9, y - 17, x + 2, y - 8])
    .circle(x, y, 12)
    .fill(fur)
    .ellipse(x, y + 5, 9, 6)
    .fill(cream);
  // (Dark coats have pale brows, and eyes to show against them.)
  g.circle(x - 4.5, y - 3, 2.4)
    .circle(x + 4.5, y - 3, 2.4)
    .fill({ color: cream, alpha: 0.55 });
  g.circle(x, y + 2, 2.2)
    .circle(x - 4.5, y - 3, 1.5)
    .circle(x + 4.5, y - 3, 1.5)
    .fill(nose);
}
