import { Container, Graphics, Rectangle, Text, type FederatedPointerEvent } from 'pixi.js';
import { damp } from '@/core/math';
import { OWNER_IDS, type OwnerId } from '@/scenes/voices';
import { Owner } from '@/sim/Owner';
import { LEVELS, TUNING, type Level } from '@/sim/tuning';
import { OwnerView } from './OwnerView';
import { PALETTE, UI_FONT, UI_FONT_SCALE } from './palette';

const U = PALETTE.ui;
const PICK = 0x8fc6a8; // (the HUD's "done" green: the chosen card and level)

export interface MenuChoice {
  owner: OwnerId;
  level: Level;
}
/** What the player asked for: start / resume the walk, or a new walk with this level. */
export type MenuAction = 'start' | 'resume' | 'newWalk';

const OWNER_CARDS: Record<OwnerId, { title: string; line: string }> = {
  woman: { title: 'The owner', line: 'Warm, chatty, a little teasing' },
  samurai: { title: 'The samurai', line: 'Few words. The Art of War. Soft on Miwa' },
};
const LEVEL_NAMES: Record<Level, string> = { easy: 'Easy', normal: 'Normal', hard: 'Hard' };
const LEVEL_LINES: Record<Level, string> = {
  easy: `${TUNING.levels.easy.count} errands · plenty of time · fewer animals`,
  normal: `${TUNING.levels.normal.count} errands · a fair deadline`,
  hard: `${TUNING.levels.hard.count} errands · a tight deadline · more animals`,
};

const PANEL_W = 1060;
const PANEL_H = 900;
const CARD_W = 400;
const CARD_H = 430;
const PILL_W = 210;
const PILL_H = 64;
const BTN_W = 330;
const BTN_H = 78;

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

interface Card {
  id: OwnerId;
  c: Container;
  bg: Graphics;
  view: OwnerView;
  standIn: Owner;
}
interface Pill {
  id: Level;
  c: Container;
  bg: Graphics;
  text: Text;
}

/**
 * The options screen: who walks Miwa (each owner standing on a card, as they look in
 * the game) and the level. Shown before the first walk and over a paused walk (the
 * portrait on the strength card, O or Esc). Keyboard: ← → owner, ↑ ↓ level, Enter.
 */
export class OptionsMenu {
  readonly root = new Container();
  onChoose: ((choice: MenuChoice, action: MenuAction) => void) | null = null;

  private readonly dim = new Graphics();
  private readonly panel = new Container();
  private readonly cards: Card[] = [];
  private readonly pills: Pill[] = [];
  private readonly levelLine = label('', 24, U.textDim, '400');
  private readonly note = label('', 21, U.strength, '400');
  private readonly hint = label('← → who  ·  ↑ ↓ level  ·  Enter', 19, U.textDim, '400');
  private readonly primary: { c: Container; text: Text };
  private readonly secondary: { c: Container; text: Text };
  private choice: MenuChoice = { owner: 'woman', level: 'normal' };
  /** The level the current walk is on (pause mode): changing it needs a new walk. */
  private walkLevel: Level | null = null;
  private shown = 0;
  private baseScale = 1;
  private wanted = 0;
  private readonly keys = (e: KeyboardEvent) => this.onKey(e);

