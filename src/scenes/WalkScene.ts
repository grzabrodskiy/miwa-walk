import { BlurFilter, Container, Point, Sprite } from 'pixi.js';
import { clamp, clamp01, damp, lerp, smoothstep } from '@/core/math';
import type { InputManager } from '@/input/InputManager';
import { TUNING } from '@/sim/tuning';
import { createSnapshot, type BehaviorId, type InputFrame, type SimEvent } from '@/sim/types';
import { WalkSim } from '@/sim/WalkSim';
import { itemName, itemPhrase, SHOP_ITEMS } from '@/view/shopItems';
import { type ShopKind, doorAt, FACADE_CHUNK_M } from '@/sim/street';
import { BirdView } from '@/view/BirdView';
import { CatView } from '@/view/CatView';
import { doorBeat, DOORSTEP, INSIDE_BEATS } from '@/view/doorChoreo';
import { DoorView } from '@/view/DoorView';
import { RainView } from '@/view/RainView';
import { Dust } from '@/view/Dust';
import { NpcDogView } from '@/view/NpcDogView';
import { Hud } from '@/view/Hud';
import { LeashView } from '@/view/LeashView';
import { OwnerView } from '@/view/OwnerView';
import { PALETTE } from '@/view/palette';
import { ParallaxLayer } from '@/view/ParallaxLayer';
import { GROUND_Y, laneScale, laneY, OWNER_ANCHOR, PX_PER_M } from '@/view/projection';
import { ShibaView } from '@/view/ShibaView';
import {
  buildClouds,
  facadeBuilder,
  shopFor,
  buildFar,
  buildForeground,
  groundBuilder,
  GROUND_CHUNK_M,
  buildMid,
} from '@/view/streetGraybox';
import { verticalGradient, vignette } from '@/view/textures';
import type { Scene } from './Scene';

export interface WalkSceneOptions {
  seed: number;
  input: InputManager;
  isTouch: boolean;
  /** The player wants another walk (from the win card). */
  onNewWalk?: () => void;
}

/**
 * One walk: owns the deterministic sim and its presentation.
 * Sim runs at a fixed rate in fixedUpdate; render() interpolates and animates.
 */
export class WalkScene implements Scene {
  readonly root = new Container();
  readonly sim: WalkSim;

  private readonly sky = new Sprite(
    verticalGradient([
      [0, PALETTE.skyTop],
      [1, PALETTE.skyBottom],
    ]),
  );
  private readonly world = new Container();
  private readonly actors = new Container({ sortableChildren: true });
  private readonly layers: ParallaxLayer[];
  private readonly foreground: ParallaxLayer;
  private readonly vignette = new Sprite(vignette());
  private readonly owner = new OwnerView();
  private readonly shiba = new ShibaView();
  private readonly leash = new LeashView();
  private readonly rain = new RainView();
  private readonly door = new DoorView();
  private doorStepPhase = 0;
  private lastVisitEager = false;
  /** Inside a shop: sideways offset toward the window (px) and a facing override. */
  private ownerShiftPx = 0;
  private lastOwnerShiftPx = 0;
  private ownerFacing: -1 | 1 | null = null;
  private readonly dust = new Dust();
  /** Camera trauma 0..1; shake = trauma^2 (Eiserloh, GDC 2016). */
  private trauma = 0;
  /** Visual taut blend for the rope (0 = rest length, 1 = exactly the hand-collar gap). */
  private ropeTaut = 0;
  private shakeTime = 0;
  private readonly hud: Hud;

  private readonly prev = createSnapshot();
  private readonly curr = createSnapshot();
  private cameraX = 0;
  /** Owner's screen anchor; slides across when she turns so there's room ahead. */
  private anchor: number = OWNER_ANCHOR;
  private lastOwnerPx = 0;
  private lastShibaPx = 0;
  private viewW = 1920;
  private viewH = 1080;
  private readonly callBag = new LineBag(CALL_LINES);
  private readonly praiseBag = new LineBag(PRAISE_LINES);
  private readonly exitBags = new Map<ShopKind, LineBag>();
  private readonly eagerBag = new LineBag(EAGER_EXIT_LINES);
  private readonly pullBag = new LineBag(PULL_LINES);
  private readonly balkBag = new LineBag(BALK_LINES);
  private readonly giveUpBag = new LineBag(GIVE_UP_LINES);
  private readonly catViews = new Map<number, CatView>();
  private readonly birdViews = new Map<number, BirdView>();
  private readonly dogViews = new Map<number, NpcDogView>();
  private readonly noseA = new Point();
  private readonly noseB = new Point();
  private readonly sniffPoint = new Point();
  private readonly hand = new Point();
  private readonly collar = new Point();
  private readonly handleTmp = new Point();
  /** What's in her basket, in the order she bought it. */
  private readonly basket: ShopKind[] = [];
  private boughtThisVisit: ShopKind | null = null;
  private soldOutThisVisit: ShopKind | null = null;
  private readonly boughtBags = new Map<ShopKind, LineBag>();
  /** Out of what she came for: never mind, it's an excuse for more walk. */
  private readonly soldOutBag = new LineBag([
    "Out of {item}! No worries, we'll find another {shop}.",
    'No {item} here. Another {shop}, Miwa. Onward!',
    "They'd just sold the last {item}. That's fine, more walk for us!",
    'No {item} today? Not to worry. Off we go!',
  ]);
  private winDelay = 0;
  /** A second line she says once the first has landed (seconds to wait). */
  private nextLine: { text: string; wait: number } | null = null;
  private readonly animalBags = new Map<string, LineBag>();
  /** A friendly dog was just spotted: her line follows Miwa's reaction. */
  private dogPending = false;
  /** The latest thing she'd have said in the shop, for when they're out. */
  private heldLine: string | null = null;
  private readonly fedBags = new Map<ShopKind, LineBag>();
  private readonly rainStartBag = new LineBag(RAIN_START_LINES);
  private readonly rainStopBag = new LineBag(RAIN_STOP_LINES);
  private readonly onNewWalk: (() => void) | null;
  /** What they have to be home for (picked per walk): "25 minutes till your nap". */
  private readonly reason: (typeof DEADLINE_REASONS)[number];
  private readonly doneBag = new LineBag(DONE_LINES);
  private readonly timeUpBag = new LineBag(TIME_UP_LINES);
  private readonly warnBag = new LineBag(TIME_WARN_LINES);
  private readonly cover = { x0: 0, x1: 0, y: 0 };

