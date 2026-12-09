import {
  Container,
  Graphics,
  Rectangle,
  Text,
  type FederatedPointerEvent,
  type PointData,
} from 'pixi.js';
import { clamp01, damp, lerp } from '@/core/math';
import type { Action, InputManager } from '@/input/InputManager';
import { TUNING } from '@/sim/tuning';
import type { MoodState, SimEvent } from '@/sim/types';
import type { WalkSim } from '@/sim/WalkSim';
import { PALETTE, UI_FONT, UI_FONT_SCALE } from './palette';
import { drawItem, itemName } from './shopItems';
import type { OwnerId } from '@/scenes/voices';

const U = PALETTE.ui;
const BAR_W = 380;
const BAR_H = 20;
/** The two top-left cards (hers, then Miwa's): tops and height. */
const CARD1_Y = 16;
const CARD_H = 92;
const CARD2_Y = CARD1_Y + CARD_H + 10;
/** Action buttons (bottom right): radius. */
const BUTTON_R = 42;
/** The options (gear) button, bottom-left corner beside the clock: radius (the pill's height). */
/** Swipe up to go in: at least this share of the screen height, within this time. */
const SWIPE_FRAC = 0.09;
const SWIPE_MS = 450;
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

interface ButtonSpec {
  action: Action;
  title: string;
  key: string;
  color: number;
}

const BUTTONS: ButtonSpec[] = [
  { action: 'tug', title: 'Tug', key: 'Space', color: 0xe08a3d },
  { action: 'call', title: 'Call', key: 'C', color: 0x8fc6a8 },
  { action: 'treat', title: 'Treat', key: 'T', color: U.treat },
  { action: 'scream', title: 'Scream', key: 'S', color: 0xa77bc8 },
];
/** Contextual: lit only while she's standing at a shop door. */
const ENTER_BUTTON: ButtonSpec = { action: 'enter', title: 'Enter', key: 'W / ↑', color: 0xf2c46b };

/**
 * Minimal HUD. Long-term most of this goes diegetic (owner posture shows
 * strength, collar tag shows bond); see docs/GDD.md "UI & feedback".
 */
export class Hud {
  readonly root = new Container();
  private readonly walkArea = new Container();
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
  private readonly treatText = label('', 26);
  private readonly bondText = label('', 26);
  /** Miwa's mood: a bar that runs from grumpy (cool) to delighted (warm), and a word. */
  private readonly moodBar = new Graphics();
  private readonly moodWord = label('', 22, U.text, '600');
  private shownMood = -1;
  private moodNudge = 0;
  private readonly moodNudgeText = label('', 22, U.text, '600');
  /** The shopping list (top centre): what to buy, ticked off as it goes in the basket. */
  private readonly list = new Container();
  private readonly listBg = new Graphics();
  private readonly listIcons = new Graphics();
  private readonly listRows: Text[] = [];
  private listKey = '';
  private readonly listPulse = new Graphics();
  private listW = LIST_W;
  /** Folded down to its header ("Shopping list 2/6 ▸"): tap / click the card to toggle. */
  private listCollapsed = false;
  private readonly listCount = label('', 17, U.text, '600');
  private readonly listTitle = label('Shopping list', 17, U.textDim, '600');
  /** Whose walk it is (his book on the list is to his taste). */
  private ownerId: OwnerId = 'woman';
  /** The clock, in its own pill bottom left: story minutes till she must be home. */
  private readonly clockPill = new Container();
  private readonly clockBg = new Graphics();
  private readonly timer = label('', 22, U.text, '500');
  private clockW = 0;
  private clockLevel = '';
  /** What she has to be home for ("your nap"), set by the scene. */
  reason = '';
  private tickKind: string | null = null;
  private tickPop = 0;
  /** The win card, once everything's in the basket. */
  private readonly win = new Container();
  private winShown = false;
  /** Called when the player asks for a new walk from the win card. */
  onNewWalk: (() => void) | null = null;
  private readonly toastText = label('', 40, U.text, '600');
  private readonly enterButton: { c: Container; ring: Graphics };
  private readonly buttons: {
    c: Container;
    spec: ButtonSpec;
    ring: Graphics;
    cooldown: Graphics;
  }[] = [];