  constructor() {
    this.root.visible = false;
    this.root.eventMode = 'static';
    this.root.on('pointerdown', (e: FederatedPointerEvent) => e.stopPropagation());
    this.root.addChild(this.dim, this.panel);

    const bg = new Graphics()
      .roundRect(-PANEL_W / 2, 0, PANEL_W, PANEL_H, 32)
      .fill({ color: U.panel, alpha: 0.97 })
      .roundRect(-PANEL_W / 2, 0, PANEL_W, PANEL_H, 32)
      .stroke({ width: 2, color: U.textDim, alpha: 0.18 });
    const title = label('Shiba Walk', 60);
    title.anchor.set(0.5, 0);
    title.y = 34;
    const ask = label("Who's walking Miwa today?", 26, U.textDim, '400');
    ask.anchor.set(0.5, 0);
    ask.y = 112;
    this.panel.addChild(bg, title, ask);

    OWNER_IDS.forEach((id, i) => {
      const c = new Container();
      const cardBg = new Graphics();
      const view = new OwnerView(id);
      view.root.position.set(CARD_W / 2 - 20, CARD_H - 96);
      view.root.scale.set(0.7);
      const name = label(OWNER_CARDS[id].title, 28);
      name.anchor.set(0.5, 0);
      name.position.set(CARD_W / 2, CARD_H - 80);
      const line = label(OWNER_CARDS[id].line, 19, U.textDim, '400');
      line.anchor.set(0.5, 0);
      line.position.set(CARD_W / 2, CARD_H - 42);
      // (The figure stands on the card: clip nothing, but keep it inside by layout.)
      c.addChild(cardBg, view.root, name, line);
      c.position.set((i === 0 ? -1 : 1) * (CARD_W / 2 + 14) - CARD_W / 2, 168);
      c.eventMode = 'static';
      c.cursor = 'pointer';
      c.hitArea = new Rectangle(0, 0, CARD_W, CARD_H);
      c.on('pointertap', () => this.pickOwner(id));
      this.panel.addChild(c);
      this.cards.push({ id, c, bg: cardBg, view, standIn: new Owner() });
    });

    const levelTitle = label('Level', 24, U.textDim, '600');
    levelTitle.anchor.set(0.5, 0);
    levelTitle.y = 628;
    this.panel.addChild(levelTitle);
    LEVELS.forEach((id, i) => {
      const c = new Container();
      const pillBg = new Graphics();
      const text = label(LEVEL_NAMES[id], 26);
      text.anchor.set(0.5);
      text.position.set(PILL_W / 2, PILL_H / 2);
      c.addChild(pillBg, text);
      c.position.set((i - 1) * (PILL_W + 18) - PILL_W / 2, 664);
      c.eventMode = 'static';
      c.cursor = 'pointer';
      c.hitArea = new Rectangle(0, 0, PILL_W, PILL_H);
      c.on('pointertap', () => this.pickLevel(id));
      this.panel.addChild(c);
      this.pills.push({ id, c, bg: pillBg, text });
    });
    this.levelLine.anchor.set(0.5, 0);
    this.levelLine.y = 740;
    this.note.anchor.set(0.5, 0);
    this.note.y = 772;
    this.panel.addChild(this.levelLine, this.note);

    this.primary = this.button(true, () => this.confirm());
    this.secondary = this.button(false, () => this.done('newWalk'));
    this.hint.anchor.set(0.5, 0);
    this.hint.y = PANEL_H + 14;
    this.panel.addChild(this.primary.c, this.secondary.c, this.hint);
  }

  get isOpen(): boolean {
    return this.wanted > 0;
  }

  /**
   * Opens it with the current choice. `walkLevel`: the level of the walk under it
   * (null before the first walk, when the button starts the walk).
   */
  open(choice: MenuChoice, walkLevel: Level | null): void {
    this.choice = { ...choice };
    this.walkLevel = walkLevel;
    this.wanted = 1;
    this.root.visible = true;
    window.addEventListener('keydown', this.keys, true);
    this.refresh();
  }

  update(dt: number): void {
    this.shown = damp(this.shown, this.wanted, 14, dt);
    if (this.wanted === 0 && this.shown < 0.01) this.root.visible = false;
    this.root.alpha = this.shown;
    this.panel.scale.set(this.baseScale * (0.96 + 0.04 * this.shown));
    if (!this.root.visible) return;
    // The owners stand at ease on their cards (breathing, blinking), facing Miwa's way.
    for (const card of this.cards) {
      card.view.update({
        owner: card.standIn,
        movedPx: 0,
        collar: { x: 260, y: -10 },
        tension: 0,
        frameDt: dt,
      });
    }
  }

  resize(width: number, height: number): void {
    this.dim.clear().rect(0, 0, width, height).fill({ color: 0x0e1214, alpha: 0.62 });
    this.root.hitArea = new Rectangle(0, 0, width, height);
    this.baseScale = Math.min(1, (height - 40) / (PANEL_H + 60), (width - 40) / PANEL_W);
    this.panel.scale.set(this.baseScale);
    this.panel.pivot.set(0, (PANEL_H + 40) / 2);
    this.panel.position.set(width / 2, height / 2);
  }