  constructor(opts: WalkSceneOptions) {
    this.sim = new WalkSim({ seed: opts.seed });
    this.reason = DEADLINE_REASONS[Math.abs(opts.seed) % DEADLINE_REASONS.length]!;
    this.sim.snapshotInto(this.prev);
    this.sim.snapshotInto(this.curr);

    const s = opts.seed;
    this.layers = [
      new ParallaxLayer(0.04, 1600, s ^ 0x1, buildClouds),
      new ParallaxLayer(0.15, 1400, s ^ 0x2, buildFar),
      new ParallaxLayer(0.45, 900, s ^ 0x3, buildMid),
      new ParallaxLayer(1, FACADE_CHUNK_M * PX_PER_M, s ^ 0x4, facadeBuilder(s)),
      new ParallaxLayer(1, GROUND_CHUNK_M * PX_PER_M, s ^ 0x5, groundBuilder(s)),
    ];
    this.foreground = new ParallaxLayer(1.35, 2000, s ^ 0x6, buildForeground);
    this.foreground.container.filters = [new BlurFilter({ strength: 6, quality: 3 })];

    for (const layer of this.layers) this.world.addChild(layer.container);
    this.owner.root.zIndex = 10;
    this.shiba.root.zIndex = 11;
    this.leash.graphics.zIndex = 100;
    // In front of the actors: skid dust kicks up around paws and heels, it isn't hidden by them.
    this.dust.container.zIndex = 40;
    // Shop door and window glass: behind everyone on the street, in front of anyone inside.
    this.door.panel.zIndex = 7.5;
    this.actors.addChild(
      this.door.panel,
      this.dust.container,
      this.owner.root,
      this.shiba.root,
      this.leash.graphics,
    );
    this.world.addChild(
      this.door.root,
      this.rain.ground,
      this.actors,
      this.door.prompt,
      this.foreground.container,
      this.rain.front,
    );

    this.hud = new Hud(opts.input, opts.isTouch);
    this.hud.onNewWalk = opts.onNewWalk ?? null;
    this.hud.reason = this.reason.shown;
    this.onNewWalk = opts.onNewWalk ?? null;
    this.root.addChild(this.sky, this.rain.sky, this.world, this.vignette, this.hud.root);
  }

  enter(): void {
    const min = this.sim.deadlineMinutes;
    this.hud.toast(
      `Shopping day! ${this.sim.list.length} things to buy · ${min} min till ${this.reason.shown}`,
      3.5,
    );
    this.owner.say(this.fill(pick(START_LINES)), 2.6);
  }

  exit(): void {}

  fixedUpdate(dt: number, input: InputFrame): void {
    if (this.hud.winVisible && input.enterPressed && this.onNewWalk) {
      this.onNewWalk();
      return;
    }
    this.sim.snapshotInto(this.prev);
    this.sim.step(dt, input);
    this.sim.snapshotInto(this.curr);
  }