  private shownStrength: number = TUNING.owner.maxStrength;
  private toastTime = 0;
  private catHintShown = false;
  private flopHintShown = false;
  private scentHintShown = false;
  private braceHintShown = false;
  private doorHintShown = false;
  private greetHintShown = false;
  private rainHintShown = false;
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
  ) {
    // Hold anywhere (except buttons) to walk; the left quarter walks back toward home.
    this.walkArea.eventMode = 'static';
    // Swipe up (from anywhere you'd hold to walk) goes in: the "▲" on a door's sign.
    const swipes = new Map<number, { x: number; y: number; at: number; done: boolean }>();
    const holdStart = (e: FederatedPointerEvent) => {
      // A tap on the shop door you're at (or its "Enter" sign) goes in.
      if (this.hitDoor?.(e.global)) {
        input.press('enter', `pointer:${e.pointerId}`);
        return;
      }
      const local = this.root.toLocal(e.global);
      swipes.set(e.pointerId, { x: local.x, y: local.y, at: e.timeStamp, done: false });
      const action = local.x < this.width * 0.25 ? 'walkBack' : 'walk';
      input.press(action, `pointer:${e.pointerId}`);
    };
    const holdMove = (e: FederatedPointerEvent) => {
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

    // Two cards, so it's clear whose is whose: hers (strength, treats in her pocket) and
    // Miwa's (mood, bond), each with a little face.
    const title = label('Your strength', 18, U.textDim, '600');
    title.position.set(70, CARD1_Y + 16);
    this.treatText.anchor.set(1, 0);
    this.treatText.position.set(BAR_W + 36, CARD1_Y + 10);
    this.ownerButton.position.set(48, CARD1_Y + 28);
    this.ownerButton.addChild(this.ownerFace);
    // The options button: a gear in the bottom-left corner, by the clock (also O / Esc).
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
    const hit = this.gearR + (isTouch ? 14 : 6);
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
    drawMiwaFace(this.faces, 48, CARD2_Y + 28);

    this.toastText.anchor.set(0.5);
    this.toastText.alpha = 0;
    // A soft shadow so the script reads against bright shopfronts and sky.
    this.toastText.style.dropShadow = {
      color: 0x1b1d21,
      alpha: 0.7,
      blur: 6,
      distance: 2,
      angle: Math.PI / 2,
    };

    this.root.addChild(this.walkArea, this.stats);
    this.stats.addChild(
      this.panel,
      this.faces,
      this.ownerButton,
      title,
      this.bar,
      this.treatText,
      this.bondText,
    );
    const moodTitle = label("Miwa's mood", 18, U.textDim, '600');
    moodTitle.position.set(70, CARD2_Y + 16);
    this.bondText.anchor.set(1, 0);
    this.bondText.position.set(BAR_W + 36, CARD2_Y + 10);
    this.moodWord.anchor.set(1, 0.5);
    this.moodNudgeText.anchor.set(1, 0.5);
    this.moodNudgeText.alpha = 0;
    const listTitle = this.listTitle;
    listTitle.position.set(18, 10); // ("Shopping list")
    this.timer.anchor.set(0, 0.5);
    this.timer.x = 18;
    this.clockPill.addChild(this.clockBg, this.timer);
    this.listCount.anchor.set(1, 0);
    this.listCount.y = 10;
    this.list.addChild(this.listBg, this.listIcons, this.listPulse, listTitle, this.listCount);
    this.list.eventMode = 'static';
    this.list.cursor = 'pointer';
    this.list.on('pointerdown', (ev) => {
      ev.stopPropagation(); // (a tap on the list doesn't walk her)
      this.listCollapsed = !this.listCollapsed;
      this.listKey = '';
    });
    this.win.visible = false;
    this.stats.addChild(moodTitle, this.moodBar, this.moodWord, this.moodNudgeText);
    this.root.addChild(
      this.list,
      this.optionsButton,
      this.fsButton,
      this.clockPill,
      this.toastText,
      this.win,
    );

    for (const spec of BUTTONS) this.buttons.push(this.makeButton(spec, isTouch));
    this.enterButton = this.makeButton(ENTER_BUTTON, isTouch);
  }

  /** Set by the scene: whether a screen point is on the door you can enter right now. */
  hitDoor: ((global: PointData) => boolean) | null = null;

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

  /** A button in a tip: its name on touch screens, with its key on a keyboard. */
  private key(name: string, key: string): string {
    return this.isTouch ? name : `${name} (${key})`;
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
    this.ui = this.uiScale(width, height);
    const ui = this.ui;
    this.panel
      .clear()
      .roundRect(16, CARD1_Y, BAR_W + 40, CARD_H, 18)
      .fill({ color: U.panel, alpha: 0.86 })
      .roundRect(16, CARD2_Y, BAR_W + 40, CARD_H, 18)
      .fill({ color: U.panel, alpha: 0.86 });
    this.stats.scale.set(ui);
    this.list.scale.set(ui);
    this.optionsButton.scale.set(ui);
    // The clock sits in the bottom-left corner (the buttons are bottom right).
    this.clockPill.scale.set(ui);
    // The options gear in the very corner, the clock beside it (both out of the action).
    const r = this.gearR;
    const rowY = height - (16 + Math.max(r, CLOCK_H / 2)) * ui;
    this.optionsButton.position.set((16 + r) * ui, rowY);
    this.fsButton.scale.set(ui);
    this.fsButton.position.set((16 + r * 3 + 12) * ui, rowY);
    const buttonsW = this.fsButton.visible ? r * 4 + 12 : r * 2;
    this.clockPill.position.set((16 + buttonsW + 12) * ui, rowY);
    // Toasts grow less (they're long), and wrap rather than run off a narrow screen.
    const toastUi = Math.min(ui, 1.25);
    this.toastScale = toastUi;
    this.toastText.style.align = 'center';
    // Between the two top cards when there's room (wide screens), else below them.
    const gap = width - (BAR_W + 40 + 16 + LIST_W + 16) * ui;
    if (gap > width * 0.3) {
      // Up high, clear of her, centred in the gap (wrapping to fit it).
      this.toastMaxW = Math.min(width * 0.62, gap - 40);
      const x = (BAR_W + 56) * ui + gap / 2; // (centred in the gap, clear of both cards)
      this.toastText.position.set(x, 100 * ui + 30 * toastUi);
    } else {
      this.toastMaxW = width * 0.9;
      const cards = (Math.max(CARD2_Y + CARD_H - 16, LIST_H) + 16) * ui;
      this.toastText.position.set(width / 2, cards + 60 * toastUi);
    }
    this.fitToast();
    this.listKey = ''; // re-lay out the list
    if (this.winShown) this.placeWin();
    const step = 104 * ui;
    const right = width - 64 * ui;
    const y = height - 70 * ui;
    this.buttons.forEach((b, i) => {
      b.c.scale.set(ui);
      b.c.position.set(right - (BUTTONS.length - 1 - i) * step, y);
    });
    // Enter heads the row (dimmed until she's at a door), so the row never shifts.
    this.enterButton.c.scale.set(ui);
    this.enterButton.c.position.set(right - BUTTONS.length * step, y);
  }

  /**
   * On touch screens the whole game is scaled down to fit, which leaves the HUD tiny
   * on a phone. Size it in real screen pixels instead: buttons about 60px across (above
   * the ~44pt touch minimum), everything else in proportion, as far as the screen allows.
   */
  private uiScale(width: number, height: number): number {
    if (!this.isTouch) return 1;
    const cssPerUnit = window.innerWidth / width; // design units → CSS px
    const want = 30 / (BUTTON_R * cssPerUnit);
    // Room: the panel and the list side by side across the top, the six buttons in a
    // row, and the top cards plus the buttons down the height.
    const across = (width - 48) / (BAR_W + 40 + LIST_W + 16);
    const row = (width - 32) / ((BUTTONS.length + 1) * 104 + 24);
    // (keeping a clear band of street, ~330 units, between them for the walk itself).
    const down = (height - 330) / (16 + LIST_H + 70 + BUTTON_R);
    return Math.max(1, Math.min(want, across, row, down, 2.4));
  }

  get scaleForTouch(): number {
    return this.ui;
  }

  private placeWin(): void {
    // (The card is WIN_W × WIN_H; a third of the way down, clear of the top edge.)
    const s = Math.min(0.9 * this.ui, (this.height * 0.8) / WIN_H, (this.width * 0.94) / WIN_W);
    this.win.scale.set(s);
    this.win.position.set(this.width / 2, Math.max(this.height * 0.33, (WIN_H / 2) * s + 24));
  }

  update(sim: WalkSim, frameDt: number): void {
    const { owner } = sim;
    const max = TUNING.owner.maxStrength;
    this.shownStrength = damp(this.shownStrength, owner.strength, 14, frameDt);
    this.flash = Math.max(0, this.flash - frameDt * 2);

    const x = 36;
    const y = CARD1_Y + 54;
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

    const treats = `🦴 ${sim.treats}`;
    if (this.treatText.text !== treats) this.treatText.text = treats;
    const bond = `♥ ${Math.round(sim.shiba.bond)}`;
    if (this.bondText.text !== bond) this.bondText.text = bond;
    this.bondText.style.fill = U.bond;

    this.updateMood(sim.shiba.mood, sim.shiba.moodState, frameDt);
    this.updateList(sim, frameDt);

    this.toastTime = Math.max(0, this.toastTime - frameDt);
    this.toastText.alpha = clamp01(this.toastTime * 2);

    const fsOn = this.fullscreen?.isOn() ?? false;
    if (fsOn !== this.fsShown) this.drawFullscreenIcon(fsOn);

    const atDoor = sim.doorNearby !== null;
    if (atDoor && this.isTouch && !this.doorHintShown && this.toastTime <= 0) {
      this.doorHintShown = true; // (once: the first door you reach on a phone)
      this.toast('At a door: tap it, or swipe up, to go in', 2.6);
    }
    this.enterButton.c.alpha = damp(this.enterButton.c.alpha, atDoor ? 1 : 0.35, 10, frameDt);
    this.enterButton.c.eventMode = atDoor ? 'static' : 'none';
    this.enterButton.ring.scale.set(this.input.isDown('enter') ? 0.92 : 1);
    for (const b of this.buttons) {
      const down = this.input.isDown(b.spec.action);
      b.ring.scale.set(down ? 0.92 : 1);
      const cd =
        b.spec.action === 'tug'
          ? owner.exhausted
            ? 1
            : owner.tugCooldown / TUNING.owner.tugCooldown
          : b.spec.action === 'treat' && sim.treats === 0
            ? 1
            : b.spec.action === 'scream'
              ? sim.shiba.screamCooldown / TUNING.scream.cooldown
              : 0;
      b.cooldown.clear();
      if (cd > 0) {
        b.cooldown
          .moveTo(0, 0)
          .arc(0, 0, BUTTON_R - 3, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * cd)
          .lineTo(0, 0)
          .fill({ color: 0x000000, alpha: 0.4 });
      }
    }
  }

  onEvent(e: SimEvent): void {
    switch (e.type) {
      case 'behaviorStart':
        if (e.behavior === 'flop' && !this.flopHintShown) {
          this.flopHintShown = true;
          this.toast(
            `The flop! Tugging won't shift her: a ${this.key('Treat', 'T')}, or wait her out`,
            3,
          );
        }
        break;
      case 'perfectBrace':
        if (!this.braceHintShown) {
          this.braceHintShown = true;
          this.toast(
            'Perfect brace! Braced before she bolted: stopped dead, no hard feelings',
            2.8,
          );
        } else this.toast('Perfect brace!', 1.2);
        break;
      case 'scentSpotted':
        if (!this.scentHintShown) {
          this.scentHintShown = true;
          this.toast(
            `A fresh scent! Let her finish for a happier Miwa, or ${this.key('Call', 'C')} to move on`,
            3,
          );
        }
        break;
      case 'catSpotted':
        if (!e.ignored && !this.catHintShown) {
          this.catHintShown = true;
          this.toast(
            `A cat! ${this.key('Call', 'C')} while she stalks, or brace: hold ${this.isTouch ? 'Tug' : 'Space'} before she bolts`,
            3.2,
          );
        }
        break;
      case 'dogSpotted':
        if (e.temperament === 'friendly' && !this.greetHintShown) {
          this.greetHintShown = true;
          this.toast('A friendly dog. Let her say hi for a happier Miwa, or call her on', 3);
        }
        break;
      case 'rainStart':
        if (!this.rainHintShown) {
          this.rainHintShown = true;
          this.toast('Rain! Miwa runs for an awning. Walk up to her to share your umbrella', 3);
        }
        break;
      case 'umbrellaShare':
        this.toast('Sharing the umbrella (bond ↑) She sticks close now', 2.4);
        break;
      case 'ownerExhausted':
        this.toast('Out of breath! Miwa takes you back the way you came till you recover', 2.8);
        this.flash = 1;
        break;
      case 'treatEmpty':
        this.toast('Out of treats — the pet shop has more');
        break;
      case 'treat':
        this.toast(
          e.kind === 'reward'
            ? 'Good girl! (bond ↑↑) Eyes on your pocket now'
            : e.kind === 'lure'
              ? 'Treat! For a bit she ignores cats, dogs, everything'
              : 'Snack time: eyes on your pocket for a bit',
          2,
        );
        break;
      case 'moodShift':
        if (e.state === 'happy')
          this.toast('Shiba smile! Miwa listens better and makes less trouble', 2.6);
        else if (e.state === 'grumpy')
          this.toast(
            "Miwa's gone stubborn: she'll dig in. Praise, treats and sniffs win her round",
            3,
          );
        else if (e.from === 'grumpy') this.toast('Miwa is coming round', 1.8);
        break;
      case 'call':
        if (!e.success) this.toast(`She ignores you (${Math.round(e.chance * 100)}%)`, 1.2);
        break;
      case 'praise':
        this.toast('Praise! (bond ↑)', 1.2);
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
    // A bar across the card, the word (and any ▲/▼) on it, right-aligned.
    const x = 36;
    const y = CARD2_Y + 54;
    const w = BAR_W - 180;
    const m = clamp01(this.shownMood);
    const color = lerpColor(MOOD_GRUMPY, MOOD_HAPPY, m);
    this.moodBar
      .clear()
      .roundRect(x, y, w, 16, 8)
      .fill(U.lost)
      .roundRect(x, y, Math.max(16, w * m), 16, 8)
      .fill(color);
    // Where she turns grumpy and where she turns happy: two small notches.
    for (const at of [TUNING.mood.grumpyAt, TUNING.mood.happyAt])
      this.moodBar.rect(x + w * at - 1, y + 2, 2, 12).fill({ color: 0xffffff, alpha: 0.55 });
    const word = moodWord(state);
    if (this.moodWord.text !== word) this.moodWord.text = word;
    this.moodWord.position.set(BAR_W + 36, y + 8);
    this.moodNudgeText.position.set(BAR_W + 36 - this.moodWord.width - 8, y + 8);
    this.moodWord.style.fill = color;
  }

  /** Shopping list: each thing to buy (a picture and its name), ticked off once bought. */
  private updateList(sim: WalkSim, dt: number): void {
    // A small card in the top-right corner: one row per thing, ticked off as it's bought.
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
    const key = sim.list.map((e) => `${e.kind}${e.got}`).join() + n + this.listCollapsed;
    if (key !== this.listKey) {
      this.listKey = key;
      const got = sim.list.filter((e) => e.got).length;
      const folded = this.listCollapsed;
      this.listCount.text = `${got}/${n}  ${folded ? '▸' : '▾'}`;
      this.listCount.style.fill = got === n ? DONE : U.text;
      for (const r of this.listRows) r.visible = !folded;
      this.listIcons.visible = !folded;
      // Wide enough for this walk's longest name ("The Brothers Karamazov").
      sim.list.forEach(
        (e, i) => (this.listRows[i]!.text = itemName(e.kind, sim.seed, this.ownerId)),
      );
      const w = folded
        ? 18 + this.listTitle.width + 22 + this.listCount.width + 16
        : Math.max(LIST_W, 66 + Math.max(...this.listRows.map((r) => r.width)) + 24);
      this.listW = w;
      this.listCount.x = w - 16;
      this.listBg
        .clear()
        .roundRect(0, 0, w, folded ? LIST_FOLDED_H : LIST_TOP + n * LIST_ROW + 12, 16)
        .fill({ color: U.panel, alpha: 0.86 });
      this.listIcons.clear();
      sim.list.forEach((e, i) => {
        const cy = LIST_TOP + i * LIST_ROW + LIST_ROW / 2;
        this.listIcons
          .roundRect(16, cy - 18, 36, 36, 8)
          .fill({ color: e.got ? 0x3d5a4a : 0x2a3236, alpha: 0.9 });
        drawItem(this.listIcons, e.kind, 34, cy + 15, 0.62, 0, sim.seed);
        const name = this.listRows[i]!;
        name.text = itemName(e.kind, sim.seed, this.ownerId);
        name.style.fill = e.got ? DONE : U.text;
        name.alpha = e.got ? 0.8 : 1;
        name.position.set(64, cy);
        if (e.got) {
          // A tick, and the name struck through.
          this.listIcons.circle(50, cy - 15, 9).fill(DONE);
          this.listIcons
            .moveTo(46, cy - 15)
            .lineTo(49, cy - 12)
            .lineTo(54, cy - 19)
            .stroke({ width: 2.5, color: U.panel, cap: 'round', join: 'round' });
          this.listIcons.rect(62, cy - 1, name.width + 4, 2.5).fill({ color: DONE, alpha: 0.8 });
        }
      });
    }
    // The clock: story minutes till she has to be home: amber in the last five, red in
    // the last two (and a pulse each story minute, so you feel it running out).
    const left = sim.minutesLeft;
    const time = sim.won
      ? `Home in time for ${this.reason} ✓`
      : sim.timeUp
        ? `Time for ${this.reason}`
        : `⏱ ${Math.ceil(left)} min till ${this.reason}`;
    const level = sim.won
      ? 'done'
      : left <= LATE_MIN
        ? 'late'
        : left <= LOW_TIME_MIN
          ? 'low'
          : 'ok';
    const color = { done: DONE, late: LATE, low: HURRY, ok: U.text }[level];
    if (this.timer.text !== time || this.clockLevel !== level) {
      this.timer.text = time;
      this.clockLevel = level;
      this.clockW = this.timer.width + 36;
      this.clockBg
        .clear()
        .roundRect(0, -CLOCK_H / 2, this.clockW, CLOCK_H, CLOCK_H / 2)
        .fill({ color: U.panel, alpha: 0.86 });
      if (level === 'late' || level === 'low')
        this.clockBg
          .roundRect(0, -CLOCK_H / 2, this.clockW, CLOCK_H, CLOCK_H / 2)
          .stroke({ width: 2.5, color, alpha: 0.9 });
    }
    this.timer.style.fill = color;
    const hurry = level === 'late' || level === 'low';
    const beat = hurry && !sim.timeUp ? Math.max(0, 1 - (Math.ceil(left) - left) * 4) : 0;
    this.clockPill.scale.set(this.ui * (1 + (level === 'late' ? 0.1 : 0.05) * beat));
    this.list.position.set(this.width - (this.listW + 16) * this.ui, 16 * this.ui);
    // A ring that pops out from the item just ticked off.
    this.tickPop = Math.max(0, this.tickPop - dt / 0.6);
    this.listPulse.clear();
    const at = sim.list.findIndex((e) => e.kind === this.tickKind);
    // Folded, the count itself pops instead.
    this.listCount.scale.set(this.listCollapsed ? 1 + 0.3 * this.tickPop : 1);
    if (this.tickPop > 0 && at >= 0 && !this.listCollapsed) {
      const r = 22 + (1 - this.tickPop) * 18;
      this.listPulse
        .circle(34, LIST_TOP + at * LIST_ROW + LIST_ROW / 2, r)
        .stroke({ width: 3, color: DONE, alpha: this.tickPop });
    }
  }

  /** The walk's over: everything bought in time (a summary card), or out of time. */
  showWin(sim: WalkSim, reason = ''): void {
    if (this.winShown) return;
    const ok = sim.won;
    this.winShown = true;
    const W = WIN_W;
    const H = WIN_H;
    const bg = new Graphics()
      .roundRect(-W / 2, -H / 2, W, H, 28)
      .fill({ color: U.panel, alpha: 0.94 })
      .roundRect(-W / 2, -H / 2, W, H, 28)
      .stroke({ width: 3, color: ok ? DONE : HURRY, alpha: 0.8 });
    const title = label(
      ok
        ? this.ownerId === 'samurai'
          ? 'Training complete!'
          : 'Shopping done!'
        : 'Time to go home',
      52,
      U.text,
      '600',
    );
    title.anchor.set(0.5);
    title.y = -H / 2 + 60;
    const items = new Graphics();
    sim.list.forEach((e, i) => {
      const x = (i - (sim.list.length - 1) / 2) * 110;
      // Out of time, the things not bought are greyed (another day).
      items
        .roundRect(x - 40, -60, 80, 84, 14)
        .fill({ color: e.got ? 0x3d5a4a : 0x2a3236, alpha: 0.9 });
      drawItem(items, e.kind, x, 14, 1.4, 0, sim.seed);
      if (!e.got) items.roundRect(x - 40, -60, 80, 84, 14).fill({ color: U.panel, alpha: 0.55 });
    });
    const got = sim.list.filter((e) => e.got).length;
    const spare = Math.floor(((sim.deadline - sim.wonAt) / sim.deadline) * sim.deadlineMinutes);
    const stats = label(
      ok
        ? `${spare > 0 ? `${spare} min to spare` : 'Just in time'} for ${reason}  ·  Miwa: ${moodWord(sim.shiba.moodState).toLowerCase()}  ·  ♥ ${Math.round(sim.shiba.bond)}`
        : `${got} of ${sim.list.length} bought  ·  the rest another day  ·  Miwa: ${moodWord(sim.shiba.moodState).toLowerCase()}`,
      26,
      U.textDim,
      '600',
    );
    stats.anchor.set(0.5);
    stats.y = 62;
    if (stats.width > W - 64) stats.scale.set((W - 64) / stats.width);
    const button = new Container();
    button.eventMode = 'static';
    button.cursor = 'pointer';
    const bw = 300;
    button.addChild(new Graphics().roundRect(-bw / 2, -30, bw, 60, 30).fill(DONE));
    const bl = label(this.isTouch ? 'New walk' : 'New walk  (Enter)', 26, U.panel, '600');
    bl.anchor.set(0.5);
    button.addChild(bl);
    button.y = H / 2 - 62;
    button.on('pointerdown', (ev) => {
      ev.stopPropagation();
      this.onNewWalk?.();
    });
    this.win.addChild(bg, title, items, stats, button);
    this.win.eventMode = 'static'; // (taps on the card don't walk her)
    this.win.visible = true;
    this.placeWin();
  }

  get winVisible(): boolean {
    return this.winShown;
  }

  toast(text: string, seconds = 1.8): void {
    this.toastText.text = text;
    this.toastTime = seconds;
    this.fitToast();
  }

  /** One line if it fits (shrinking a little if need be), else wrapped. */
  private fitToast(): void {
    const t = this.toastText;
    t.style.wordWrap = false;
    const natural = t.width / t.scale.x; // (unscaled)
    const s = Math.min(this.toastScale, this.toastMaxW / Math.max(1, natural));
    const floor = this.toastScale * 0.8;
    if (s >= floor) {
      t.scale.set(s);
    } else {
      t.scale.set(floor);
      t.style.wordWrap = true;
      t.style.wordWrapWidth = this.toastMaxW / floor;
    }
  }

  private makeButton(spec: ButtonSpec, isTouch: boolean) {
    const c = new Container();
    c.eventMode = 'static';
    c.cursor = 'pointer';
    const ring = new Graphics()
      .circle(0, 0, BUTTON_R)
      .fill({ color: U.button, alpha: 0.85 })
      .circle(0, 0, BUTTON_R)
      .stroke({ width: 3, color: spec.color });
    const cooldown = new Graphics();
    const title = label(spec.title, 19, U.text, '600');
    title.style.fontFamily = KEY_FONT;
    title.style.fontWeight = '700';
    title.anchor.set(0.5);
    // Shrink long names ("Scream") to sit inside the ring.
    const room = BUTTON_R * 2 - 14;
    if (title.width > room) title.scale.set(room / title.width);
    title.y = isTouch ? 0 : -6;
    c.addChild(ring, cooldown, title);
    if (!isTouch) {
      const key = label(spec.key, 12, U.textDim, '600');
      key.style.fontFamily = KEY_FONT;
      key.style.fontWeight = '700';
      key.anchor.set(0.5);
      key.y = 14;
      c.addChild(key);
    }
    const source = (e: FederatedPointerEvent) => `pointer:${e.pointerId}:${spec.action}`;
    c.on('pointerdown', (e) => {
      e.stopPropagation();
      this.input.press(spec.action, source(e));
    });
    const up = (e: FederatedPointerEvent) => this.input.release(spec.action, source(e));
    c.on('pointerup', up);
    c.on('pointerupoutside', up);
    c.on('pointercancel', up);
    this.root.addChild(c);
    return { c, spec, ring, cooldown };
  }
}

const DONE = 0x8fc6a8;
/** Running low on time: warm amber… */
const HURRY = 0xf2b544;
/** …and nearly out: the warning red of her "AAAA!" (asked for; otherwise red is hers). */
const LATE = 0xe0533d;
/** The clock turns amber, then red, with this many story minutes left. */
const LOW_TIME_MIN = 5;
const LATE_MIN = 2;
/** HUD text runs a size up from the design sizes, for reading at a glance. */
const HUD_TEXT = 1.15;
/** Buttons and key hints: Quicksand, a soft rounded print face (loaded in main.ts). */
const KEY_FONT = '"Quicksand", "Helvetica Neue", "Segoe UI", Roboto, Arial, sans-serif';
const WIN_W = 720;
const WIN_H = 360;
/** Shopping list card: width, header height, row height. */
const LIST_W = 260;
const LIST_TOP = 46;
const LIST_ROW = 46;
/** The list card at its longest (the hardest level's list), for laying out round it. */
const LIST_H =
  LIST_TOP + Math.max(...Object.values(TUNING.levels).map((l) => l.count)) * LIST_ROW + 12;
const LIST_FOLDED_H = 42;
/** The clock pill's height. */
const CLOCK_H = 46;
const MOOD_GRUMPY = 0x7d8fa6;
const MOOD_HAPPY = 0xf2c46b;

/** The mood state's word (its effects are in TUNING.mood). */
function moodWord(state: MoodState): string {
  // (Shiba words: aloof and cat-like by default, stubborn when crossed, and the famous
  // shiba smile when she's happy.)
  return state === 'grumpy' ? 'Stubborn' : state === 'happy' ? 'Smiley' : 'Aloof';
}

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
  g.moveTo(x - 6, y - 8)
    .quadraticCurveTo(x - 1, y - 11, x + 4, y - 10)
    .stroke({ width: 1.3, color: O.hairHi, cap: 'round' });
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
  g.poly([x - 12, y - 4, x - 9, y - 17, x - 2, y - 8])
    .fill(PALETTE.shiba.fur)
    .poly([x + 12, y - 4, x + 9, y - 17, x + 2, y - 8])
    .fill(PALETTE.shiba.fur)
    .circle(x, y, 12)
    .fill(PALETTE.shiba.fur)
    .ellipse(x, y + 5, 9, 6)
    .fill(PALETTE.shiba.cream)
    .circle(x, y + 2, 2.2)
    .fill(PALETTE.shiba.nose)
    .circle(x - 4.5, y - 3, 1.5)
    .fill(PALETTE.shiba.nose)
    .circle(x + 4.5, y - 3, 1.5)
    .fill(PALETTE.shiba.nose);
}