  private pickOwner(id: OwnerId): void {
    this.choice.owner = id;
    this.refresh();
  }

  private pickLevel(id: Level): void {
    this.choice.level = id;
    this.refresh();
  }

  private get levelChanged(): boolean {
    return this.walkLevel !== null && this.walkLevel !== this.choice.level;
  }

  private confirm(): void {
    this.done(this.walkLevel === null ? 'start' : 'resume');
  }

  private done(action: MenuAction): void {
    this.wanted = 0;
    window.removeEventListener('keydown', this.keys, true);
    this.onChoose?.({ ...this.choice }, action);
  }

  private onKey(e: KeyboardEvent): void {
    // The menu has the keyboard while it's open (nothing reaches the walk).
    e.stopPropagation();
    e.preventDefault();
    if (e.repeat) return;
    const owners = OWNER_IDS;
    const oi = owners.indexOf(this.choice.owner);
    const li = LEVELS.indexOf(this.choice.level);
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
        this.pickLevel(LEVELS[Math.min(LEVELS.length - 1, li + 1)]!);
        break;
      case 'ArrowDown':
      case 'KeyS':
        this.pickLevel(LEVELS[Math.max(0, li - 1)]!);
        break;
      case 'Digit1':
      case 'Digit2':
      case 'Digit3':
        this.pickLevel(LEVELS[Number(e.code.slice(5)) - 1]!);
        break;
      case 'Enter':
      case 'Space':
        this.confirm();
        break;
      case 'KeyN':
        if (this.levelChanged) this.done('newWalk');
        break;
      case 'Escape':
      case 'KeyO':
        if (this.walkLevel !== null) this.done('resume');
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
      card.c.alpha = on ? 1 : 0.62;
    }
    for (const pill of this.pills) {
      const on = pill.id === this.choice.level;
      pill.bg
        .clear()
        .roundRect(0, 0, PILL_W, PILL_H, PILL_H / 2)
        .fill({ color: on ? PICK : U.button, alpha: 1 })
        .roundRect(0, 0, PILL_W, PILL_H, PILL_H / 2)
        .stroke({ width: 2, color: on ? PICK : U.textDim, alpha: on ? 1 : 0.25 });
      pill.text.style.fill = on ? U.panel : U.text;
    }
    this.levelLine.text = LEVEL_LINES[this.choice.level];
    const pausing = this.walkLevel !== null;
    const changed = this.levelChanged;
    this.note.text = changed
      ? `This walk stays ${LEVEL_NAMES[this.walkLevel!]}: ${LEVEL_NAMES[this.choice.level]} starts with the next one`
      : '';
    this.primary.text.text = pausing ? 'Resume' : 'Start walk';
    this.secondary.text.text = 'New walk now (N)';
    this.secondary.c.visible = changed;
    const y = 818;
    if (changed) {
      this.primary.c.position.set(-BTN_W - 12, y);
      this.secondary.c.position.set(12, y);
    } else {
      this.primary.c.position.set(-BTN_W / 2, y);
    }
    this.note.visible = changed;
    this.levelLine.visible = true;
    this.hint.text = pausing
      ? '← → who  ·  ↑ ↓ level  ·  Enter / Esc to resume'
      : '← → who  ·  ↑ ↓ level  ·  Enter to start';
  }

  private button(main: boolean, run: () => void): { c: Container; text: Text } {
    const c = new Container();
    const g = new Graphics()
      .roundRect(0, 0, BTN_W, BTN_H, BTN_H / 2)
      .fill({ color: main ? U.strength : U.buttonHi, alpha: 1 });
    const text = label('', 28, main ? U.panel : U.text, '600');
    text.anchor.set(0.5);
    text.position.set(BTN_W / 2, BTN_H / 2);
    c.addChild(g, text);
    c.eventMode = 'static';
    c.cursor = 'pointer';
    c.hitArea = new Rectangle(0, 0, BTN_W, BTN_H);
    c.on('pointertap', run);
    return { c, text };
  }
}