  render(frameDt: number, alpha: number): void {
    for (const e of this.sim.drainEvents()) {
      this.hud.onEvent(e);
      this.shiba.onEvent(e);
      if (e.type === 'dogBark') this.dogViews.get(e.id)?.onBark();
      if (e.type === 'tug') this.owner.tugKick(this.sim.shiba.x > this.sim.owner.x);
      this.ownerSpeech(e);
      this.shopEvent(e);
      this.clockEvent(e);
      this.animalLine(e);
      if (e.type === 'rainStart') this.speak(this.rainStartBag.next(), 2.2);
      if (e.type === 'rainStop') this.speak(this.rainStopBag.next(), 2.2);
      if (e.type === 'shakeOff') this.rain.shakeSpray(this.sim.shiba.x, this.shiba.root.y - 70);
      if (e.type === 'scream') this.trauma = Math.min(1, this.trauma + 0.3);
      if (e.type === 'leashSnap') {
        this.owner.snapJolt(e.shibaAhead, e.intensity);
        this.leash.twang(e.intensity);
        this.trauma = Math.min(1, this.trauma + 0.15 + 0.35 * e.intensity);
      }
    }

    const ownerX = lerp(this.prev.ownerX, this.curr.ownerX, alpha);
    const shibaX = lerp(this.prev.shibaX, this.curr.shibaX, alpha);
    // Owner and Miwa share one walking line on the sidewalk (no lane changes).
    const ownerLane = WALK_LANE;
    const shibaLane = WALK_LANE;

    // Camera: owner stays near her anchor; a small look-toward-shiba keeps both framed.
    const lookAhead = clamp((shibaX - ownerX) * 0.2, -0.35, 0.35);
    this.cameraX = frameDt > 0 ? damp(this.cameraX, ownerX + lookAhead, 3, frameDt) : this.cameraX;
    const anchorTarget = this.sim.owner.heading > 0 ? OWNER_ANCHOR : 1 - OWNER_ANCHOR;
    if (frameDt > 0) this.anchor = damp(this.anchor, anchorTarget, 1.6, frameDt);
    const anchorX = this.viewW * this.anchor;
    const cameraPx = this.cameraX * PX_PER_M;
    for (const layer of this.layers) layer.update(cameraPx, anchorX, this.viewW);
    this.foreground.update(cameraPx, anchorX, this.viewW);

    const ownerPx = ownerX * PX_PER_M;
    const shibaPx = shibaX * PX_PER_M;
    place(this.owner.root, anchorX + ownerPx - cameraPx, ownerLane);
    place(this.shiba.root, anchorX + shibaPx - cameraPx, shibaLane);
    this.owner.root.zIndex = 10 + ownerLane * 10;
    this.shiba.root.zIndex = 11 + shibaLane * 10;
    this.placeCats(anchorX, cameraPx, alpha, frameDt);
    this.placeBirds(anchorX, cameraPx, alpha, frameDt);
    this.placeDogs(anchorX, cameraPx, shibaX, frameDt);
    // Leash runs just behind Miwa: it reads as clipped to the collar ring on her far side
    // instead of cutting across her body.
    this.leash.graphics.zIndex = this.shiba.root.zIndex - 0.5;
    this.placeAtDoor(anchorX, cameraPx, frameDt);

    if (frameDt > 0) {
      this.shiba.update(this.sim.shiba, shibaPx - this.lastShibaPx, frameDt);
      this.shiba.collarPosition(this.actors, this.collar);
      this.owner.update({
        owner: this.sim.owner,
        movedPx: ownerPx + this.ownerShiftPx - this.lastOwnerPx,
        facing: this.ownerFacing ?? undefined,
        // Walking over to the shop window and back is the scene's doing, not the sim's.
        scriptedVelocity: this.sim.visit
          ? (this.ownerShiftPx - this.lastOwnerShiftPx) / PX_PER_M / frameDt
          : undefined,
        collar: this.collar,
        tension: this.sim.leash.tension,
        frameDt,
      });
      this.owner.handPosition(this.actors, this.hand);
      // Visual rope length follows the gameplay leash: when the sim says taut, the
      // rope is exactly as long as the hand-collar gap, so it's perfectly straight.
      const restPx = TUNING.leash.length * PX_PER_M * laneScale(ownerLane) + 4;
      const gap = Math.hypot(this.collar.x - this.hand.x, this.collar.y - this.hand.y);
      // Fast blend (~40 ms) so the slack-to-taut snap reads as a snap, not a pop.
      this.ropeTaut = damp(this.ropeTaut, this.sim.leash.taut ? 1 : 0, 25, frameDt);
      const lengthPx = lerp(restPx, Math.min(restPx, gap), this.ropeTaut);
      this.leash.update(
        {
          ax: this.hand.x,
          ay: this.hand.y,
          bx: this.collar.x,
          by: this.collar.y,
          floorA: this.owner.root.y,
          floorB: this.shiba.root.y,
        },
        lengthPx,
        this.sim.leash.tension,
        frameDt,
        this.ropeTaut,
      );
      this.shiba.setWetness(
        this.sim.weather.raining && !this.sim.sheltered ? this.sim.weather.intensity : 0,
      );
      // She folds the umbrella to go through a door, and puts it back up outside.
      this.owner.setRain(this.sim.visit ? 0 : this.sim.weather.intensity, this.sim.sharingUmbrella);
      const umbrella = this.owner.umbrellaCover(this.cover) ? this.cover : null;
      if (umbrella) {
        // Global → world-container coordinates (the world shakes and is bottom-aligned).
        umbrella.x0 -= this.world.x;
        umbrella.x1 -= this.world.x;
        umbrella.y -= this.world.y;
      }
      this.rain.update({
        umbrella,
        intensity: this.sim.weather.intensity,
        anchorX,
        cameraPx,
        viewW: this.viewW,
        viewTop: 1080 - this.viewH,
        seed: this.sim.seed,
        dt: frameDt,
      });
      this.updateDust(frameDt);
      this.updateShake(frameDt);
      this.hud.update(this.sim, frameDt);
      // Anything she wanted to say in the shop waits until they're back out.
      if (this.heldLine && !this.inShop && !this.nextLine) {
        this.nextLine = { text: this.heldLine, wait: 2.6 };
        this.heldLine = null;
      }
      if (this.winDelay > 0 && !this.inShop && !this.heldLine) {
        this.winDelay -= frameDt;
        if (this.winDelay <= 0) this.hud.showWin(this.sim, this.reason.shown);
      }
      if (this.nextLine && (this.nextLine.wait -= frameDt) <= 0) {
        this.owner.say(this.nextLine.text, 2.2);
        this.nextLine = null;
      }
    }
    this.lastOwnerPx = ownerPx + this.ownerShiftPx;
    this.lastOwnerShiftPx = this.ownerShiftPx;
    this.lastShibaPx = shibaPx;
  }

  /**
   * Shop errands. The sim is 1D and scripted; the choreography (view/doorChoreo.ts)
   * turns its phase clock into a proper entrance and exit: she turns to the door,
   * steps up, opens it and walks in away from us; Miwa trots in after her; later
   * they come out toward us and turn back to the street. Depth = up the sidewalk to
   * the doorstep, then into the dim shop (smaller, darker, clipped by the doorway).
   */
  private placeAtDoor(anchorX: number, cameraPx: number, frameDt: number): void {
    const { sim } = this;
    const visit = sim.visit;
    const near = visit ? null : sim.doorNearby;
    const chunk = visit?.chunk ?? near?.chunk;
    if (chunk !== undefined) {
      const x0 = doorAt(sim.seed, chunk).x0;
      this.door.setDoor(sim.seed, chunk, anchorX + x0 * PX_PER_M - cameraPx);
    }
    // Bought inside: into the basket there and then (you see it on her arm as she comes
    // out); the list ticks it off once they're back on the street.
    // Into the basket as her hand comes down from the shelf.
    const dropped =
      visit?.phase === 'out' ||
      (visit?.phase === 'inside' && visit.t >= INSIDE_BEATS.drop[0] + 0.25);
    if (
      visit?.buying &&
      dropped &&
      this.basket.at(-1) !== visit.kind &&
      !this.basket.includes(visit.kind)
    ) {
      this.basket.push(visit.kind);
      this.owner.setBasket(this.basket);
    }
    const beat = doorBeat(visit);
    // Just the shop: which ones are worth going into is the shopping list's job.
    const label = near ? `▲ Enter ${shopFor(near.chunk).name}` : null;
    if (frameDt > 0) this.door.update(beat?.door ?? 0, beat?.lit ?? 0, label, frameDt);
    // Inside, the beats assume the window is to the right; mirror them if it's left.
    const wd = this.door.windowDir;
    const mirrorYaw = (y: number) =>
      wd > 0 ? y : Math.atan2(Math.sin(Math.PI - y), Math.cos(Math.PI - y));
    // Where they stand at the window: her in the far pane, Miwa in the near one (clear of
    // the centre bar).
    const spot = Math.abs(this.door.windowOffsetPx);
    // Coming out she stands aside (behind where they're heading) to let Miwa past.
    const heading = sim.owner.heading;
    this.ownerShiftPx =
      wd * (beat?.ownerShift ?? 0) * (spot + 0.45 * PX_PER_M) -
      heading * (beat?.ownerAside ?? 0) * OWNER_ASIDE_PX;
    const shibaShiftPx = wd * (beat?.shibaShift ?? 0) * (spot - 0.3 * PX_PER_M);
    this.ownerFacing = beat?.ownerFacing ? ((beat.ownerFacing * wd) as -1 | 1) : null;
    this.owner.root.x += this.ownerShiftPx;
    this.shiba.root.x += shibaShiftPx;

    if (beat?.ownerView) this.doorStepPhase += beat.ownerWalk * frameDt * DOOR_STEPS_PER_S;
    // Coming out she angles off toward the open side of the doorway as she slips past.
    const outAngle =
      visit?.phase === 'out'
        ? heading * 0.5 * smoothstep(clamp01((visit.t - TUNING.shops.outAsideAt) / 0.4))
        : 0;
    this.shiba.setYawOverride(beat?.shibaYaw != null ? mirrorYaw(beat.shibaYaw) - outAngle : null);
    this.shiba.setDepthWalk(beat?.shibaWalk ?? 0);

    const walkers = [
      { root: this.owner.root, d: beat?.ownerDepth ?? 0, mask: this.door.ownerMask, z: 10 },
      { root: this.shiba.root, d: beat?.shibaDepth ?? 0, mask: this.door.shibaMask, z: 11 },
    ];
    let anyClipped = false;
    for (const { root, d, mask, z } of walkers) {
      if (d <= 0) {
        root.mask = null;
        mask.visible = false; // an unused mask would draw as a plain white rect
        root.tint = 0xffffff;
        continue;
      }
      // Up the sidewalk to the doorstep…
      const a = smoothstep(clamp01(d / DOORSTEP));
      // …then into the shop: further back reads higher on screen, smaller and dimmer.
      const u = Math.max(0, (d - DOORSTEP) / (1 - DOORSTEP));
      // Perspective past the doorstep: size falls off with distance and feet climb
      // toward a horizon at her head height, so her head stays level (no sinking).
      const insideScale =
        lerp(DOORSTEP_SCALE, INSIDE_SCALE, Math.min(u, 1)) * (1 - 0.08 * Math.max(0, u - 1));
      const k = insideScale / DOORSTEP_SCALE;
      root.y =
        u > 0
          ? INSIDE_HORIZON_Y + (DOORSTEP_Y - INSIDE_HORIZON_Y) * k
          : lerp(laneY(WALK_LANE), DOORSTEP_Y, a);
      root.scale.set(u > 0 ? insideScale : lerp(laneScale(WALK_LANE), DOORSTEP_SCALE, a));
      root.tint = lerpColor(0xffffff, INSIDE_TINT, Math.min(u, 1));
      // Deeper is further back: behind the door panel and window glass (z 7.5) once inside.
      root.zIndex = z + 10 - d * 15;
      // Past the threshold the doorway and window frame them (the wall hides the rest).
      const clipped = d > DOORSTEP + 0.02;
      root.mask = clipped ? mask : null;
      mask.visible = clipped; // (Pixi reports "no mask" as undefined, so track it ourselves)
      anyClipped ||= clipped;
    }
    // Owner: front/back view with a hand on the door handle, wherever the swing has
    // taken it (placed after the walkers, so it's in her final position and scale).
    // Going in, the handle is on her near side as she faces the door. Coming out she
    // pulls the door toward her and it swings to the hinge side, so that hand holds it
    // and the leash moves to the other one (swapped inside, while she's out of view).
    if (beat?.ownerView) {
      const hs = this.door.handleSide;
      const doorHand = (visit?.phase === 'in' ? hs : -hs) as -1 | 1;
      const handle = this.owner.toFacingLocal(
        this.door.root.toGlobal(this.door.handlePoint(beat.door), this.handleTmp),
        this.handleTmp,
      );
      // Going in, the door swings inward and the handle sweeps across toward the
      // hinge, past her middle. People don't follow it round: they push and let go,
      // so the hand stays on its own side (never crossing behind her back) and lets
      // go as the handle passes in front of her.
      let grip = beat.reach;
      let gripX = handle.x;
      if (visit?.phase === 'in') {
        const across = doorHand * handle.x; // + on her door-hand side
        grip *= smoothstep(clamp01(across / PUSH_LET_GO));
        gripX = doorHand * Math.max(across, PUSH_HAND_MIN_X);
      }
      // Browsing, her free hand goes up to the shelf in front of her instead.
      const shelf = beat.shelf ?? 0;
      const reach =
        shelf > 0
          ? { side: doorHand, x: doorHand * SHELF_REACH.x, y: SHELF_REACH.y, amount: shelf }
          : // (The grip sits a little below the wrist: see OwnerFacing's hand.)
            { side: doorHand, x: gripX, y: handle.y - 9, amount: grip };
      this.owner.setFacingPose({
        view: beat.ownerView,
        phase: this.doorStepPhase,
        walk: beat.ownerWalk,
        reach,
        leashSide: -doorHand as -1 | 1,
        blink: false,
      });
    } else {
      this.owner.setFacingPose(null);
    }
    // The leash goes in with them, clipped the same way.
    this.leash.graphics.mask = anyClipped ? this.door.leashMask : null;
    this.door.leashMask.visible = anyClipped;
    this.leash.graphics.zIndex = this.shiba.root.zIndex - 0.5;
  }

  private shopEvent(e: SimEvent): void {
    const v = this.sim.visit;
    if (v) this.lastVisitEager = v.eager === true;
    if (e.type === 'shopEnter' && v) this.hud.toast(`Popping into ${shopFor(v.chunk).name}`, 2);
    if (e.type === 'enterBlocked')
      this.hud.toast("Miwa won't come in right now. Settle her first", 2);
    if (e.type === 'bought') this.boughtThisVisit = e.kind; // (ticked off as they come out)
    if (e.type === 'soldOut') this.soldOutThisVisit = e.kind;
    if (e.type === 'shopExit') {
      const bought = this.boughtThisVisit;
      const soldOut = this.soldOutThisVisit;
      this.boughtThisVisit = this.soldOutThisVisit = null;
      // Somebody in there fed Miwa: she says so (after the shopping line, if there is one).
      const fedLine = e.fed
        ? this.lineFor(this.fedBags, e.kind, FED_LINES[e.kind] ?? FED_ANY)
        : null;
      if (this.sim.won && !this.hud.winVisible) {
        this.owner.say(this.fill(this.doneBag.next()), 2.4);
        this.winDelay = 1.8; // let her line land, then the card
      } else if (bought) {
        // Pleased with what she got (a fresh line each time).
        const line = this.lineFor(this.boughtBags, bought, BOUGHT_LINES[bought]);
        this.owner.say(line.replace('{item}', itemName(bought, this.sim.seed)), 2.4);
        if (fedLine) this.nextLine = { text: fedLine, wait: 2.6 };
      } else if (soldOut) {
        const line = this.soldOutBag
          .next()
          .replace('{item}', itemPhrase(soldOut, this.sim.seed))
          .replace('{shop}', SHOP_ITEMS[soldOut].shop);
        this.owner.say(line, 2.6);
        if (fedLine) this.nextLine = { text: fedLine, wait: 2.8 };
      } else if (fedLine) {
        this.owner.say(fedLine, 2.2);
      } else {
        // A dig at whatever Miwa got up to in there (a fresh line each time).
        let bag = this.exitBags.get(e.kind);
        if (!bag) this.exitBags.set(e.kind, (bag = new LineBag(EXIT_LINES[e.kind])));
        const eager = this.lastVisitEager && Math.random() < 0.4;
        this.owner.say(eager ? this.eagerBag.next() : bag.next(), 2);
      }
      const left = this.sim.list.filter((x) => !x.got).length;
      const gift = bought
        ? `${itemName(bought, this.sim.seed)} in the basket · ${left > 0 ? `${left} to go` : 'list done!'}`
        : soldOut
          ? `No ${itemPhrase(soldOut, this.sim.seed)} here · another ${SHOP_ITEMS[soldOut].shop} will have it`
          : e.fed && e.gift === 'browse'
            ? null
            : SHOP_TOASTS[e.gift];
      const toast = [
        gift,
        e.fed ? 'Miwa got a little treat (mood ↑)' : null,
        this.lastVisitEager ? 'she asked to go in (mood ↑)' : null,
      ]
        .filter(Boolean)
        .join(' · ');
      this.hud.toast(toast, 2.6);
    }
    if (e.type === 'shopPull') {
      this.owner.say(this.pullBag.next());
      this.hud.toast(`Miwa wants into ${shopFor(e.chunk).name}! ▲ go in, or tug her on`, 2.6);
    }
    if (e.type === 'shopBalk') {
      this.owner.say(this.balkBag.next());
      this.hud.toast("Miwa won't go in. A treat (T) might change her mind, or walk on", 3);
    }
    if (e.type === 'shopGiveUp') this.owner.say(this.giveUpBag.next());
  }

  /** The clock: a nudge when it's getting late; out of time, home (the card follows). */
  private clockEvent(e: SimEvent): void {
    if (e.type === 'timeWarn') {
      this.speak(this.fill(this.warnBag.next(), e.minutesLeft), 2.2);
      this.hud.toast(`${e.minutesLeft} minutes till ${this.reason.shown}`, 2);
    }
    if (e.type === 'timeUp') {
      this.speak(this.fill(this.timeUpBag.next()), 3);
      this.winDelay = 2.4;
    }
  }

  /**
   * She chats about the animals they meet (a fresh line each time). A friendly dog's
   * line waits for Miwa's verdict (the reaction that follows dogSpotted).
   */
  private animalLine(e: SimEvent): void {
    const say = (key: keyof typeof ANIMAL_LINES) => {
      let bag = this.animalBags.get(key);
      if (!bag) this.animalBags.set(key, (bag = new LineBag(ANIMAL_LINES[key])));
      this.speak(bag.next(), 2);
    };
    if (e.type === 'catSpotted') say(e.ignored ? 'catIgnored' : 'cat');
    if (e.type === 'birdsSpotted') say(e.ignored ? 'birdsIgnored' : 'birds');
    if (e.type === 'dogSpotted') {
      if (e.temperament === 'yappy') say('yappy');
      else this.dogPending = true;
    } else if (e.type === 'reaction' && this.dogPending) {
      this.dogPending = false;
      if (e.feeling === 'love' || e.feeling === 'curious') say('greet');
      else if (e.feeling === 'wary') say('bigDog');
      else say('dogIgnored');
    }
  }

  /** In a shop (going in, inside, or still in the doorway coming out). */
  private get inShop(): boolean {
    const p = this.sim.visit?.phase;
    return p === 'in' || p === 'inside' || p === 'out';
  }

  /** She says it now, or (in a shop: she keeps quiet in there) once they're out. */
  private speak(text: string, seconds: number): void {
    if (this.inShop) this.heldLine = text;
    else this.owner.say(text, seconds);
  }

  /** A clock line with this walk's numbers and reason filled in. */
  private fill(line: string, minutes = this.sim.deadlineMinutes): string {
    return line.replace('{min}', String(minutes)).replace('{reason}', this.reason.said);
  }

  /** The next line from a per-kind rotating set. */
  private lineFor(bags: Map<ShopKind, LineBag>, kind: ShopKind, lines: readonly string[]): string {
    let bag = bags.get(kind);
    if (!bag) bags.set(kind, (bag = new LineBag(lines)));
    return bag.next();
  }

  /** The owner's spoken verbs get her speech bubble (Miwa answers in hers). */
  private ownerSpeech(e: SimEvent): void {
    if (e.type === 'call') this.owner.say(this.callBag.next());
    else if (e.type === 'praise') this.owner.say(this.praiseBag.next());
    else if (e.type === 'treat') this.owner.say(TREAT_LINES[e.kind]);
  }

  /** Cat views exist only while their cat is on screen (and not gone). */
  private placeCats(anchorX: number, cameraPx: number, alpha: number, frameDt: number): void {
    for (const cat of this.sim.cats) {
      let view = this.catViews.get(cat.id);
      const sx = anchorX + lerp(cat.prevX, cat.x, alpha) * PX_PER_M - cameraPx;
      if (cat.state === 'gone' || sx < -300 || sx > this.viewW + 300) {
        if (view) {
          view.root.destroy({ children: true });
          this.catViews.delete(cat.id);
        }
        continue;
      }
      if (!view) {
        view = new CatView(cat.id);
        this.catViews.set(cat.id, view);
        this.actors.addChild(view.root);
      }
      place(view.root, sx, CAT_LANE);
      view.root.zIndex = 10 + CAT_LANE * 10;
      if (frameDt > 0) view.update(cat, Math.abs(cat.x - this.sim.shiba.x), frameDt);
    }
  }

  /** Pigeons on the pavement, in front of the walkers: views only while on screen. */
  private placeBirds(anchorX: number, cameraPx: number, alpha: number, frameDt: number): void {
    for (const birds of this.sim.birds) {
      let view = this.birdViews.get(birds.id);
      const sx = anchorX + lerp(birds.prevX, birds.x, alpha) * PX_PER_M - cameraPx;
      if (birds.state === 'gone' || sx < -400 || sx > this.viewW + 400) {
        if (view) {
          view.root.destroy({ children: true });
          this.birdViews.delete(birds.id);
        }
        continue;
      }
      if (!view) {
        view = new BirdView(birds.id, birds.traits.count);
        this.birdViews.set(birds.id, view);
        this.actors.addChild(view.root);
      }
      place(view.root, sx, BIRD_LANE);
      view.root.zIndex = 10 + BIRD_LANE * 10;
      if (frameDt > 0) view.update(birds, Math.abs(birds.x - this.sim.shiba.x), frameDt);
    }
  }

  /** Tied-up dogs: views exist only while on screen. */
  private placeDogs(anchorX: number, cameraPx: number, shibaX: number, frameDt: number): void {
    const { shiba } = this.sim;
    let sniffing = false;
    for (const dog of this.sim.dogs) {
      let view = this.dogViews.get(dog.id);
      const sx = anchorX + dog.x * PX_PER_M - cameraPx;
      if (sx < -300 || sx > this.viewW + 300) {
        if (view) {
          view.root.destroy({ children: true });
          this.dogViews.delete(dog.id);
        }
        continue;
      }
      if (!view) {
        view = new NpcDogView(dog);
        this.dogViews.set(dog.id, view);
        this.actors.addChild(view.root);
      }
      place(view.root, sx, CAT_LANE);
      view.root.zIndex = 10 + CAT_LANE * 10;
      const greeting =
        shiba.behavior === 'greet' && shiba.phase === 'active' && shiba.lookX === dog.x;
      // Nose to nose: once she's at the nose spot, both aim for the point between their noses.
      const close = greeting && Math.abs(shiba.x - dog.noseSpot(shiba.x)) < 0.3;
      if (close) {
        view.noseGlobal(this.noseA);
        this.shiba.noseGlobal(this.noseB);
        this.sniffPoint.set((this.noseA.x + this.noseB.x) / 2, (this.noseA.y + this.noseB.y) / 2);
        sniffing = true;
      }
      view.sniffAt(close ? this.sniffPoint : null);
      if (frameDt > 0) view.update(shibaX - dog.x, greeting, frameDt);
    }
    this.shiba.sniffAt(sniffing ? this.sniffPoint : null);
  }

  private updateDust(dt: number): void {
    const { shiba, owner } = this.sim;
    const sv = shiba.actualVelocity;
    if (this.shiba.isSkidding(shiba) && Math.abs(sv) > 0.12) {
      const s = this.shiba.root.scale.x;
      for (const local of this.shiba.skidPoints(shiba)) {
        const px = local * shiba.facing;
        this.dust.stream(
          this.shiba.root.x + px * s,
          this.shiba.root.y - 4,
          Math.max(8, 30 * Math.abs(sv)),
          -Math.sign(sv),
          dt,
          s,
        );
      }
    }
    // Owner dragged while not walking: heels scuff.
    if (!owner.walking && Math.abs(owner.actualVelocity) > 0.25) {
      const s = this.owner.root.scale.x;
      this.dust.stream(
        this.owner.root.x,
        this.owner.root.y - 4,
        10 * Math.abs(owner.actualVelocity),
        -Math.sign(owner.actualVelocity),
        dt,
        s,
      );
    }
    this.dust.update(dt);
  }

  private updateShake(dt: number): void {
    this.trauma = Math.max(0, this.trauma - dt * 1.8);
    this.shakeTime += dt;
    const k = this.trauma * this.trauma;
    const t = this.shakeTime;
    this.world.x = 14 * k * (Math.sin(t * 47) * 0.6 + Math.sin(t * 83 + 1.3) * 0.4);
    this.world.y =
      this.viewH - 1080 + 10 * k * (Math.sin(t * 59 + 2.1) * 0.6 + Math.sin(t * 97) * 0.4);
  }

  resize(width: number, height: number): void {
    this.viewW = width;
    this.viewH = height;
    this.sky.width = width;
    this.sky.height = height;
    this.vignette.width = width;
    this.vignette.height = height;
    this.rain.resize(width, height);
    // Bottom-align the 1080-tall street; extra height becomes sky.
    this.world.y = height - 1080;
    this.hud.resize(width, height);
    // World-space text (her speech, the door prompt) grows with the HUD on phones.
    this.owner.speechScale = Math.min(this.hud.scaleForTouch, 1.7);
    this.door.promptScale = Math.min(this.hud.scaleForTouch, 1.5);
  }

  /** Debug: force a behavior (digit hotkeys). */
  debugForce(id: BehaviorId): void {
    this.sim.shiba.force(id, 'tell');
  }

  private weatherInfo(): string {
    const { weather, time } = this.sim;
    if (weather.intensity > 0.01) {
      const where = this.sim.sheltered ? 'Miwa sheltered' : 'Miwa exposed';
      return `rain ${(weather.intensity * 100).toFixed(0)}%  ${where}  ends in ${Math.max(0, weather.end - time).toFixed(0)}s`;
    }
    return weather.start > time && weather.start !== Infinity
      ? `dry  shower in ${(weather.start - time).toFixed(0)}s`
      : 'dry';
  }

  debugInfo(): Record<string, string | number> {
    const { owner, shiba, leash } = this.sim;
    return {
      tick: this.sim.tick,
      'owner x': owner.x.toFixed(2),
      'owner v': owner.actualVelocity.toFixed(2),
      strength: `${owner.strength.toFixed(1)} / ${owner.endurance.toFixed(1)}`,
      state: owner.exhausted
        ? 'EXHAUSTED'
        : owner.bracing
          ? 'bracing'
          : owner.walking
            ? 'walking'
            : 'standing',
      behavior: `${shiba.behavior} (${shiba.phase}) ${shiba.phaseTime.toFixed(1)}s`,
      resolve: shiba.resolve.toFixed(2),
      mood: shiba.mood.toFixed(2),
      energy: shiba.energy.toFixed(2),
      bond: shiba.bond.toFixed(1),
      weather: this.weatherInfo(),
      shop: this.sim.visit
        ? `${this.sim.visit.kind} ${this.sim.visit.phase} ${this.sim.visit.t.toFixed(1)}s`
        : this.sim.doorNearby
          ? `at ${this.sim.doorNearby.kind} door (W to enter)`
          : '—',
      leash: `${leash.distance.toFixed(2)} m  strain ${leash.strain.toFixed(2)}  tension ${leash.tension.toFixed(2)}`,
      view: `${Math.round(this.viewW)} × ${Math.round(this.viewH)}`,
    };
  }
}

/** The sidewalk line the owner and Miwa walk along (projection lane index). */
const WALK_LANE = 1;
/** On a shop's doorstep: in the facade plane, slightly smaller; inside: higher, smaller, dim. */
const DOORSTEP_Y = GROUND_Y + 4;
const DOORSTEP_SCALE = 0.9;
/** Horizon for the shop interior: the top of her head standing on the doorstep. */
const INSIDE_HORIZON_Y = DOORSTEP_Y - 410 * DOORSTEP_SCALE;
/**
 * Just inside the door: only a touch smaller. A side-view street can't sell much depth;
 * a big shrink (with the feet climbing to keep the head level) read as sinking into the
 * shop and floating back up.
 */
const INSIDE_SCALE = 0.85;
/** Lit by the shop's warm lamps, a little dimmer than daylight. */
const INSIDE_TINT = 0xd6c2b0;
/** How far she steps aside in the doorway to let Miwa out past her (px at the doorstep). */
const OWNER_ASIDE_PX = 0.2 * PX_PER_M * DOORSTEP_SCALE;
/** Her hand on a shelf just above eye level, in front of her (facing-figure px). */
const SHELF_REACH = { x: 26, y: -392 } as const;
/** Pushing the door in: the hand lets go over the last this-many px before her middle… */
const PUSH_LET_GO = 45;
/** …and stays at least this far out on its own side (px, facing-rig space). */
const PUSH_HAND_MIN_X = 22;
/** Her steps per second walking into / out of a doorway (gait cycles of two steps). */
const DOOR_STEPS_PER_S = 0.95;

/** Linear blend of two 0xRRGGBB colours. */
function lerpColor(a: number, b: number, t: number): number {
  const ch = (s: number) => Math.round(lerp((a >> s) & 255, (b >> s) & 255, t)) << s;
  return ch(16) | ch(8) | ch(0);
}
/** Coming out of a shop she teases Miwa about what she got up to in there (rotating). */
/** Coming out with something off the list: she's pleased with it. */
const BOUGHT_LINES: Record<ShopKind, readonly string[]> = {
  bakery: ['Still warm! Smell that baguette, Miwa.', 'A perfect baguette. Paws off.'],
  cafe: ['Freshly roasted. Smell those beans!', 'Good espresso beans, at last.'],
  flowers: ['Look at these tulips, Miwa! Lovely.', 'Fresh tulips. Not for eating.'],
  books: [
    '{item}! I love to read it again.',
    "{item}. I've missed this one, Miwa.",
    'A fresh copy of {item}. Cosy evenings ahead!',
    '{item}. What a perfect gift for my niece!',
  ],
  ramen: ['Miso ramen. Dinner, sorted.', 'Cup ramen: dinner of champions.'],
  tea: ['Proper sencha. So fragrant.', 'The good sencha, at last.'],
  patisserie: ['That blueberry cake looks unreal.', 'Cake! Not for dogs, Miwa.'],
  garden: ['What a nice fresh basil!', 'Smell that basil. Pesto tonight.'],
  stationery: ['A new notebook. So many lists to make.', 'Such a nice notebook.'],
  bento: ['Salmon bento for lunch. Perfect.', 'Lunch is sorted, Miwa.'],
  pet: ['Lamb kibble, your favourite!', 'Look, Miwa: your kibble!'],
};

const EXIT_LINES: Record<ShopKind, readonly string[]> = {
  cafe: [
    'You charmed the barista again.',
    "No, you can't have my croissant.",
    'Everyone wanted to pet you!',
  ],
  tea: [
    'You napped through the whole tea!',
    'Did you enjoy your water bowl?',
    "You can't drink matcha, silly.",
  ],
  bakery: [
    "You didn't have to stare at the baguettes.",
    'You sniffed every single loaf!',
    'I know, it smelled amazing in there.',
  ],
  patisserie: [
    'That éclair was NOT for you.',
    'You left nose prints on the glass!',
    'No cake for dogs, sorry Miwa.',
  ],
  bento: [
    'You watched the chef the whole time.',
    'Sushi is not for dogs, Miwa.',
    'Stop licking your lips, Miwa.',
  ],
  ramen: [
    "You can't slurp noodles, Miwa.",
    'Were you begging under the counter?',
    'Everyone loved you in there!',
  ],
  books: [
    'You did not have to eat that book.',
    'We are not buying the cat book.',
    'Nobody reads that fast, Miwa.',
  ],
  flowers: [
    "Don't eat the tulips!",
    'You sneezed on the roses.',
    'Smell the flowers, not the florist.',
  ],
  stationery: [
    'That was a pencil, not a stick.',
    'You got ink on your paw!',
    "No, the stickers aren't treats.",
  ],
  garden: [
    "You can't dig in the plant pots!",
    'That was fertilizer, Miwa. Ew.',
    'You found the only mud in there.',
  ],
  pet: [
    'Okay, ONE squeaky toy.',
    'You picked the biggest treat bag again.',
    'You sniffed every single shelf.',
  ],
};
/** Coming out after somebody in there gave Miwa a little something (not every visit). */
const FED_LINES: Partial<Record<ShopKind, readonly string[]>> = {
  cafe: [
    'A puppuccino! Lucky girl.',
    'Whipped cream on your nose, Miwa!',
    'The barista spoiled you again!',
  ],
  tea: ['A rice cracker, just for you!', 'They saved you a biscuit. So kind!'],
  bakery: [
    'A dog biscuit, fresh from the oven!',
    'One biscuit means one, Miwa.',
    'Crumbs on your nose!',
  ],
  patisserie: ['A pup cake, just for you!', 'They made you a doggy macaron!'],
  bento: [
    'The chef likes you more than me.',
    'You sat so nicely for that chicken.',
    'A bit of salmon! Lucky girl.',
  ],
  ramen: ['A slice of chashu, just for you!', 'The chef saved you a bit of egg!'],
  pet: [
    'A free sample! Say thanks, Miwa.',
    'Was that treat yummy, Miwa?',
    'The nice lady gave you a chew!',
  ],
};
const FED_ANY = ['Somebody spoiled you in there!'] as const;
/** What she says about the animals they meet. */
const ANIMAL_LINES = {
  cat: [
    'Here, kitty kitty!',
    'Miwa, leave the kitty alone!',
    "Oh, a cat. Don't even think about it!",
    'Hello, puss!',
    "Easy, Miwa. It's just a cat.",
  ],
  catIgnored: [
    'What a fluffy cat!',
    'Not bothered by the cat? Good girl.',
    'Look, a kitty! No? Okay.',
  ],
  birds: [
    'What nice pigeons!',
    'Miwa, leave the pigeons be!',
    'Look at all the pigeons!',
    'Not the birds, Miwa!',
  ],
  birdsIgnored: ['Lovely pigeons today.', 'Hello, birdies!', 'Morning, pigeons!'],
  greet: [
    'Want to meet a new friend?',
    'Say hello nicely, Miwa!',
    'What a cute pup!',
    'Ooh, a new friend!',
    'Hello there, doggy!',
  ],
  bigDog: ["What a big dog! It's okay, Miwa.", 'Gentle giant, Miwa. Be nice.'],
  dogIgnored: ['Too cool for that one, Miwa?', 'Not your type? Fair enough.', 'Hi, doggy!'],
  yappy: ["Someone's noisy today!", "Shh, little one, it's okay!", "Don't bark back, Miwa."],
} as const;

/**
 * What they have to be home in time for (one per walk): as she says it to Miwa, and
 * as the HUD puts it to the player.
 */
const DEADLINE_REASONS = [
  { said: 'your nap', shown: "Miwa's nap" },
  { said: 'lunch', shown: 'lunch' },
  { said: 'your playdate', shown: "Miwa's playdate" },
  { said: "Grandma's visit", shown: "Grandma's visit" },
  { said: 'teatime', shown: 'teatime' },
] as const;
/** Setting off: how long they've got, and what for. */
const START_LINES = [
  "{min} minutes till {reason}, Miwa. Let's go!",
  'We have {min} minutes before {reason}. Quick shop!',
  'Shopping first, then {reason}. {min} minutes, Miwa!',
  '{min} minutes to get it all before {reason}. Easy!',
] as const;
/** Getting late ({min} = minutes left). */
const TIME_WARN_LINES = [
  '{min} minutes till {reason}, Miwa!',
  "Only {min} minutes left. Let's hurry!",
  'Hurry, Miwa! {min} minutes to go.',
] as const;
/** Everything bought in time. */
const DONE_LINES = [
  'Great job, Miwa! Right on time for {reason}.',
  'All done, and just in time for {reason}!',
  'Well done, Miwa! Home in time for {reason}.',
  "That's everything! Off home for {reason}.",
] as const;
/** Out of time: no drama, another day. */
const TIME_UP_LINES = [
  "It's time to go home. We'll finish the shopping another day.",
  'Oh well, time for {reason}! The rest can wait.',
  "Time's up, Miwa. Home for {reason}, we'll shop another day.",
  'That was a lovely walk anyway. The rest another day!',
] as const;

const pick = <T>(xs: readonly T[]): T => xs[Math.floor(Math.random() * xs.length)]!;

/** Rain coming on: she takes it in her stride. */
const RAIN_START_LINES = [
  'Ooh, rain! Umbrella time.',
  'A little rain never hurt, Miwa!',
  'Good thing I brought the umbrella!',
  'Smell the rain. Lovely!',
  'Puddles! Careful, Miwa.',
];
/** The rain's over. */
const RAIN_STOP_LINES = [
  'The sun is back! Lovely.',
  'Blue sky again, Miwa!',
  'Maybe there is a rainbow somewhere!',
  'That was refreshing!',
  'All fresh and clean. Onward!',
];
/** Extra lines when she was the one who wanted to go in. */
const EAGER_EXIT_LINES = [
  'Happy now, Miwa?',
  'You got your way again.',
  'Was that worth the pulling?',
];
/** She's locked onto a shop door and pulling for it. */
const PULL_LINES = ['What is it, Miwa?', 'You smell something, huh?', 'Again?!', 'Okay, okay…'];
/** At the door she won't go in. */
const BALK_LINES = ['Come on, Miwa!', "It's just a shop!", "Don't be silly.", 'Pretty please?'];
/** She held out. */
const GIVE_UP_LINES = ['Fine, next time.', "Okay, we'll skip it.", 'You win this one.'];
const SHOP_TOASTS = {
  treats: `Treats restocked (${TUNING.shops.treatsMax})`,
  coffee: 'A hot drink: strength restored',
  browse: 'Just browsing',
} as const;

const CALL_LINES = ['Miwa!', 'Miwa, come!', 'Here, Miwa!', 'Miwa, this way!'] as const;
/** Praising her when she's being good. */
const PRAISE_LINES = [
  'Good girl!',
  'Wow!',
  'Good doge!',
  'Love you, Miwa!',
  'Best in class!',
  'Fantastic!',
  'Well done!',
  'So proud of you!',
] as const;

/** Shuffle bag: every line plays once (in random order) before any repeats. */
class LineBag {
  private bag: string[] = [];
  private last = '';

  constructor(private readonly lines: readonly string[]) {}

  next(): string {
    if (this.bag.length === 0) {
      this.bag = [...this.lines];
      for (let i = this.bag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [this.bag[i], this.bag[j]] = [this.bag[j]!, this.bag[i]!];
      }
      // Never the same line twice in a row across a refill.
      if (this.bag.length > 1 && this.bag[this.bag.length - 1] === this.last) this.bag.reverse();
    }
    this.last = this.bag.pop()!;
    return this.last;
  }
}
const TREAT_LINES = { lure: 'Treat, Miwa!', reward: 'Here you go!', snack: 'Snack time!' } as const;

/** Cats and tied-up dogs sit by the building line, just behind the walkers. */
const CAT_LANE = 0.15;
/** Pigeons peck out on the open pavement, toward the curb (in front of the walkers). */
const BIRD_LANE = 1.75;

function place(c: Container, x: number, lane: number): void {
  c.x = x;
  c.y = laneY(lane);
  c.scale.set(laneScale(lane));
}
