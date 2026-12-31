import type { GameAudio } from '@/audio/GameAudio';
import type { LineMemory } from '@/view/LineMemory';
import { GagView } from '@/view/gags/GagView';
import { drawTicket, GUILTY, PoliceView } from '@/view/PoliceView';
import { FindsView } from '@/view/finds/FindsView';
import { HOP_S, KittenView } from '@/view/finds/KittenView';
import { miwasBandana } from '@/view/finds/FriendView';
import { Marker } from '@/view/finds/Marker';
import { drawGift } from '@/view/giftArt';
import { Lessons } from '@/view/lessons';
import { STOLEN } from '@/sim/gags';
import type { NpcDog } from '@/sim/NpcDog';
import { Container, Graphics, Point, Rectangle, Sprite, type Texture } from 'pixi.js';
import { clamp, clamp01, damp, lerp, smoothstep } from '@/core/math';
import type { InputManager } from '@/input/InputManager';
import { TUNING, type Duration } from '@/sim/tuning';
import { createSnapshot, type BehaviorId, type InputFrame, type SimEvent } from '@/sim/types';
import type { Past } from '@/sim/past';
import type { WishId } from '@/sim/Wish';
import { WalkSim } from '@/sim/WalkSim';
import { shopNews } from '@/view/shopNews';
import { drawnItem, itemName, itemPhrase, SHOP_ITEMS, shopkeeper } from '@/view/shopItems';
import { drawLeap } from '@/view/finds/findArt';
import { drawTreat } from '@/view/treatArt';
import { type ShopKind, doorAt, FACADE_CHUNK_M, GROUND_SALT, shopAt } from '@/sim/street';
import { BirdView } from '@/view/BirdView';
import { CatView } from '@/view/CatView';
import type { Activity } from '@/view/homePicture';
import { friendName, WalkDiary } from '@/view/walkDiary';
import { BALK_TURN_S, doorBeat, DOORSTEP, INSIDE_BEATS, insideClock } from '@/view/doorChoreo';
import { DoorView } from '@/view/DoorView';
import { DoorKeeper } from '@/view/people/DoorKeeper';
import { RainView } from '@/view/RainView';
import { SNOW } from '@/view/snowArt';
import { PAW_PRINT, SnowView } from '@/view/SnowView';
import { Dust } from '@/view/Dust';
import { NpcDogView } from '@/view/NpcDogView';
import { Hud } from '@/view/Hud';
import { streetDirection } from '@/view/touchLayout';
import { LeashView } from '@/view/LeashView';
import { OwnerView, TREAT_SCALE } from '@/view/OwnerView';
import { type Daylight, daylightFor, lerpColor, lightAt } from '@/view/light';
import { type Box } from '@/view/clearance';
import { aboutFriend, type FriendKey, keyAt, whoMet } from '@/view/friends/everybody';
import type { Who } from '@/view/wins';
import { BUBBLE, PALETTE } from '@/view/palette';
import { ParallaxLayer } from '@/view/ParallaxLayer';
import { planSightings, SIGHTINGS } from '@/view/sightings/plan';
import { Sightings } from '@/view/sightings/Sightings';
import { StreetPeople } from '@/view/people/StreetPeople';
import { bestOf, MOMENTS, type PhotoKind, PhotoSpotter } from '@/view/photos/moments';
import { ALBUM_KINDS, type AlbumKind } from '@/view/photos/pages';
import { type EndingId, endingsOf, pickEnding } from '@/view/endings/endings';
import type { EndingCast } from '@/view/endings/endingScenes';
import { gloveOwnerAt, pupOwnerAt } from '@/view/people/cast';
import { temptationAhead } from '@/view/choices';
import { GROUND_Y, laneScale, laneY, OWNER_ANCHOR, PX_PER_M } from '@/view/projection';
import { SCENT_AT, type ShibaScript, ShibaView } from '@/view/ShibaView';
import {
  buildClouds,
  facadeBuilder,
  buildFar,
  groundBuilder,
  GROUND_CHUNK_M,
  buildMid,
  buildMidLights,
  MID_FACTOR,
  MID_W,
  midSeed,
} from '@/view/streetGraybox';
import {
  type Bake,
  glassBuilder,
  glazingBuilder,
  lampLightBuilder,
  roomBuilder,
  spillBuilder,
  upstairsBuilder,
} from '@/view/shopWindows';
import { hazeGradient, softGlow, verticalGradient, vignette } from '@/view/textures';
import type { Scene } from './Scene';
import { VOICES, type AnimalLine, type OwnerId, type Voice } from './voices';

export interface WalkSceneOptions {
  seed: number;
  input: InputManager;
  /** What's been said lately, kept from walk to walk. */
  memory: LineMemory;
  /** What the player's been told about how it works. */
  lessons?: Lessons;
  isTouch: boolean;
  /** The player wants another walk (from the win card). */
  onNewWalk?: () => void;
  /** Who's walking Miwa (default: her). */
  owner?: OwnerId;
  /** The player handed the leash to the other owner. */
  onOwnerChange?: (id: OwnerId) => void;
  /** Renders something once into a texture (the app owns the renderer). */
  bake: Bake;
  /** The hour (default: the seed's; see light.ts). */
  light?: Daylight;
  /** Short, normal or long (default normal). */
  duration?: Duration;
  /** A snowy day or not, or how likely (default: see TUNING.snow). */
  snow?: boolean | number;
  /** What the street remembers from earlier walks (sim/past.ts). */
  past?: Past;
  /** What Miwa secretly wished for last time (so, not today). */
  lastWish?: WishId;
  /** The options button was pressed: open the options screen (else: hand over). */
  onOptions?: () => void;
  /** The game's sound (the scene feeds it events, footfalls and where things are). */
  audio?: GameAudio;
  /** Every sim event, for the app's own listeners (vibration). */
  onSimEvent?: (e: SimEvent, sim: WalkSim) => void;
  /** Full screen (the app owns the DOM side); a message to show if it can't be done. */
  fullscreen?: { toggle: () => string | null; isOn: () => boolean };
  /** The player's system asks for reduced motion: no camera shake. */
  reducedMotion?: () => boolean;
  /** Everybody she's ever met (the app keeps it): true if that's the first time; and showing them. */
  friends?: {
    meet: (key: FriendKey) => boolean;
    knows: (key: FriendKey) => boolean;
    open: () => void;
  };
  /** Miwa's album (the app keeps it): what's in it, putting a photo in, opening it. */
  album?: {
    has: (kind: AlbumKind) => boolean;
    count: () => number;
    put: (kind: AlbumKind, photo: Texture, owner: OwnerId) => void;
    open: (kind: AlbumKind | null) => void;
  };
}

/** A photo taken on this walk. */
interface Photo {
  kind: PhotoKind;
  texture: Texture;
  owner: OwnerId;
  /** The first of its kind for the album. */
  fresh: boolean;
  kept: boolean;
}

/** A present rises from about here, for this long (s). */
const GIFT_Y = 660;
const GIFT_S = 1.6;
/** Photos are 4:3, this many pixels wide, and stand on the pavement (this far below it). */
const PHOTO_W = 800;
const PHOTO_BASE_Y = 990;
/** The camera eases in this much for a photo, and back out. */
const PUSH_IN = 0.05;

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
  /** Evening skies over the day's: golden, then dusk over that. */
  private readonly goldenSky = new Sprite(
    verticalGradient([
      [0, '#86a8cc'],
      [0.45, '#f3c793'],
      [0.8, '#ffdf9f'],
      [1, '#ffe6b8'],
    ]),
  );
  private readonly duskSky = new Sprite(
    verticalGradient([
      [0, '#4b4f86'],
      [0.35, '#9a6f9c'],
      [0.6, '#e08f86'],
      [0.85, '#f7b67c'],
      [1, '#f7b67c'],
    ]),
  );
  private readonly sun = new Sprite(softGlow());
  private readonly sunDisc = new Graphics().circle(0, 0, 46).fill(0xfff3d0);
  private readonly haze = new Sprite(hazeGradient());
  private readonly daylight: Daylight;
  /** Debug: hold the light at this hour and point of the clock. */
  private heldLight: { when: Daylight; clock: number } | null = null;
  /** The street's light on the walkers (a tint). */
  private actorTint = 0xffffff;
  private groundTint = 0xffffff;
  private light = lightAt('day', 0);
  /** Something odd in the scenery. (Nobody mentions it.) */
  private readonly sightings: Sightings;
  private nextSighting = 0;
  private readonly world = new Container();
  private readonly actors = new Container({ sortableChildren: true });
  /** Wisps over fresh scent spots (behind everyone on the pavement). */
  private readonly scentWisps = new Graphics();
  private readonly layers: ParallaxLayer[];
  /** What's in the shops, through their windows. */
  private readonly rooms: ParallaxLayer;
  /** The layers the light plays on, by what they are. */
  private readonly lit: Record<
    | 'clouds'
    | 'far'
    | 'mid'
    | 'midLights'
    | 'facade'
    | 'glass'
    | 'glazing'
    | 'upstairs'
    | 'ground'
    | 'spill'
    | 'lampPools'
    | 'lampHeads',
    ParallaxLayer
  >;
  private readonly vignette = new Sprite(vignette());
  private owner: OwnerView;
  private ownerId: OwnerId;
  private readonly onOwnerChange: ((id: OwnerId) => void) | null;
  private readonly shiba = new ShibaView();
  private readonly leash = new LeashView();
  private readonly rain = new RainView();
  /** On a snowy day. */
  private readonly snow: SnowView | null;
  private readonly door = new DoorView();
  /** Whoever comes to the door after them when Miwa hasn't paid. */
  private readonly keeper: DoorKeeper;
  /** On its way into the basket (s left): what they made off with. */
  private loot: { kind: ShopKind; left: number } | null = null;
  private doorStepPhase = 0;
  private doorWalk = 0;
  /** Where she was on the doorway walk last frame (m along it; NaN: not on it). */
  private lastDoorM = NaN;
  /**
   * Saying hello to a tied-up dog, Miwa veers over to its line by the buildings: the
   * nose spot she's heading for (m), and once it's over, where she was and how far over
   * (0..1) when she started back out.
   */
  private greetVeer: { spot: number; leftX: number | null; k: number; lane: number } | null = null;
  private lastDoorSide = 0;
  private lastVisitEager = false;
  /** Inside a shop: sideways offset toward the window (px) and a facing override. */
  private ownerShiftPx = 0;
  private lastOwnerShiftPx = 0;
  private ownerFacing: -1 | 1 | null = null;
  private readonly dust: Dust;
  /** Camera trauma 0..1; shake = trauma^2 (Eiserloh, GDC 2016). */
  private trauma = 0;
  private readonly reducedMotion: () => boolean;
  /** Visual taut blend for the rope (0 = rest length, 1 = exactly the hand-collar gap). */
  private ropeTaut = 0;
  private shakeTime = 0;
  /** Built for a touch screen (buttons without key hints). */
  readonly isTouch: boolean;
  private readonly hud: Hud;
  private readonly onSimEvent: ((e: SimEvent, sim: WalkSim) => void) | null;
  private readonly audio: GameAudio | null;
  /** The options screen is up over this walk (no street sounds start). */
  paused = false;

  private readonly prev = createSnapshot();
  private readonly curr = createSnapshot();
  private cameraX = 0;
  /** What's worth stopping for, and where to take what she's found. */
  private readonly marker: Marker;
  /** What somebody's just given you, on its way up and off. */
  private readonly gifts: { c: Container; t: number; x: number; side: -1 | 1 }[] = [];
  private readonly lessons: Lessons;
  /** They've been told there's something to look out for. */
  private lostHint = false;
  /** They've said their piece about how long she's been at it. */
  private coaxed = true;
  /** …which is where it follows them to, and how far ahead of that it's looking (m). */
  private follow = 0;
  private peek = 0;
  private peekTo = 0;
  private spying = false;
  /** Owner's screen anchor; slides across when she turns so there's room ahead. */
  private anchor: number = OWNER_ANCHOR;
  private lastOwnerPx = 0;
  private lastShibaPx = 0;
  /** Inside a shop, Miwa's walk over to the window (scene-side, like ownerShiftPx). */
  private shibaShiftPx = 0;
  private viewW = 1920;
  private viewH = 1080;
  private readonly catViews = new Map<number, CatView>();
  private readonly birdViews = new Map<number, BirdView>();
  private readonly dogViews = new Map<number, NpcDogView>();
  /** Whoever's out on the street (scenery). */
  private readonly people: StreetPeople;
  /** What saying yes to Miwa turns up. */
  private readonly finds: FindsView;
  private readonly gags: GagView;
  /** The missing kitten; and till it looks out of the basket, or Miwa has her bandana on (s). */
  private readonly kitten: KittenView;
  private ridesIn = 0;
  private bandanaIn = 0;
  private bandana = false;
  private readonly noseA = new Point();
  private readonly noseB = new Point();
  private readonly sniffPoint = new Point();
  private readonly hand = new Point();
  /** A treat in the air, from her hand to Miwa's mouth (see updateTreatToss). */
  private readonly treat = drawTreat(new Graphics());
  private treatFlight: {
    x0: number;
    y0: number;
    t: number;
    T: number;
    h: number;
    spin: number;
  } | null = null;
  /** Somebody on the street is tossing her one. */
  private biscuitDue = false;
  /** This one's for the shy dog (its id), not for Miwa. */
  private treatFor: number | 'police' | 'kitten' | null = null;
  private police: PoliceView | null = null;
  private readonly treatPt = new Point();
  /** Shops that remember them, already pointed out. */
  private readonly pointedOut = new Set<number>();
  private readonly collar = new Point();
  private readonly handleTmp = new Point();
  /** What's in her basket, in the order she bought it. */
  private readonly basket: ShopKind[] = [];
  private boughtThisVisit: ShopKind | null = null;
  private soldOutThisVisit: ShopKind | null = null;
  /** Who's walking Miwa, and so what they say. */
  private voice: Voice;
  /** What's been said lately (by anyone), so nobody repeats themselves. */
  private readonly memory: LineMemory;
  private doorLight = { facade: 0xffffff, glass: 1, rooms: 0xffffff, actors: 0xffffff };
  private winDelay = 0;
  /** For whoever's watching: she's just screamed; and how long they've stood still (s). */
  private screamed = false;
  private stillFor = 0;
  /** Something to read, once whoever's talking has finished. */
  private news: { text: string; wait: number } | null = null;
  /** A second line she says once the first has landed (seconds to wait). */
  private nextLine: { text: string; wait: number } | null = null;
  /** Till she'd make small talk again (s). */
  private chatAt = 0;
  /** Out of the shop with something unpaid for, this long (s): the shout comes before the choices. */
  private shoutFor = 0;
  /** A friendly dog was just spotted: her line follows Miwa's reaction. */
  private dogPending = false;
  private readonly pawPt = new Point();
  private readonly petPt = new Point();
  /** Which stroke of her head this is, and which line it earned. */
  private strokes = 0;
  /** You've been told about the puppy's games. */
  private rompHint = false;
  /** When she last turned something up (sim seconds). */
  private foundAt = -Infinity;
  /** The latest thing she'd have said in the shop, for when they're out. */
  private heldLine: string | null = null;
  private readonly onNewWalk: (() => void) | null;
  /** What they have to be home for (picked per walk): "25 minutes till your nap". */
  private reason: DeadlineReason;
  /** What happened on this walk, for the end card. */
  private readonly diary: WalkDiary;
  private readonly spotter: PhotoSpotter;
  private readonly photos: Photo[] = [];
  private readonly bake: Bake;
  private readonly album: WalkSceneOptions['album'];
  private readonly friends: WalkSceneOptions['friends'];
  private readonly metToday = new Set<FriendKey>();
  private push = 0;
  /** Holds the push-in a moment after the shutter (s). */
  private pushHold = 0;
  private readonly cover = { x0: 0, x1: 0, y: 0 };

  constructor(opts: WalkSceneOptions) {
    this.sim = new WalkSim({
      seed: opts.seed,
      duration: opts.duration,
      snow: opts.snow,
      past: opts.past,
      lastWish: opts.lastWish,
      knows: (chunk) => {
        const who = keyAt(opts.seed, chunk);
        return who !== null && (opts.friends?.knows(who) ?? false);
      },
    });
    const { snowy } = this.sim;
    this.snow = snowy ? new SnowView(this.sim, this.shiba, () => this.audio?.snowPomf()) : null;
    this.dust = new Dust(snowy ? SNOW : undefined);
    this.diary = new WalkDiary(this.sim);
    this.ownerId = opts.owner ?? 'woman';
    this.voice = VOICES[this.ownerId];
    this.owner = new OwnerView(this.ownerId);
    this.onOwnerChange = opts.onOwnerChange ?? null;
    this.audio = opts.audio ?? null;
    this.reducedMotion = opts.reducedMotion ?? (() => false);
    this.owner.onFootfall = () => this.audio?.footfall('owner');
    this.owner.onStep = this.ownerStep;
    this.shiba.onFootfall = () => this.audio?.footfall('shiba');
    if (this.snow) this.shiba.onPawDown.push((p, side) => this.snow?.paw(p, side));
    this.audio?.setOwner(this.ownerId === 'samurai');
    this.daylight = opts.light ?? daylightFor(opts.seed);
    this.spotter = new PhotoSpotter(this.daylight);
    this.bake = opts.bake;
    this.album = opts.album;
    this.friends = opts.friends;
    this.memory = opts.memory;
    this.reason = deadlineReason(this.ownerId, opts.seed, this.daylight);
    this.sim.snapshotInto(this.prev);
    this.sim.snapshotInto(this.curr);

    const s = opts.seed;
    const facadeW = FACADE_CHUNK_M * PX_PER_M;
    const groundW = GROUND_CHUNK_M * PX_PER_M;
    const lit = (this.lit = {
      clouds: new ParallaxLayer(0.04, 1600, s ^ 0x1, buildClouds),
      far: new ParallaxLayer(0.15, 1400, s ^ 0x2, buildFar),
      mid: new ParallaxLayer(MID_FACTOR, MID_W, midSeed(s), (i, rng, w) =>
        buildMid(i, rng, w, snowy),
      ),
      midLights: new ParallaxLayer(MID_FACTOR, MID_W, midSeed(s), buildMidLights),
      facade: new ParallaxLayer(1, facadeW, s ^ 0x4, facadeBuilder(s, snowy)),
      glass: new ParallaxLayer(1, facadeW, s, glassBuilder(s)),
      glazing: new ParallaxLayer(1, facadeW, s, glazingBuilder(s)),
      upstairs: new ParallaxLayer(1, facadeW, s ^ 0x4, upstairsBuilder(s)),
      ground: new ParallaxLayer(1, groundW, s ^ GROUND_SALT, groundBuilder(s, snowy)),
      spill: new ParallaxLayer(1, facadeW, s, spillBuilder(s)),
      lampPools: new ParallaxLayer(1, groundW, s ^ GROUND_SALT, lampLightBuilder(s, 'pools')),
      lampHeads: new ParallaxLayer(1, groundW, s ^ GROUND_SALT, lampLightBuilder(s, 'heads')),
    });
    // The shops' rooms are lit by their own lamps, whatever the hour.
    this.rooms = new ParallaxLayer(1, facadeW, s, roomBuilder(s, opts.bake));
    this.layers = [...Object.values(lit), this.rooms];
    for (const l of [lit.spill, lit.lampPools, lit.lampHeads]) l.container.blendMode = 'add';
    this.sun.anchor.set(0.5);
    this.sun.blendMode = 'add';
    this.sun.tint = 0xffc583;
    this.sun.width = this.sun.height = 1500;

    this.sightings = new Sightings(
      s,
      planSightings(s, Math.floor(this.sim.routeLength / FACADE_CHUNK_M), {
        evening: this.daylight === 'evening',
        snowy,
      }),
    );
    const odd = this.sightings;
    this.world.addChild(
      this.sunDisc,
      lit.clouds.container,
      lit.far.container,
      odd.far,
      lit.mid.container,
      this.haze,
      lit.midLights.container,
      this.sun,
      odd.gaps,
      lit.facade.container,
      this.rooms.container,
      lit.glass.container,
      lit.glazing.container,
      lit.upstairs.container,
      lit.ground.container,
      odd.ground,
    );
    this.owner.root.zIndex = 10;
    this.shiba.root.zIndex = 11;
    this.leash.graphics.zIndex = 100;
    // In front of the actors: skid dust kicks up around paws and heels, it isn't hidden by them.
    this.dust.container.zIndex = 40;
    // Shop door and window glass: behind everyone on the street, in front of anyone inside.
    this.door.panel.zIndex = 7.5;
    this.scentWisps.zIndex = 1;
    // A tossed treat flies over everyone.
    this.treat.zIndex = 60;
    this.treat.visible = false;
    this.actors.addChild(
      this.treat,
      this.scentWisps,
      this.door.panel,
      this.dust.container,
      this.owner.root,
      this.shiba.root,
      this.leash.graphics,
    );
    this.people = new StreetPeople(this.sim, this.actors, this.memory, (p, who, side) =>
      this.snow?.print('shoe', p, who.dir, who.root.scale.y * who.look.size, side),
    );
    this.keeper = new DoorKeeper(this.sim, this.actors, this.memory, this.people.keeperOut);
    this.actors.addChild(this.keeper.panel);
    this.marker = new Marker(opts.isTouch);
    this.lessons = opts.lessons ?? new Lessons(null);
    this.marker.root.zIndex = 60; // (over whoever's about)
    this.actors.addChild(this.marker.root);
    this.finds = new FindsView(
      this.sim,
      this.actors,
      this.shiba,
      this.people.gloveHand,
      this.people.gloveTaken,
      {
        // (Whoever's walking her: the owners can swap.)
        mouth: (out) => this.owner.basketMouth(out),
        drop: (g, size) => this.owner.dropInBasket(g, size),
      },
      (dog, hard) => this.audio?.friendBell(dog, hard),
      (p, { friend, shiba }, side) =>
        this.snow?.print('paw', p, friend.facing, shiba.root.scale.y * PAW_PRINT, side),
    );
    this.gags = new GagView(this.sim, this.actors, this.shiba, this.finds.handOver, (s) =>
      this.audio?.gag(s),
    );
    this.kitten = new KittenView(
      this.sim,
      this.actors,
      (g, from) => {
        this.finds.toBasket(g, from);
        this.ridesIn = HOP_S + 0.45;
      },
      (x) => this.audio?.meow(this.panX(x)),
    );
    if (this.sim.hunt?.carried) this.owner.setRider(true, true);
    if (this.sim.past.kitten.step === 'home') this.wearBandana();
    this.world.addChild(
      this.keeper.door.root,
      this.door.root,
      this.rain.ground,
      lit.spill.container,
      lit.lampPools.container,
      this.actors,
      lit.lampHeads.container,
      this.door.prompt,
      this.keeper.bubble.root,
      this.rain.front,
    );
    if (this.snow) {
      this.world.addChildAt(this.snow.ground, this.world.getChildIndex(this.rain.ground));
      this.world.addChildAt(this.snow.back, this.world.getChildIndex(this.actors));
      this.world.addChildAt(this.snow.front, this.world.getChildIndex(this.door.prompt));
    }

    this.isTouch = opts.isTouch;
    this.hud = new Hud(opts.input, opts.isTouch, this.lessons);
    this.hud.onNewWalk = opts.onNewWalk ?? null;
    this.hud.setOwner(this.ownerId);
    this.hud.snowy = snowy;
    this.hud.onOptions = opts.onOptions ?? (() => this.switchOwner());
    const fs = opts.fullscreen;
    this.hud.setFullscreen(
      fs
        ? {
            isOn: fs.isOn,
            toggle: () => {
              const msg = fs.toggle();
              if (msg) this.hud.toast(msg, 4);
            },
          }
        : null,
    );
    // Tap the door you're at to go in, if there's a ▲ over it (with a no-go sign on it, you're
    // told why). Any other door, you walk toward.
    this.hud.hitDoor = (g) => {
      const { visit, doorNearby: near, doorDeed, noGo } = this.sim;
      if (!this.door.hit(g)) return null;
      if (visit) return 'busy';
      return near && (doorDeed?.chunk === near.chunk || noGo === near.chunk) ? near.chunk : null;
    };
    // Press Miwa to stroke her (if she's busy being difficult, she'll say so).
    this.hud.hitMiwa = (g) => {
      if (!this.sim.petMinded) return false;
      const px = this.shiba.root.worldTransform.d;
      return this.shiba.hit(g, opts.isTouch ? Math.max(0, THUMB_PX / px / 2 - 80) : 0);
    };
    // Press something special, or the words about it, and it's the same as the button.
    this.hud.hitSpecial = (g) => {
      const { deed } = this.sim;
      if (!deed) return false;
      return this.marker.hit(g) || (!!deed.it && !deed.it.ask && this.hud.onCards(g));
    };
    // Press the street and they walk toward your finger.
    this.hud.streetSide = (g) => {
      const { root } = this.owner;
      const at = root.getGlobalPosition();
      return streetDirection(g.x, at.x, this.sim.owner.heading, 45 * root.worldTransform.d);
    };
    this.onNewWalk = opts.onNewWalk ?? null;
    this.onSimEvent = opts.onSimEvent ?? null;
    this.root.addChild(
      this.sky,
      ...(this.snow ? [this.snow.sky] : []),
      this.goldenSky,
      this.duskSky,
      this.rain.sky,
      this.world,
      this.vignette,
      this.hud.root,
    );
  }

  /** Debug: the next odd thing (cycles), at the next house along. */
  debugSighting(): void {
    this.sightings.spawn(SIGHTINGS[this.nextSighting++ % SIGHTINGS.length]!, this.sim.owner.x);
  }

  enter(): void {
    this.say(this.openingLine());
    this.hud.toast(`Get what’s on the list before ${this.reason.shown}`, 3, 1);
  }

  /** What she says setting out: what happened last time comes first. */
  private openingLine(): string {
    const { past, snowy } = this.sim;
    const { voice } = this;
    const shop = past.owed ?? past.fond;
    if (shop)
      return this.line(past.owed ? voice.startOwed : voice.startFond)
        .replace('{shop}', SHOP_ITEMS[shop].shop)
        .replace('{keeper}', shopkeeper(shop));
    const { step, walks } = past.kitten;
    if (step !== 'poster' && (step !== 'home' || walks < 2 || Math.random() < 0.25))
      return this.line(voice.kittenStart[step]);
    return snowy ? this.line(voice.snow) : this.fill(pick(voice.start));
  }

  /** Coming up to a shop that remembers them: what it's about. */
  private pointOutRegulars(): void {
    const { sim } = this;
    if (sim.visit || sim.theft) return;
    for (const [chunk, how] of sim.regulars) {
      if (this.pointedOut.has(chunk) || Math.abs(doorAt(sim.seed, chunk).x - sim.shiba.x) > 2.6)
        continue;
      if (how === 'fond' && sim.barred.size) continue;
      this.pointedOut.add(chunk);
      const keeper = shopkeeper(shopAt(sim.seed, chunk).kind);
      this.hud.toast(
        how === 'owed'
          ? `The ${keeper} remembers last time. ▲ Go in to settle up`
          : `The ${keeper} has something for Miwa ▲`,
        4.5,
        3,
      );
    }
  }

  exit(): void {
    this.keepPhotos();
    // (Once the scene's gone: the end card is still showing them now.)
    const textures = this.photos.map((p) => p.texture);
    queueMicrotask(() => textures.forEach((t) => t.destroy(true)));
  }

  /** Puts the walk's photos in the album (when it ends, or the page is on its way out). */
  keepPhotos(): void {
    for (const p of this.photos) {
      if (p.kept) continue;
      p.kept = true;
      this.album?.put(p.kind, p.texture, p.owner);
    }
  }

  /** What this walk came to, by what you chose on it (null: an ordinary day). */
  private ending(): { id: EndingId; cast: EndingCast; fresh: boolean } | null {
    const { sim, diary, album } = this;
    const has = (id: EndingId) => album?.has(id) ?? false;
    const id =
      this.nextEnding ??
      pickEnding(endingsOf(diary, { won: sim.won, mood: sim.shiba.moodState }), has, sim.seed);
    if (!id) return null;
    const lost = sim.gloveOwner;
    const cast: EndingCast = {
      visitor:
        id === 'thanks'
          ? gloveOwnerAt(sim.gloveWho, lost?.x ?? 0)
          : id === 'escort'
            ? pupOwnerAt(sim.seed, sim.pupOwner?.x ?? 0)
            : null,
      pals: diary.game ?? ['kuro', 'mochi'],
      goods: diary.theft?.what ?? 'cheese',
    };
    return { id, cast, fresh: album !== undefined && !has(id) };
  }

  /** The end card's picture goes in the album (cropped to a photo's 4:3). */
  private keepEnding(id: EndingId, p: { root: Container; w: number; h: number }): void {
    if (!this.album) return;
    const w = (p.h * 4) / 3;
    const texture = this.bake(p.root, new Rectangle((p.w - w) / 2, 0, w, p.h), PHOTO_W / w);
    this.album.put(id, texture, this.ownerId);
    texture.destroy(true);
  }

  /** Snaps the street as it is this instant: no HUD, no bubbles, no camera shake. */
  private takePhoto(kind: PhotoKind): void {
    const { width: w, of, lead } = MOMENTS[kind];
    const h = w * 0.75;
    const hidden = [
      this.hud.root,
      this.vignette,
      this.door.prompt,
      ...this.actors.getChildrenByLabel(BUBBLE, true),
    ].filter((c) => c.visible);
    const { x, y } = this.world.position;
    const scale = this.world.scale.x;
    this.world.scale.set(1);
    this.world.position.set(0, this.viewH - 1080);
    for (const c of hidden) c.visible = false;
    const miwa = this.shiba.root.x;
    const cx =
      (of === 'miwa' ? miwa : (this.owner.root.x + miwa) / 2) + this.sim.shiba.facing * w * lead;
    const frame = new Rectangle(
      clamp(cx - w / 2, 0, Math.max(0, this.viewW - w)),
      this.viewH - 1080 + PHOTO_BASE_Y - h,
      w,
      h,
    );
    const texture = this.bake(this.root, frame, PHOTO_W / w);
    for (const c of hidden) c.visible = true;
    this.world.scale.set(scale);
    this.world.position.set(x, y);
    const fresh = this.album ? !this.album.has(kind) : false;
    this.photos.push({ kind, texture, owner: this.ownerId, fresh, kept: false });
    this.pushHold = 0.35;
    this.audio?.shutter();
    if (fresh) this.hud.showPrint(texture, MOMENTS[kind].title);
  }

  fixedUpdate(dt: number, input: InputFrame): void {
    if (this.hud.winVisible && (input.enterPressed || input.actPressed) && this.onNewWalk) {
      this.onNewWalk();
      return;
    }
    this.sim.snapshotInto(this.prev);
    this.sim.step(dt, input);
    this.sim.snapshotInto(this.curr);
    this.diary.tick(this.sim, dt);
  }

  render(frameDt: number, alpha: number): void {
    const audio = this.audio;
    if (audio) {
      const at = (v: { root: { x: number } } | undefined) => (v ? this.panX(v.root.x) : 0);
      audio.setPans({
        owner: this.panX(this.owner.root.x),
        shiba: this.panX(this.shiba.root.x),
        dog: (id) => at(this.dogViews.get(id) ?? this.finds.friends.get(id)?.shiba),
        cat: (id) => at(this.catViews.get(id)),
        birds: (id) => at(this.birdViews.get(id)),
      });
      const phase = this.sim.visit?.phase;
      audio.update({
        rain: this.sim.weather.intensity,
        snow: this.sim.snowy,
        inside: phase === 'inside' || phase === 'in',
        paused: this.paused,
        dt: frameDt,
      });
    }
    const { shiba: dog } = this.sim;
    if (!STUBBORN.has(dog.behavior) || this.sim.visit) this.coaxed = true;
    else if (!this.coaxed && dog.phase === 'active' && dog.phaseTime > STILL_AT_IT_S) {
      this.coaxed = true;
      this.speak(this.line(this.voice.nag));
    }
    for (const e of this.sim.drainEvents()) {
      this.diary.record(e, this.sim);
      this.onSimEvent?.(e, this.sim);
      audio?.onEvent(e);
      this.hud.onEvent(e, this.introduce(e));
      this.shiba.onEvent(e);
      this.people.onEvent(e);
      this.keeper.onEvent(e);
      this.gags.onEvent(e);
      this.finds.onEvent(e);
      this.kitten.onEvent(e);
      this.kittenEvent(e);
      this.findLine(e);
      this.needyLine(e);
      if (e.type === 'pawGiven') {
        const you = e.chunk === null;
        // (Them first: it's their moment.)
        if (you) this.speak(this.line(this.voice.pawMe));
        else this.nextLine = { text: this.line(this.voice.paw), wait: 2.6 };
      }
      if (e.type === 'hello') this.helloEvent(e);
      if (e.type === 'police') this.policeEvent(e.how);
      if (e.type === 'ask') this.askEvent(e);
      this.petLine(e);
      this.wishLine(e);
      this.spotter.onEvent(e);
      if (e.type === 'dogBark') this.dogViews.get(e.id)?.onBark();
      if (e.type === 'dogHeard') this.dogViews.get(e.id)?.onScream(e.how);
      if (e.type === 'heldFirm') this.owner.holdFirm(this.sim.shiba.x > this.sim.owner.x);
      this.ownerSpeech(e);
      this.shopEvent(e);
      this.clockEvent(e);
      this.animalLine(e);
      if (e.type === 'rainStart') this.speak(this.line(this.voice.rainStart));
      if (e.type === 'rainStop') this.speak(this.line(this.voice.rainStop));
      if (e.type === 'shakeOff' && e.wet)
        this.rain.shakeSpray(this.sim.shiba.x, this.shiba.root.y - 70);
      if (e.type === 'scentSpotted') this.speak(this.line(this.voice.scent));
      if (e.type === 'heldFirm') this.speak(this.line(this.voice.held));
      // (A find that lifts her mood is news enough.)
      if (e.type === 'moodShift' && e.state !== 'okay' && this.sim.time - this.foundAt > 3)
        this.speak(
          e.state === 'happy' ? this.line(this.voice.moodHappy) : this.line(this.voice.moodGrumpy),
        );
      if (e.type === 'ownerExhausted') this.speak(this.line(this.voice.ledBack));
      // (Digging in, or off her own way: you'd say something, for all the good it does.)
      if (e.type === 'behaviorStart' && !this.sim.visit && STUBBORN.has(e.behavior)) {
        this.speak(this.line(this.voice.call));
        this.coaxed = false;
      }
      if (e.type === 'behaviorStart' && e.behavior === 'flop') {
        this.speak(this.line(this.voice.flop));
      }
      if (e.type === 'behaviorStart' && (e.behavior === 'zoomies' || e.behavior === 'snowDive'))
        this.speak(this.line(this.sim.snowy ? this.voice[e.behavior] : this.voice.romp));
      if (e.type === 'shopCrash') this.trauma = Math.min(1, this.trauma + 0.4);
      if (e.type === 'scream') {
        this.trauma = Math.min(1, this.trauma + 0.3);
        this.screamed = true;
      }
      if (e.type === 'leashSnap') {
        this.owner.snapJolt(e.shibaAhead, e.intensity);
        this.leash.twang(e.intensity);
        this.trauma = Math.min(1, this.trauma + 0.15 + 0.35 * e.intensity);
      }
    }

    const ownerX = lerp(this.prev.ownerX, this.curr.ownerX, alpha);
    const shibaX = lerp(this.prev.shibaX, this.curr.shibaX, alpha);
    // Owner and Miwa share one walking line on the sidewalk, but Miwa veers over to a
    // tied-up dog's line to say hello (or they'd sniff past each other on parallel lines).
    const ownerLane = WALK_LANE;
    const veer = this.greetVeerAt(shibaX);
    const shibaLane = lerp(WALK_LANE, this.greetVeer?.lane ?? GREET_LANE, veer);

    // Camera: owner stays near her anchor; a small look-toward-shiba keeps both framed.
    const lookAhead = clamp((shibaX - ownerX) * 0.2, -0.35, 0.35);
    if (frameDt > 0) {
      this.follow = damp(this.follow, ownerX + lookAhead, 3, frameDt);
      // (Something ahead that Miwa hasn't seen: a look up the street, so you've time to choose.
      // It stays there while she's after it.)
      const { shiba, visit } = this.sim;
      const spied = !visit && temptationAhead(this.sim) !== null;
      this.spying = spied || (this.spying && shiba.behavior === 'chase');
      // (Damped twice over: it eases into the glide as well as out of it.)
      this.peekTo = damp(this.peekTo, this.spying ? PEEK_M * shiba.heading : 0, 3.5, frameDt);
      this.peek = damp(this.peek, this.peekTo, 3.5, frameDt);
    }
    this.cameraX = this.follow + this.peek;
    const anchorTarget = this.sim.owner.heading > 0 ? OWNER_ANCHOR : 1 - OWNER_ANCHOR;
    if (frameDt > 0) this.anchor = damp(this.anchor, anchorTarget, 1.6, frameDt);
    const anchorX = this.viewW * this.anchor;
    const cameraPx = this.cameraX * PX_PER_M;
    for (const layer of this.layers) layer.update(cameraPx, anchorX, this.viewW);
    this.snow?.place(anchorX, cameraPx);
    this.applyLight();

    const ownerPx = ownerX * PX_PER_M;
    const shibaPx = shibaX * PX_PER_M;
    place(this.owner.root, anchorX + ownerPx - cameraPx, ownerLane);
    place(this.shiba.root, anchorX + shibaPx - cameraPx, shibaLane);
    this.owner.root.zIndex = 10 + ownerLane * 10;
    this.shiba.root.zIndex = 11 + shibaLane * 10;
    this.placeCats(anchorX, cameraPx, alpha, frameDt);
    this.placeBirds(anchorX, cameraPx, alpha, frameDt);
    this.placeDogs(anchorX, cameraPx, shibaX, frameDt);
    this.drawScents(anchorX, cameraPx);
    this.people.update({
      alpha,
      anchorX,
      cameraPx,
      viewW: this.viewW,
      miwaX: this.sim.visit ? null : shibaX,
      tint: this.actorTint,
      ownerTalking: this.owner.talking,
      busy: this.hud.reading,
      crowded: this.hud.crowded,
      paw: this.shiba.pawUp > 0.35 ? this.shiba.offeredPaw(this.pawPt) : null,
      textScale: this.owner.speechScale,
      dt: frameDt,
    });
    this.pointOutRegulars();
    this.liftGifts(anchorX - cameraPx, frameDt);
    this.marker.update(
      this.sim,
      anchorX - cameraPx,
      this.viewW,
      this.hud.boxScale,
      this.door.prompt.visible ? [...this.saidBoxes(), this.door.promptBox] : this.saidBoxes(),
      frameDt,
    );
    this.pointOutLost();
    this.keeper.update({
      anchorX,
      cameraPx,
      light: this.doorLight,
      textScale: this.owner.speechScale,
      ownerTalking: this.owner.talking,
      busy: this.hud.crowded,
      dt: frameDt,
    });
    if (this.loot && (this.loot.left -= frameDt) <= 0) {
      this.basket.push(this.loot.kind);
      this.owner.setBasket(this.basket, this.sim.seed);
      this.loot = null;
    }
    // Leash runs just behind Miwa: it reads as clipped to the collar ring on her far side
    // instead of cutting across her body.
    this.leash.graphics.zIndex = this.shiba.root.zIndex - 0.5;
    // (Bent down to her, your hand's on her head, not behind it.)
    if (this.sim.pet?.given || this.owner.stooped > 0.3)
      this.owner.root.zIndex = this.shiba.root.zIndex + 0.5;
    this.placeAtDoor(anchorX, cameraPx, frameDt);

    if (frameDt > 0) {
      this.shiba.update(this.sim.shiba, shibaPx + this.shibaShiftPx - this.lastShibaPx, frameDt);
      this.shiba.collarPosition(this.actors, this.collar);
      // (A paw for you: you turn round to her and look.)
      const { paw } = this.sim;
      const givesYou = paw?.given && paw.chunk === null ? paw : null;
      const toYou = givesYou ?? this.sim.pet;
      const pet = this.petting;
      this.owner.update({
        owner: this.sim.owner,
        movedPx: ownerPx + this.ownerShiftPx - this.lastOwnerPx,
        facing: this.ownerFacing ?? (toYou ? toYou.side : undefined),
        lookDown: !!toYou,
        pet,
        // In a visit she's walked two ways: by the sim (over to the door) and by the
        // scene (to the shop window and back). Her legs need the sum of both, or a walk
        // the rig doesn't know about drags her planted feet and buckles her knees.
        scriptedVelocity: this.sim.visit
          ? this.sim.owner.actualVelocity +
            (this.ownerShiftPx - this.lastOwnerShiftPx) / PX_PER_M / frameDt
          : undefined,
        collar: this.collar,
        tension: this.sim.leash.tension,
        frameDt,
      });
      this.owner.handPosition(this.actors, this.hand);
      this.updateTreatToss(frameDt);
      this.finds.update({
        anchorX,
        cameraPx,
        viewW: this.viewW,
        alpha,
        tint: this.actorTint,
        indoors: this.inShop,
        dt: frameDt,
      });
      this.kitten.update({
        anchorX,
        cameraPx,
        viewW: this.viewW,
        tint: this.actorTint,
        textScale: this.owner.speechScale,
        busy: this.hud.reading || this.owner.talking || this.othersTalking,
        dt: frameDt,
      });
      this.stepKitten(frameDt);
      this.placePolice(anchorX - cameraPx, alpha, frameDt);
      this.gags.update({
        anchorX,
        cameraPx,
        viewW: this.viewW,
        tint: this.actorTint,
        dt: frameDt,
      });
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
        const z = this.world.scale.x;
        umbrella.x0 = (umbrella.x0 - this.world.x) / z;
        umbrella.x1 = (umbrella.x1 - this.world.x) / z;
        umbrella.y = (umbrella.y - this.world.y) / z;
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
      this.snow?.update({
        anchorX,
        cameraPx,
        viewW: this.viewW,
        viewTop: 1080 - this.viewH,
        ground: this.groundTint,
        dt: frameDt,
      });
      this.stillFor = Math.abs(this.sim.owner.velocity) < 0.05 ? this.stillFor + frameDt : 0;
      this.sightings.update({
        ownerX: this.sim.owner.x,
        shibaX: this.sim.shiba.x,
        heading: this.sim.owner.heading,
        anchorX,
        cameraPx,
        viewW: this.viewW,
        light: this.light,
        away: this.inShop,
        screamed: this.screamed,
        still: this.stillFor,
        dt: frameDt,
      });
      this.screamed = false;
      this.updateDust(frameDt);
      this.updateShake(frameDt);
      // One thing to read at a time: choices, then whoever's talking, then messages.
      const { hud } = this;
      this.shoutFor = this.sim.theft ? this.shoutFor + frameDt : 0;
      hud.shouting =
        (this.shoutFor > 0 && this.shoutFor < SHOUT_FIRST_S) ||
        (this.sim.chatting && this.sim.asking!.t < TUNING.asks.gossip.opening) ||
        this.people.answering;
      if (hud.crowded) {
        this.owner.hush();
        this.keeper.bubble.hush();
        this.people.hush();
      }
      hud.talking = this.owner.talking || this.othersTalking || this.people.answering;
      hud.update(this.sim, frameDt);
      const snap = this.album ? this.spotter.update(this.sim, frameDt) : null;
      if (snap) this.takePhoto(snap);
      // Through the door nobody can see her talk: any bubble still up pops away, and
      // anything she wanted to say in the shop waits until they're back out.
      if (this.inShop) this.owner.hush();
      if (this.heldLine && !this.inShop && !this.nextLine) {
        this.nextLine = { text: this.heldLine, wait: 2.6 };
        this.heldLine = null;
      }
      if (this.winDelay > 0 && !this.inShop && !this.heldLine) {
        this.winDelay -= frameDt;
        if (this.winDelay <= 0) {
          this.keepPhotos();
          const { album } = this;
          const ending = this.ending();
          const picture = this.hud.showWin(
            this.sim,
            this.reason.shown,
            this.diary,
            this.reason.activity,
            this.daylight,
            {
              photos: bestOf(this.photos, 3),
              openFriends: this.friends?.open ?? null,
              bandana: this.bandana,
              album: album
                ? {
                    count: album.count() + (ending?.fresh ? 1 : 0),
                    of: ALBUM_KINDS.length,
                    open: album.open,
                  }
                : null,
              ending,
            },
          );
          if (ending && picture) this.keepEnding(ending.id, picture);
        }
      }
      // (A queued line waits while they're in a shop: nobody can see her say it.)
      this.chatAt = Math.max(0, this.chatAt - frameDt);
      const { news } = this;
      if (news && (news.wait -= frameDt) <= 0 && !this.othersTalking) {
        this.news = null;
        hud.toast(news.text, 4, 1);
      }
      const next = this.nextLine;
      if (next && !this.inShop) {
        next.wait -= frameDt;
        if (next.wait <= 0 && this.quietEnough) this.say(next.text);
        if (next.wait <= 0 && (this.owner.talking || next.wait < -OLD_LINE_S)) this.nextLine = null;
      }
    }
    this.lastOwnerPx = ownerPx + this.ownerShiftPx;
    this.lastOwnerShiftPx = this.ownerShiftPx;
    this.lastShibaPx = shibaPx + this.shibaShiftPx;
  }

  /** The hour's light on the sky, the street and whoever's on it (see light.ts). */
  private applyLight(): void {
    const { sim, lit } = this;
    const { when, clock } = this.heldLight ?? {
      when: this.daylight,
      clock: sim.time / sim.deadline,
    };
    const l = lightAt(when, clock, sim.weather.intensity, sim.snowy);
    this.groundTint = l.ground;
    this.light = l;
    this.goldenSky.alpha = l.goldenSky;
    this.duskSky.alpha = l.duskSky;
    this.goldenSky.visible = l.goldenSky > 0;
    this.duskSky.visible = l.duskSky > 0;
    this.sun.visible = this.sunDisc.visible = l.sun > 0.01;
    this.sun.alpha = 0.5 * l.sun;
    this.sunDisc.alpha = l.sun;
    this.sun.position.set(this.viewW * SUN_X, lerp(SUN_Y[0], SUN_Y[1], l.sunset));
    this.sunDisc.position.copyFrom(this.sun.position);
    for (const k of ['clouds', 'far', 'mid', 'facade', 'ground'] as const)
      lit[k].container.tint = l[k];
    lit.glass.container.tint = lit.glazing.container.tint = l.facade;
    lit.glass.container.alpha = l.glass;
    for (const [layer, alpha] of [
      [lit.spill, l.spill],
      [lit.lampPools, l.lamps],
      [lit.lampHeads, l.lamps],
      [lit.upstairs, l.lamps],
      [lit.midLights, l.lamps],
    ] as const) {
      layer.container.alpha = alpha;
      layer.container.visible = alpha > 0.005;
    }
    this.haze.visible = l.haze > 0;
    this.haze.alpha = l.haze;
    this.haze.tint = l.hazeColor;
    this.rooms.container.tint = l.rooms;
    this.door.setLight(l.facade, l.glass, l.rooms);
    this.doorLight = l;
    this.actorTint = l.actors;
    this.leash.graphics.tint = this.dust.container.tint = this.treat.tint = l.actors;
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
      (visit?.phase === 'inside' && insideClock(visit) >= INSIDE_BEATS.drop[0] + 0.25);
    if (
      visit?.buying &&
      dropped &&
      this.basket.at(-1) !== visit.kind &&
      !this.basket.includes(visit.kind)
    ) {
      this.basket.push(visit.kind);
      this.owner.setBasket(this.basket, this.sim.seed);
    }
    const beat = doorBeat(visit, this.sim.doorHold);
    this.owner.setTurnTime(visit?.phase === 'balk' ? BALK_TURN_S : null);
    // Over the door: ▲ if they can go in, a no-go sign if there's no going in.
    // (Which shops are worth it is the list's job, and the words are all at the top.)
    const { doorDeed, noGo } = sim;
    const at = visit?.chunk ?? near?.chunk ?? null;
    const sign = at === null ? null : doorDeed?.chunk === at ? 'in' : noGo === at ? 'no' : null;
    if (frameDt > 0)
      this.door.update(beat?.door ?? 0, beat?.lit ?? 0, sign, this.saidBoxes(), frameDt);
    // Inside, the beats assume the window is to the right; mirror them if it's left.
    const wd = this.door.windowDir;
    const mirrorYaw = (y: number) =>
      wd > 0 ? y : Math.atan2(Math.sin(Math.PI - y), Math.cos(Math.PI - y));
    // Where they stand at the window: her in the far pane, Miwa in the near one (clear of
    // the centre bar, nose and all).
    const spot = Math.abs(this.door.windowOffsetPx);
    // Coming out she stands aside (behind where they're heading) to let Miwa past.
    const heading = sim.owner.heading;
    // (A quick visit: both at the near pane, she on its far side.)
    const [hers, miwas] = beat?.nearPane ? [-0.25, -0.8] : [0.45, -0.47];
    this.ownerShiftPx =
      wd * (beat?.ownerShift ?? 0) * (spot + hers * PX_PER_M) -
      heading * (beat?.ownerAside ?? 0) * OWNER_ASIDE_PX;
    this.shibaShiftPx = wd * (beat?.shibaShift ?? 0) * (spot + miwas * PX_PER_M);
    this.ownerFacing = beat?.ownerFacing ? ((beat.ownerFacing * wd) as -1 | 1) : null;
    this.owner.root.x += this.ownerShiftPx;
    this.shiba.root.x += this.shibaShiftPx;

    // Front/back walking: her steps follow the ground she covers (in or out of the
    // doorway, and the side step to let Miwa past), as on the street, so she never
    // walks on the spot. A step always finishes (feet back together, at a half cycle)
    // before she stands, and the next one starts from there, so a foot never pops up
    // or drops mid-stride; how much she's walking eases in and out.
    if (beat?.ownerView) {
      const m = doorwayMetres(beat.ownerDepth);
      const side = (this.ownerShiftPx / OWNER_ASIDE_PX_PER_M) * SIDESTEP_WEIGHT;
      const moved = Number.isNaN(this.lastDoorM)
        ? 0
        : Math.hypot(m - this.lastDoorM, side - this.lastDoorSide);
      this.lastDoorM = m;
      this.lastDoorSide = side;
      const walking = moved > 1e-4;
      const half = this.doorStepPhase * 2;
      const midStep = half - Math.floor(half) > 1e-4;
      if (walking) this.doorStepPhase += moved / DOOR_STRIDE_M;
      else if (midStep) {
        const next = this.doorStepPhase + frameDt * DOOR_FINISH_CYCLES_PER_S;
        this.doorStepPhase = Math.floor(next * 2) > Math.floor(half) ? Math.ceil(half) / 2 : next;
      }
      this.doorWalk = damp(this.doorWalk, walking || midStep ? 1 : 0, 10, frameDt);
    } else {
      this.doorStepPhase = 0;
      this.doorWalk = 0;
      this.lastDoorM = NaN;
    }
    // Coming out she angles off toward the open side of the doorway as she slips past.
    const outAngle =
      visit?.phase === 'out'
        ? heading * 0.5 * smoothstep(clamp01((visit.t - TUNING.shops.outAsideAt) / 0.4))
        : 0;
    // (Watching the street go by, she sits looking out at it: at us.)
    const watching = sim.wish?.id === 'sit' && sim.wish.showing && sim.shiba.phase === 'active';
    this.shiba.setYawOverride(
      beat?.shibaYaw != null
        ? mirrorYaw(beat.shibaYaw) - outAngle
        : watching
          ? Math.PI / 2 - 0.45 * sim.shiba.facing
          : null,
    );
    this.shiba.setDepthWalk(beat?.shibaWalk ?? 0);
    const sc = beat?.shibaScript;
    this.shiba.setScript(
      sc
        ? { ...sc, look: (sc.look ?? 0) * wd }
        : ((sim.halted ? GUILTY : null) ??
            this.askScript ??
            this.waitingScript ??
            this.pawScript ??
            this.petScript ??
            this.wishScript ??
            this.gags.script ??
            this.snow?.script ??
            null),
    );

    const walkers = [
      { root: this.owner.root, d: beat?.ownerDepth ?? 0, mask: this.door.ownerMask, z: 10 },
      { root: this.shiba.root, d: beat?.shibaDepth ?? 0, mask: this.door.shibaMask, z: 11 },
    ];
    let anyClipped = false;
    for (const { root, d, mask, z } of walkers) {
      if (d <= 0) {
        root.mask = null;
        mask.visible = false; // an unused mask would draw as a plain white rect
        root.tint = this.actorTint;
        continue;
      }
      // Up the sidewalk to the doorstep…
      // (Linear: the beats already ease, and easing twice bunched the step up onto the
      // doorstep into a lurch.)
      const a = clamp01(d / DOORSTEP);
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
      root.tint = lerpColor(this.actorTint, INSIDE_TINT, Math.min(u, 1));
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
      // (Trying the door she balks at, it's the going-in hands too.)
      const goingIn = visit?.phase === 'in' || visit?.phase === 'balk';
      const doorHand = (goingIn ? hs : -hs) as -1 | 1;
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
      if (goingIn) {
        const across = doorHand * handle.x; // + on her door-hand side
        grip *= smoothstep(clamp01(across / PUSH_LET_GO));
        gripX = doorHand * Math.max(across, PUSH_HAND_MIN_X);
      }
      // Browsing, her free hand (inside, the one without the leash) goes to the shelf,
      // up in front of her face to look at the thing, or over to the basket.
      const h = beat.hand;
      const out = h ? h.shelf + h.inspect + h.basket : 0;
      let reach: { side: -1 | 1; x: number; y: number; amount: number };
      if (h && out > 1e-3) {
        const shelfY = beat.shelfHigh ? SHELF_REACH.y : SHELF_REACH.y + SHELF_LOW;
        const shelfX = beat.shelfHigh ? SHELF_REACH.x : SHELF_REACH.x + 8;
        const bp = this.owner.basketPoint(-doorHand as -1 | 1);
        reach = {
          side: doorHand,
          x:
            (h.shelf * doorHand * shelfX + h.inspect * doorHand * INSPECT_AT.x + h.basket * bp.x) /
            out,
          y: (h.shelf * shelfY + h.inspect * INSPECT_AT.y + h.basket * bp.y) / out,
          amount: Math.min(1, out),
        };
      } else {
        // (The grip sits a little below the wrist: see OwnerFacing's hand.)
        reach = { side: doorHand, x: gripX, y: handle.y - 9, amount: grip };
      }
      // Where she looks, on screen: along the shelf (by the window side), at her hand
      // or the basket (by which hand's which), down at Miwa (on the door side of her).
      // (At a door she balks at, Miwa's out on the street on her own side of the door.)
      const miwaSide = visit?.phase === 'balk' ? Math.sign(sim.shiba.x - sim.owner.x) || 1 : -wd;
      const look =
        (beat.ownerScan ?? 0) * wd +
        (beat.lookHand ?? 0) * doorHand * 0.35 -
        (beat.lookBasket ?? 0) * doorHand * 0.3 +
        (beat.lookMiwa ?? 0) * miwaSide * 0.4;
      this.owner.setFacingPose({
        view: beat.ownerView,
        phase: this.doorStepPhase,
        walk: this.doorWalk,
        reach,
        leashSide: -doorHand as -1 | 1,
        blink: false,
        turn: (beat.ownerTurn ?? 0) * (visit?.phase === 'balk' ? miwaSide : doorHand),
        look,
        nod: beat.ownerNod ?? 0,
        shrug: beat.ownerShrug ?? 0,
        holding: beat.holding && visit ? visit.kind : null,
        // Looking at it or putting it in the basket, the hand's in front of her.
        reachInFront: !!beat.hand && beat.hand.inspect + beat.hand.basket > beat.hand.shelf,
        // ... and the other hand lifts the basket to meet it.
        reachOther: beat.hand?.basket
          ? {
              side: -doorHand as -1 | 1,
              ...this.owner.basketHold(-doorHand as -1 | 1),
              amount: beat.hand.basket,
            }
          : null,
      });
    } else {
      this.owner.setFacingPose(null);
    }
    // The leash goes in with them, clipped the same way.
    this.leash.graphics.mask = anyClipped ? this.door.leashMask : null;
    this.door.leashMask.visible = anyClipped;
    this.leash.graphics.zIndex = this.shiba.root.zIndex - 0.5;
  }

  /**
   * Sat by the shy one's planter: a look at it, a look round at you, a look at it. Well?
   */
  private get waitingScript(): ShibaScript | null {
    const { shyOne, shiba, time } = this.sim;
    if (!shyOne) return null;
    const asking = Math.sin((time * Math.PI * 2) / ASK_EVERY_S) > 0;
    return asking
      ? { sit: 1, head: -0.3, ears: 0.45, wag: 0.7, look: shiba.facing * 2.4 }
      : { sit: 1, head: 0.12, ears: 0.3, wag: 0.3 };
  }

  /** Sat in front of somebody, a paw held out: up, a good shake once they have it, and down. */
  private get pawScript(): ShibaScript | null {
    const { paw } = this.sim;
    if (!paw?.given) return null;
    const { t } = paw;
    const you = paw.chunk === null;
    const up = t > PAW_UP_S && t < TUNING.paw.shakeFor - PAW_DOWN_S;
    // (On your knee she pats, twice or so; a hand gives her a proper shake.)
    const shakes = t > PAW_SHAKE_S[0] && t < PAW_SHAKE_S[1];
    const shake = shakes ? Math.sin((t - PAW_SHAKE_S[0]) * (you ? 9 : 13)) * (you ? 9 : 6) : 0;
    return { sit: 1, head: -0.32, ears: 0.35, wag: 0.9, paw: up ? 1 : 0, shake };
  }

  /** Under your hand: ears flat, eyes shut, leaning into it. Or leaning out of it. */
  private get petScript(): ShibaScript | null {
    const { pet, shiba } = this.sim;
    if (!pet?.given) return null;
    const { t, left } = pet;
    if (pet.ducks) {
      // Down goes her head, just as you get there. You try again; so does she.
      const again = t > DUCK_AGAIN_S;
      const duck = t < DUCK_AT_S ? 0 : again || t < DUCK_AGAIN_S - 0.35 ? 1 : 0.55;
      const look = again && left > 0.25 ? -shiba.facing * 0.5 : 0;
      return { sit: 1, head: 0.12, ears: -0.95, tail: 0.2, wag: 0, duck, look };
    }
    const { on, k } = strokeAt(t);
    if (!this.petHandOn) return { sit: 1, head: -0.28, ears: -0.35, wag: 1 };
    // (Her head gives a little under each stroke, and comes up for the next.)
    const head = -0.16 + (on ? 0.12 * Math.sin(Math.PI * k) : -0.06);
    return { sit: 1, head, ears: -0.85, wag: 1, sleep: true };
  }

  /** What she'd love today, shown as well as a shiba can. */
  private get wishScript(): ShibaScript | null {
    const { wish, shiba } = this.sim;
    if (!wish?.showing || shiba.phase !== 'active') return null;
    const t = shiba.phaseTime;
    const pulse = (from: number, to: number) =>
      t > from && t < to ? Math.sin((Math.PI * (t - from)) / (to - from)) : 0;
    switch (wish.id) {
      case 'stroke':
        // Right up against your leg, looking up, bumping your hand with her head.
        return { head: -0.42 - 0.2 * Math.max(0, Math.sin(t * 6)), ears: -0.6, wag: 1 };
      case 'howl': {
        // Chin up, a deep breath, here it comes… and no. And again. And a look at you.
        const jaw = 0.55 * pulse(0.45, 0.85) + 0.8 * pulse(1.2, 1.7);
        const up = t < 1.85;
        return {
          head: up ? -0.62 : -0.1,
          ears: up ? -0.45 : 0.45,
          wag: 0,
          jaw,
          look: up ? 0 : this.towardOwner * 0.7,
        };
      }
      case 'sit': {
        // Down she sits, and watches the world: this way, that way. No hurry.
        const content = wish.sat > 1.5;
        return {
          sit: 1,
          head: -0.06,
          ears: 0.15,
          wag: content ? 0.6 : 0.3,
          look: 0.4 * Math.sin(t * 1.3),
          sleep: wish.granted,
        };
      }
      case 'stick':
        if (wish.showing.at === 'back')
          // It's back there! (A look at it, a look at you.)
          return t % 1.6 < 1.05
            ? { head: -0.12, ears: 0.6, wag: 0.4 }
            : { head: -0.4, ears: 0.4, wag: 0.8 };
        return t < 1.3
          ? { head: 0.6, ears: 0.4, wag: 0.8, snuffle: true }
          : { head: -0.3, ears: 0.5, wag: 1, look: this.towardOwner * 0.7 };
    }
  }

  /** Which way she turns her head to look round at you (0: you're in front of her). */
  private get towardOwner(): number {
    const { shiba, owner } = this.sim;
    return Math.sign(owner.x - shiba.x) === shiba.facing ? 0 : shiba.facing;
  }

  /** You, wondering what it is; and finding out. */
  private wishLine(e: SimEvent): void {
    const { voice } = this;
    if (e.type === 'wishHint') {
      const clues = voice.wishClues[e.wish];
      const lines = e.level === 1 ? voice.wishAsk : e.level === 2 ? clues.some : clues.plain;
      // (A stick has its own sign.)
      if (this.sim.special?.kind === 'stick') return;
      this.nextLine = { text: this.line(lines), wait: 1 }; // (see her first)
    }
    if (e.type === 'wishNo')
      this.nextLine = {
        text: this.line(voice.wishNo[e.tried]),
        wait: e.tried === 'pet' || e.tried === 'scream' ? 2.4 : 1.8,
      };
    if (e.type === 'wishGranted') {
      this.foundAt = this.sim.time; // (that's the news, not her mood)
      this.nextLine = null;
      this.speak(this.line(voice.wishYes[e.wish]), true);
    }
  }

  /** The hand's there (not on its way, or on its way back). */
  private get petHandOn(): boolean {
    const { pet } = this.sim;
    return !!pet?.given && pet.t > TUNING.pet.reach * 0.7 && pet.left > TUNING.pet.reach * 0.6;
  }

  /** Bent down to her: where the free hand's going, and how far it's to be there. */
  private get petting(): { at: Point; k: number } | null {
    const { pet, shiba } = this.sim;
    if (!pet || shiba.phase !== 'active') return null;
    const { petPt } = this;
    if (!pet.given) return { at: this.shiba.strokePoint(0, 30, petPt), k: 0 };
    const out = pet.left > TUNING.pet.reach * 0.6 ? 1 : 0;
    if (pet.ducks) {
      // Out; stopped short; a second go, a little nearer.
      const near = pet.t > DUCK_AGAIN_S ? 14 : 22;
      return { at: this.shiba.strokePoint(0, near, petPt), k: out };
    }
    const { on, k, lift } = strokeAt(pet.t);
    const n = Math.floor(pet.t / STROKE_S);
    if (on && this.petHandOn && n !== this.strokes) {
      this.strokes = n;
      this.audio?.stroke();
    }
    return { at: this.shiba.strokePoint(k, 4 + lift, petPt), k: out };
  }

  /** What you say to her as you do. */
  private petLine(e: SimEvent): void {
    if (e.type === 'petGiven') this.strokes = -1;
    if (e.type === 'petted' && !e.praised) this.speak(this.line(this.voice.pet));
    if (e.type === 'petEnd' && e.ducks) {
      this.speak(this.line(this.voice.petDuck));
    }
  }

  /**
   * How far over toward a greeted dog's line Miwa is (0 = on the walking line, 1 = on
   * the dog's). Driven by the ground she covers, not time, so she never slides sideways
   * standing still: over as she trots the last stretch up to it, back out as she leaves.
   */
  private greetVeerAt(shibaX: number): number {
    const sh = this.sim.shiba;
    const { paw } = this.sim;
    const toBox = this.sim.cats.some((c) => c.kittens && c.x === sh.lookX);
    const toCat = !toBox && this.sim.cats.some((c) => c.x === sh.lookX);
    const toPasser = this.sim.passer?.stopAt === sh.lookX;
    const greeting =
      sh.phase === 'active' &&
      sh.targetX !== null &&
      (sh.behavior === 'greet'
        ? this.sim.dogs.some((d) => d.x === sh.lookX) || toCat || toPasser || toBox
        : sh.behavior === 'paw' && paw !== null && paw.chunk !== null);
    let v = this.greetVeer;
    if (greeting) {
      // (A cat on her way over: the spot moves, and it's still the same hello.)
      if (v && v.leftX === null && toCat) v.spot = sh.targetX!;
      if (!v || v.leftX !== null || v.spot !== sh.targetX)
        v = { spot: sh.targetX!, leftX: null, k: 0, lane: toBox ? 0 : GREET_LANE };
      // (Never further back out than she was: a greet picked up mid-way carries on.)
      const k = smoothstep(clamp01(1 - Math.abs(shibaX - v.spot) / GREET_VEER_IN_M));
      v.k = Math.max(v.k, k);
      this.greetVeer = v;
      return v.k;
    }
    if (!v) return 0;
    if (v.leftX === null) v.leftX = shibaX;
    const k = v.k * smoothstep(clamp01(1 - Math.abs(shibaX - v.leftX) / GREET_VEER_OUT_M));
    if (k <= 0) this.greetVeer = null;
    return k;
  }

  /**
   * The treat she's let go of: a lob from her hand to Miwa's mouth, following Miwa if
   * she moves (she's coming to heel for it), turning over as it flies; Miwa watches it
   * in and snaps it out of the air.
   */
  private updateTreatToss(dt: number): void {
    const shy =
      this.treatFor === null
        ? undefined
        : this.treatFor === 'police'
          ? this.police?.shiba
          : this.treatFor === 'kitten'
            ? this.kitten
            : this.dogViews.get(this.treatFor);
    const mouth = () => {
      if (shy) return this.actors.toLocal(shy.mouthGlobal(this.treatPt), undefined, this.treatPt);
      const p = this.actors.toLocal(this.shiba.noseGlobal(this.treatPt), undefined, this.treatPt);
      // (Just in front of her muzzle: lobbed from behind her, it drops past her nose into
      // her mouth instead of landing on her head.)
      p.x += this.sim.shiba.facing * TREAT_AHEAD_OF_NOSE * Math.abs(this.shiba.root.scale.x);
      p.y += TREAT_MOUTH_BELOW_NOSE;
      return p;
    };
    const gift = this.biscuitDue ? this.people.tossBiscuit(this.treatPt) : null;
    this.biscuitDue = false;
    if (gift) this.actors.toLocal(gift, undefined, this.treatPt);
    if (gift || this.owner.takeTreatToss(this.actors, this.treatPt)) {
      const { x: x0, y: y0 } = this.treatPt;
      const to = mouth();
      const d = Math.hypot(to.x - x0, to.y - y0);
      this.treatFlight = {
        x0,
        y0,
        t: 0,
        T: clamp(TREAT_FLIGHT_S + d / TREAT_PX_PER_S, TREAT_FLIGHT_S, TREAT_FLIGHT_MAX_S),
        h: TREAT_ARC_PX + d * TREAT_ARC_PER_PX,
        spin: Math.sign(to.x - x0) || 1,
      };
    }
    const f = this.treatFlight;
    this.treat.visible = f !== null;
    if (!f) return;
    f.t += dt;
    const u = clamp01(f.t / f.T);
    const to = mouth();
    this.treat.position.set(lerp(f.x0, to.x, u), lerp(f.y0, to.y, u) - 4 * f.h * u * (1 - u));
    this.treat.rotation = f.spin * u * TREAT_TURNS * Math.PI * 2;
    this.treat.scale.set(Math.abs(this.owner.root.scale.y) * TREAT_SCALE);
    if (u < 1) {
      this.shiba.watchTreat(
        this.treat.getGlobalPosition(this.treatPt),
        shy ? 0 : TREAT_JAW_OPEN * smoothstep(clamp01((u - TREAT_JAW_FROM) / (1 - TREAT_JAW_FROM))),
      );
      return;
    }
    this.treatFlight = null;
    this.treat.visible = false;
    if (this.treatFor !== null) {
      shy?.catchTreat();
      this.treatFor = null;
      this.shiba.watchTreat(null);
    } else this.shiba.catchTreat();
  }

  private shopEvent(e: SimEvent): void {
    const v = this.sim.visit;
    if (v) this.lastVisitEager = v.eager === true;
    if (e.type === 'shopEnter' && this.sim.theft) this.nextLine = null; // (in to pay: old news)
    if (e.type === 'enterBlocked') this.hud.toast('Settle her down first, then try the door', 2.2);
    // The list finished out on the street (only the debug win does this; a real one
    // ends coming out of a shop, below): her line, then the card.
    if (e.type === 'listDone' && !this.sim.visit) {
      this.speak(this.fill(this.line(this.voice.done)), true);
      this.winDelay = 1.8;
    }
    if (e.type === 'bought') this.boughtThisVisit = e.kind; // (ticked off as they come out)
    if (e.type === 'soldOut') this.soldOutThisVisit = e.kind;
    if (e.type === 'shopExit') {
      if (e.regular) this.foundAt = this.sim.time; // (that's the news, not her mood)
      if (e.also) {
        this.basket.push(e.also);
        this.owner.setBasket(this.basket, this.sim.seed);
      }
      const bought = this.boughtThisVisit;
      const soldOut = this.soldOutThisVisit;
      this.boughtThisVisit = this.soldOutThisVisit = null;
      // Somebody in there fed Miwa: she says so (after the shopping line, if there is one).
      // (Or it's what they'd saved for her; or they've just put last time right.)
      const { fed, fedAny, saved, settled } = this.voice;
      const fedLine =
        e.regular === 'owed'
          ? this.line(settled)
          : e.regular === 'fond'
            ? this.line(saved)
            : e.fed
              ? this.line(fed[e.kind] ?? fedAny)
              : null;
      // (What was bought is ticked off the list, and what they think of it she says herself.)
      const also = e.also ? itemPhrase(e.also, this.sim.seed, this.ownerId) : null;
      const news = e.turn ? shopNews(e.turn, e.kind, Math.random(), also) : null; // (treats, or a hot drink: that shows on the button, or the bar)
      if (this.sim.won && !this.hud.winVisible) {
        this.speak(this.fill(this.line(this.voice.done)), true);
        this.winDelay = 1.8; // let her line land, then the card
      } else if (news) {
        this.hud.toast(news, 2.4, 1); // (that's what there is to read)
      } else if (e.gag) {
        // What you've just seen her do. (What was bought is in the toast.)
        const line = this.line(this.voice.gags[e.gag]);
        if (STOLEN.has(e.gag)) this.nextLine = { text: line, wait: SHOUT_S };
        else this.speak(line, true);
      } else if (bought) {
        // Pleased with what she got (a fresh line each time).
        const line = this.line(this.voice.bought[bought]);
        this.speak(line.replace('{item}', itemName(bought, this.sim.seed, this.ownerId)), true);
        if (fedLine) this.nextLine = { text: fedLine, wait: 2.6 };
      } else if (soldOut) {
        const line = this.line(this.voice.soldOut)
          .replace('{item}', itemPhrase(soldOut, this.sim.seed, this.ownerId))
          .replace('{shop}', SHOP_ITEMS[soldOut].shop);
        this.speak(line, true);
        if (fedLine) this.nextLine = { text: fedLine, wait: 2.8 };
      } else if (e.snubbed) {
        this.speak(this.line(this.voice.snubbed), true);
      } else if (fedLine) {
        this.speak(fedLine, true);
      } else {
        // An ordinary visit: only what anybody could have seen.
        const exitLine = this.line(this.voice.exit[e.kind]);
        const eager = this.lastVisitEager && Math.random() < 0.4;
        this.speak(eager ? this.line(this.voice.eager) : exitLine);
      }
    }
    if (e.type === 'theft' || e.type === 'theftEnd') this.foundAt = this.sim.time;
    if (e.type === 'theftEnd' && e.how === 'away') {
      this.nextLine = null; // (old news: there's a line for this)
      const got = this.boughtThisVisit;
      this.boughtThisVisit = null;
      if (got) this.loot = { kind: got, left: 0.65 };
      if (!this.sim.won) this.speak(this.line(this.voice.away), true);
      this.hud.toast('Word gets round: no shop will spoil her today', 3, 3);
    }
    if (e.type === 'theftEnd' && e.how === 'paid') {
      if (!this.sim.won) this.speak(this.line(this.voice.paid), true);
    }
    if (e.type === 'doorBarred') {
      this.speak(this.line(this.voice.barred));
    }
    if (e.type === 'shopPull') {
      this.speak(this.line(this.voice.pull));
    }
    if (e.type === 'shopBalk') {
      this.speak(this.line(this.voice.balk));
    }
    if (e.type === 'doorRefused') {
      this.speak(this.line(this.voice.refused));
    }
    if (e.type === 'reconsidered') {
      this.speak(this.line(this.voice.reconsider));
    }
  }

  /** The clock: a nudge when it's getting late; out of time, home (the card follows). */
  private clockEvent(e: SimEvent): void {
    if (e.type === 'timeWarn') {
      this.speak(this.fill(this.line(this.voice.warn)), true);
    }
    if (e.type === 'timeUp') {
      this.speak(this.fill(this.line(this.voice.timeUp)), true);
      this.winDelay = 2.4;
    }
  }

  /**
   * She chats about the animals they meet (a fresh line each time). A friendly dog's
   * line waits for Miwa's verdict (the reaction that follows dogSpotted).
   */
  private animalLine(e: SimEvent): void {
    if (this.sim.theft) return; // (no stopping to chat on the run)
    const say = (key: AnimalLine) => this.speak(this.line(this.voice.animals[key]));
    if (e.type === 'kittensSpotted') say('kittens');
    if (e.type === 'catSpotted') say(e.ignored ? 'catIgnored' : 'cat');
    if (e.type === 'birdsSpotted') say(e.ignored ? 'birdsIgnored' : 'birds');
    if (e.type === 'dogSpotted') {
      if (e.temperament === 'yappy') say('yappy');
      else if (e.alone) this.speak(this.line(this.voice[e.alone === 'lost' ? 'pupLost' : 'shy']));
      else {
        const friend = this.sim.dogs.find((d) => d.id === e.id)?.friend;
        if (friend) this.speak(this.line(this.voice.friends[friend].hello));
        else this.dogPending = true;
      }
    } else if (e.type === 'reaction' && this.dogPending) {
      this.dogPending = false;
      if (e.feeling === 'love' || e.feeling === 'curious') say('greet');
      else if (e.feeling === 'wary') say('bigDog');
      else say('dogIgnored');
    }
  }

  /** Officer Kuma, coming, stopping them, and going. */
  private placePolice(offset: number, alpha: number, dt: number): void {
    const { police } = this.sim;
    if (!police) {
      this.police?.destroy();
      this.police = null;
      return;
    }
    this.police ??= new PoliceView(this.actors);
    this.police.update(police, { alpha, dt, offset, tint: this.actorTint }, () =>
      this.audio?.policeBark(this.panX(this.police!.shiba.root.x)),
    );
  }

  /** Sitting for her portrait; or sitting through a long story. */
  private get askScript(): ShibaScript | null {
    const { asking, chatting } = this.sim;
    if (!asking) return null;
    if (!chatting) return { sit: 1, head: -0.12, ears: 0.5, tail: -0.1, wag: 0.6 };
    const t = asking.heardAt === null ? 0 : asking.t - asking.heardAt; // (it's a long story)
    const jaw = t > 1.5 && t < 2.7 ? Math.max(0, Math.sin((t - 1.5) * 2.6)) : 0;
    return { sit: 1, head: 0.12 - 0.4 * jaw, ears: -0.3 - 0.3 * jaw, look: 0.5, jaw, wag: 0 };
  }

  /** People with something for you: what comes of it, and what whoever's walking her says. */
  private askEvent(e: Extract<SimEvent, { type: 'ask' }>): void {
    const { sim } = this;
    this.foundAt = sim.time;
    this.owner.hush();
    if (e.how === 'start') {
      this.nextLine = null;
      return;
    }
    // (He says what he's after, the arrow's on the door, and it's in the basket: on to him with it.)
    if (e.how === 'agreed' || e.how === 'bought') return;
    if (e.kind === 'swap' && e.what) {
      // Theirs, out of the basket (unless there's one for you in there too)…
      const theirs = shopAt(sim.seed, e.chunk).kind;
      const to = this.people.handOf(e.chunk, this.treatPt)?.clone();
      if (to) {
        const g = drawnItem(theirs, sim.seed);
        this.finds.fromBasket(g, to, () => this.people.give(e.chunk, theirs));
      }
      const i = this.basket.indexOf(theirs);
      if (i >= 0 && !sim.list.some((l) => l.kind === theirs && l.got)) this.basket.splice(i, 1);
      this.owner.setBasket(this.basket, sim.seed);
      // …and yours, into it.
      const from = this.people.handOver(e.chunk, this.treatPt);
      if (from) {
        this.finds.toBasket(drawnItem(e.what, sim.seed), from);
      }
      this.boughtThisVisit = null;
      this.loot = { kind: e.what, left: 0.7 };
    }
    if (e.kind === 'gossip' && e.how === 'done') this.pointTheWay(0.7); // (once she's said her bit)
    if (sim.won) return;
    const how = e.how === 'done' ? e.kind : e.how;
    // (Them first: it's their moment.)
    this.nextLine = { text: this.line(this.voice.asks[how]), wait: 2.2 };
  }

  /** Somebody's given you something for saying hi: up it goes, for all to see. */
  private helloEvent(e: Extract<SimEvent, { type: 'hello' }>): void {
    const { sim } = this;
    const { passer } = sim;
    const at =
      e.chunk === null
        ? passer && { x: passer.x, side: passer.dir }
        : sim.people.find((p) => p.chunk === e.chunk);
    if (!at) return;
    const c = new Container({ label: BUBBLE });
    c.addChild(new Graphics().circle(0, 0, 25).fill(0xfff8ee), drawGift(e.gift));
    c.zIndex = 61;
    this.actors.addChild(c);
    this.gifts.push({ c, t: 0, x: at.x, side: at.side });
    this.foundAt = sim.time;
    if (e.gift === 'tip') this.pointTheWay(2.4);
  }

  /** Which way the shop you've just been told about is. */
  private pointTheWay(wait: number): void {
    const { tip, owner, seed } = this.sim;
    if (!tip) return;
    const what = itemName(tip.kind, seed, this.ownerId);
    this.news = { text: `${what}: that way ${tip.x > owner.x ? '▶' : '◀'}`, wait };
  }

  private liftGifts(offset: number, dt: number): void {
    for (const g of this.gifts) {
      g.t += dt / GIFT_S;
      g.c.position.set(
        g.x * PX_PER_M + offset + g.side * 62,
        GIFT_Y - 60 * (1 - (1 - Math.min(1, g.t)) ** 2),
      );
      g.c.alpha = clamp01((1 - g.t) * 3);
      g.c.scale.set(this.hud.boxScale * (1 + 0.35 * Math.max(0, 1 - g.t * 6)));
      if (g.t >= 1) g.c.destroy({ children: true });
    }
    for (let i = this.gifts.length - 1; i >= 0; i--)
      if (this.gifts[i]!.t >= 1) this.gifts.splice(i, 1);
  }

  /** The missing kitten: a bit more of the story, and what they make of it. */
  private kittenEvent(e: SimEvent): void {
    if (e.type !== 'kitten') return;
    const { what } = e;
    if (what === 'treat') {
      this.treatFor = 'kitten';
      this.owner.tossTreat();
      return;
    }
    this.foundAt = this.sim.time;
    // (Whoever's told you something, or got her back, goes first.)
    const first = what === 'told' || what === 'home';
    const text = this.line(this.voice.kitten[what]);
    if (first) this.nextLine = { text, wait: 2.6 };
    else this.speak(text, true);
    if (what === 'poster')
      this.news = { text: 'Lost: Mame, a white kitten with one black ear', wait: 1.2 };
    if (what === 'told' && e.known) {
      const way = this.sim.hunt!.planter! > this.sim.owner.x ? '▶' : '◀';
      this.news = { text: `Mame’s behind a planter, that way ${way}`, wait: 2.4 };
    }
    if (what === 'home') {
      this.owner.setRider(false);
      this.ridesIn = 0;
      const at = { x: this.sim.hunt!.landsAt * PX_PER_M + this.streetPx, y: laneY(CAT_LANE) };
      const right = this.sim.hunt!.landsAt > this.sim.owner.x;
      const down = drawLeap(new Graphics(), right ? 1 : -1);
      this.finds.fromBasket(down, this.actors.toGlobal(at), () => {});
      this.bandanaIn = 1.4;
    }
  }

  /** The kitten's head comes up out of the basket; and Miwa's bandana goes on, in a puff. */
  private stepKitten(dt: number): void {
    if (this.ridesIn > 0 && (this.ridesIn -= dt) <= 0) this.owner.setRider(true);
    if (this.bandanaIn <= 0 || (this.bandanaIn -= dt) > 0) return;
    this.wearBandana();
    this.shiba.hop(20);
    for (const dir of [-1, 1])
      this.dust.burst(this.collar.x, this.collar.y, 5, dir, this.shiba.root.scale.y * 1.2);
  }

  private wearBandana(): void {
    if (this.bandana) return;
    this.bandana = true;
    this.shiba.wearAtThroat(miwasBandana(), 6);
  }

  /** Where the street's zero is on screen, now (px). */
  private get streetPx(): number {
    return this.viewW * this.anchor - this.cameraX * PX_PER_M;
  }

  private policeEvent(how: 'halt' | 'ticket' | 'bribed' | 'ran'): void {
    const view = this.police;
    this.foundAt = this.sim.time;
    if (how === 'halt') {
      this.nextLine = null;
      view?.halt();
      return;
    }
    const from = view?.takePad(this.treatPt);
    if (how === 'ticket' && from) {
      this.finds.toBasket(drawTicket(new Graphics()), from);
      this.hud.toast('A ticket! But the shops forgive her', 3, 1);
    }
    if (how === 'bribed') {
      this.treatFor = 'police';
      this.owner.tossTreat();
    }
    if (!this.sim.won) this.speak(this.line(this.voice.police[how]), true);
  }

  /** …and about the ones who need a little help. */
  private needyLine(e: SimEvent): void {
    const { voice } = this;
    if (e.type === 'shyWaiting') {
      this.dogViews.get(e.id)?.onWaited();
    }
    if (e.type === 'treatShared') {
      this.foundAt = this.sim.time;
      this.treatFor = e.id;
      this.owner.tossTreat();
      this.speak(this.line(voice.shared));
    }
    if (e.type === 'shyOut') {
      this.foundAt = this.sim.time;
      this.dogViews.get(e.id)?.onOut();
      const last = this.diary.shared === 'last';
      this.nextLine = { text: this.line(last ? voice.lastTreat : voice.shyOut), wait: 0.9 };
    }
  }

  /** …and about what she's turned up. */
  private findLine(e: SimEvent): void {
    if (e.type === 'find') {
      this.foundAt = this.sim.time;
      if (e.kind === 'stick') return; // (it's what she wished for: see wishLine)
      const lines =
        e.kind === 'friend'
          ? this.voice.friends[e.friend ?? 'kuro'].along
          : this.voice.finds[e.kind];
      this.speak(this.line(lines), true);
    }
    if (e.type === 'metAgain') {
      this.foundAt = this.sim.time;
      const { what, how, from } = e;
      const gift = what && this.people.fanGift(this.treatPt);
      if (what && gift) {
        // Something off the list, straight into the basket.
        this.finds.toBasket(drawnItem(what, this.sim.seed), gift);
        this.boughtThisVisit = null;
        this.loot = { kind: what, left: 0.7 };
        this.hud.toast(
          `A friend’s got you ${itemPhrase(what, this.sim.seed, this.ownerId)}!`,
          3,
          2,
        );
      } else this.biscuitDue = how === 'returned';
      const { robbed, friend, metAgain } = this.voice;
      const lines = how === 'kept' ? robbed : from === 'wallet' ? friend : metAgain;
      this.nextLine = { text: this.line(lines), wait: 2 }; // (hello first)
    }
    if (e.type === 'friendsMeet') {
      const line = this.line(this.voice.play);
      this.speak(line.replace('{a}', friendName(e.guest)).replace('{b}', friendName(e.host)));
    }
    if (e.type === 'notTheirs') {
      this.foundAt = this.sim.time;
      this.nextLine = { text: this.line(this.voice.walletNot), wait: 2 };
    }
    if (e.type !== 'findEnd') return;
    this.foundAt = this.sim.time;
    if (e.kind === 'wallet') {
      if (e.how === 'returned') {
        this.nextLine = { text: this.line(this.voice.walletBack), wait: 2.4 }; // (thanks first)
      } else if (e.how === 'kept') {
        this.speak(this.line(this.voice.walletKept), true);
        this.hud.toast('You kept it. Miwa trusts you less', 3, 2);
      }
      return;
    }
    if (e.kind === 'puppy') {
      const home = e.how === 'returned';
      const text = this.line(home ? this.voice.pupHome : this.voice.pupKept);
      if (home)
        this.nextLine = { text, wait: 2.4 }; // (them first)
      else this.speak(text, true);
      return;
    }
    if (e.how === 'returned') {
      this.nextLine = { text: this.line(this.voice.gloveBack), wait: 2.4 }; // (thanks first)
    } else if (e.how === 'kept') {
      this.speak(this.line(this.voice.gloveKept), true);
    } else if (e.friend && e.how === 'done')
      this.speak(this.line(this.voice.friends[e.friend].bye));
  }

  /** Going by whoever's lost their glove, or their puppy: what they'd like, and which way. */
  private pointOutLost(): void {
    const { sim } = this;
    if (this.lostHint || sim.company || sim.visit) return;
    const near = (o: { x: number; happy: boolean } | null) =>
      o && !o.happy && Math.abs(o.x - sim.owner.x) < 2 ? o : null;
    const pup = near(sim.pupOwner) && sim.dogs.find((d) => d.lost);
    const glove =
      near(sim.gloveOwner) && sim.scentSpots.find((p) => p.find === 'glove' && !p.found);
    const it = pup || glove;
    if (!it) return;
    this.lostHint = true;
    const way = it.x > sim.owner.x ? '▶' : '◀';
    this.hud.toast(
      pup
        ? `They’ve lost their puppy! Look out for her ${way}`
        : `They’ve lost a glove! Look out for it ${way}`,
      3.5,
      1,
    );
  }

  /** In a shop (going in, inside, or still in the doorway coming out). */
  private get inShop(): boolean {
    const p = this.sim.visit?.phase;
    return p === 'in' || p === 'inside' || p === 'out';
  }

  /**
   * She says it, if there's nothing else to read or listen to and she hasn't only just said
   * something. News (`must`) waits for a gap, and in a shop (she keeps quiet in there) till they're out.
   */
  private speak(text: string, must = false): void {
    if (this.inShop) this.heldLine = text;
    else if (this.quietEnough && (must || this.chatAt <= 0)) this.say(text);
    else if (must) this.nextLine = { text, wait: 0 };
  }

  /** The one place she actually speaks. */
  private say(text: string): void {
    this.owner.say(text);
    this.chatAt = CHAT_EVERY_S;
  }

  /** Nothing to read at the top, and nobody talking. */
  private get quietEnough(): boolean {
    return !this.hud.reading && !this.owner.talking && !this.othersTalking;
  }

  private get othersTalking(): boolean {
    return this.people.talking || this.keeper.bubble.talking;
  }

  /** A clock line with this walk's numbers and reason filled in. */
  private fill(line: string): string {
    return line.replace('{reason}', this.reason.said);
  }

  /** Something to say from these, not heard lately. */
  private line(lines: readonly string[]): string {
    const line = this.memory.pick(lines);
    this.memory.said(line);
    return line;
  }

  /** The owner's spoken verbs get her speech bubble (Miwa answers in hers). */
  private ownerSpeech(e: SimEvent): void {
    if (e.type === 'praise')
      this.speak(this.line(e.spoiled ? this.voice.spoiled : this.voice.praise));
    else if (e.type === 'treat') {
      this.speak(this.line(this.voice.treat[e.kind]));
      this.owner.tossTreat();
    }
    // The samurai bows to her when she's been good: let
    // a cat, birds or a dog go by.
    if (this.ownerId !== 'samurai') return;
    const good =
      ((e.type === 'catSpotted' || e.type === 'birdsSpotted') && e.ignored) ||
      (e.type === 'reaction' && this.dogPending && e.feeling === 'ignore');
    if (good) this.owner.bow();
  }

  /** Somebody they've met on this walk: into the book, and what to call them. */
  private introduce(e: SimEvent): Who | null {
    const key = whoMet(e, this.sim, this.people.personAt);
    if (!key) return null;
    const fresh = !this.metToday.has(key) && (this.friends?.meet(key) ?? false);
    this.metToday.add(key);
    return { name: aboutFriend(key).name, fresh };
  }

  /** Every speech bubble that's up, by its edges: marks keep clear of them. */
  private saidBoxes(): Box[] {
    const out: Box[] = [];
    for (const c of this.actors.getChildrenByLabel(BUBBLE, true)) {
      if (c === this.marker.root || !c.visible || c.alpha < 0.15 || c.scale.x < 0.2) continue;
      if (!c.parent?.visible) continue;
      const { minX, minY, maxX, maxY } = c.getBounds();
      if (maxX <= minX) continue;
      const a = this.actors.toLocal({ x: minX, y: minY });
      const b = this.actors.toLocal({ x: maxX, y: maxY });
      out.push({ x0: a.x, x1: b.x, y0: a.y, y1: b.y });
    }
    return out;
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
        view = new CatView(cat.id, cat.kittens, cat.grown);
        const v = view;
        view.onMeow = () => this.audio?.meow(this.panX(v.root.x));
        this.catViews.set(cat.id, view);
        this.actors.addChild(view.root);
      }
      place(view.root, sx, CAT_LANE);
      view.root.zIndex = 10 + CAT_LANE * 10;
      if (cat.kittens) {
        view.root.y = BOX_Y; // (against the wall, well out of everybody's way)
        view.root.zIndex = 10;
      }
      view.root.tint = this.actorTint;
      const toMiwa = this.sim.shiba.x - cat.x;
      if (frameDt > 0)
        view.update(cat, Math.abs(toMiwa), frameDt, toMiwa, lerp(cat.prevX, cat.x, alpha));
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
        view = new BirdView(birds.id, birds.traits.count, birds.rider);
        this.birdViews.set(birds.id, view);
        this.actors.addChild(view.root);
      }
      place(view.root, sx, BIRD_LANE);
      view.root.tint = this.actorTint;
      view.root.zIndex = 10 + BIRD_LANE * 10;
      if (frameDt > 0) view.update(birds, Math.abs(birds.x - this.sim.shiba.x), frameDt);
    }
  }

  /**
   * Fresh scents on lamp posts and hydrants: faint wisps curling up from the foot of the
   * post, so you can see one coming (and that she'll want it). Gone once she's read it.
   */
  private drawScents(anchorX: number, cameraPx: number): void {
    const g = this.scentWisps.clear();
    const t = this.sim.time;
    const { shiba } = this.sim;
    // (The one she's going to or reading keeps its wisps until she's done with it.)
    const reading =
      shiba.behavior === 'scent' && shiba.targetX !== null
        ? shiba.targetX + shiba.heading * TUNING.scent.noseGap
        : null;
    for (const spot of this.sim.scentSpots) {
      if (!spot.fresh || (spot.read && (reading === null || Math.abs(reading - spot.x) > 0.01)))
        continue;
      const sx = anchorX + spot.x * PX_PER_M - cameraPx;
      if (sx < -80 || sx > this.viewW + 80) continue;
      const base = GROUND_Y - 4; // (lifted off the pavement: a smell, not a plant)
      for (let k = 0; k < 3; k++) {
        const ph = t * 1.6 + k * 2.1 + spot.x;
        const x0 = sx + (k - 1) * 20;
        const rise = 70 + 14 * Math.sin(ph * 0.7);
        const a = 0.85 * (0.65 + 0.35 * Math.sin(ph));
        // Short segments, fading as they rise.
        let px = x0;
        let py = base;
        for (let n = 1; n <= 10; n++) {
          const f = n / 10;
          const nx = x0 + Math.sin(ph + f * 5) * 9 * f;
          const ny = base - rise * f;
          g.moveTo(px, py)
            .lineTo(nx, ny)
            .stroke({
              width: 4 - 2 * f,
              color: SCENT_WISP,
              alpha: a * (1 - f * 0.85),
              cap: 'round',
            });
          px = nx;
          py = ny;
        }
      }
    }
  }

  /** Tied-up dogs: views exist only while on screen. */
  private placeDogs(anchorX: number, cameraPx: number, shibaX: number, frameDt: number): void {
    const { shiba } = this.sim;
    let sniffing = false;
    for (const dog of this.sim.dogs) {
      if (dog.friend) {
        if (this.meetFriend(dog)) sniffing = true;
        continue;
      }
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
        view = new NpcDogView(dog, { snowy: this.sim.snowy });
        this.dogViews.set(dog.id, view);
        this.actors.addChild(view.root);
      }
      place(view.root, sx, CAT_LANE);
      view.root.tint = this.actorTint;
      view.root.zIndex = 10 + CAT_LANE * 10;
      const greeting =
        shiba.behavior === 'greet' && shiba.phase === 'active' && shiba.lookX === dog.x;
      // Nose to nose: once she's at the nose spot, both aim for the point between their noses.
      const close = greeting && !dog.shy && Math.abs(shiba.x - dog.noseSpot(shiba.x)) < 0.3;
      if (close) {
        view.noseGlobal(this.noseA);
        this.shiba.noseGlobal(this.noseB);
        this.sniffPoint.set((this.noseA.x + this.noseB.x) / 2, (this.noseA.y + this.noseB.y) / 2);
        sniffing = true;
      }
      view.sniffAt(close ? this.sniffPoint : null);
      if (frameDt > 0) view.update(shibaX - dog.x, greeting, frameDt);
    }
    // Kittens: nose to (very small) nose, once they're up.
    if (!sniffing && shiba.behavior === 'greet' && shiba.phase === 'active') {
      const cat = this.sim.cats.find((c) => c.kittensOut && c.x === shiba.lookX);
      const box = cat && this.catViews.get(cat.id)?.box;
      if (box) {
        box.noseGlobal(Math.sign(shiba.x - cat.x) || -1, this.noseA);
        this.sniffPoint.copyFrom(this.noseA);
        sniffing = true;
      }
    }
    // Reading a scent spot: nose down at the foot of the post (just ahead, at the ground).
    if (
      !sniffing &&
      shiba.behavior === 'scent' &&
      shiba.phase === 'active' &&
      shiba.targetX !== null &&
      Math.abs(shiba.x - shiba.targetX) < SCENT_AT
    ) {
      this.shiba.noseGlobal(this.noseB);
      const s = this.shiba.root.worldTransform.a; // (screen px per view unit)
      this.sniffPoint.set(this.noseB.x + shiba.facing * 18 * s, this.noseB.y + 30 * s);
      sniffing = true;
    }
    this.shiba.sniffAt(sniffing ? this.sniffPoint : null);
  }

  /** Miwa and a shiba friend, nose to nose. True while they are. */
  private meetFriend(dog: NpcDog): boolean {
    const { shiba } = this.sim;
    const view = this.finds.friends.get(dog.id);
    if (view?.friend.mate) return false; // (nose to nose with somebody else)
    const friend = view?.shiba ?? null;
    const close =
      friend !== null &&
      shiba.behavior === 'greet' &&
      shiba.phase === 'active' &&
      shiba.lookX === dog.x &&
      Math.abs(shiba.x - dog.noseSpot(shiba.x)) < 0.3;
    if (close) {
      friend.noseGlobal(this.noseA);
      this.shiba.noseGlobal(this.noseB);
      this.sniffPoint.set((this.noseA.x + this.noseB.x) / 2, (this.noseA.y + this.noseB.y) / 2);
    }
    friend?.sniffAt(close ? this.sniffPoint : null);
    return close;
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
    const k = this.reducedMotion() ? 0 : this.trauma * this.trauma;
    const t = this.shakeTime;
    this.world.x = 14 * k * (Math.sin(t * 47) * 0.6 + Math.sin(t * 83 + 1.3) * 0.4);
    this.world.y =
      this.viewH - 1080 + 10 * k * (Math.sin(t * 59 + 2.1) * 0.6 + Math.sin(t * 97) * 0.4);
    // For a photo, the camera eases in on the two of them (about a point at their feet,
    // so nothing at the edges comes loose), and out again.
    this.pushHold = Math.max(0, this.pushHold - dt);
    const aim = !this.reducedMotion() && (this.spotter.aiming || this.pushHold > 0);
    this.push = damp(this.push, aim && !this.sim.visit ? 1 : 0, aim ? 5 : 3, dt);
    const z = 1 + PUSH_IN * this.push;
    this.world.scale.set(z);
    this.world.x += (1 - z) * ((this.owner.root.x + this.shiba.root.x) / 2);
    this.world.y += (1 - z) * GROUND_Y;
  }

  /** Stereo position of a world x on screen (-0.7 left … 0.7 right). */
  private panX(x: number): number {
    const w = this.viewW || 1920;
    return Math.max(-1, Math.min(1, (x / w) * 2 - 1)) * 0.7;
  }

  resize(width: number, height: number): void {
    this.viewW = width;
    this.viewH = height;
    for (const sky of [this.sky, this.goldenSky, this.duskSky]) {
      sky.width = width;
      sky.height = height;
    }
    this.vignette.width = width;
    this.vignette.height = height;
    this.rain.resize(width, height);
    this.snow?.resize(width, height);
    this.haze.width = width + 60;
    this.haze.height = GROUND_Y;
    this.haze.x = -30; // (past the edges: the camera shakes)
    // Bottom-align the 1080-tall street; extra height becomes sky.
    this.world.y = height - 1080;
    this.hud.resize(width, height);
    // World-space text (her speech, the door prompt) grows with the HUD on phones.
    this.owner.speechScale = Math.min(this.hud.scaleForTouch, 1.7);
    this.door.promptScale = this.hud.boxScale;
  }

  /**
   * The other owner takes the leash, there and then: same street, same list, same
   * basket. A puff of dust covers the swap.
   */
  /** The HUD is hidden behind the options screen before the walk starts. */
  set hudVisible(v: boolean) {
    this.hud.root.visible = v;
  }

  switchOwner(): void {
    const id: OwnerId = this.ownerId === 'woman' ? 'samurai' : 'woman';
    const old = this.owner;
    const next = new OwnerView(id);
    next.root.position.copyFrom(old.root.position);
    next.root.scale.copyFrom(old.root.scale);
    next.root.zIndex = old.root.zIndex;
    next.speechScale = old.speechScale;
    next.setBasket(this.basket, this.sim.seed);
    if (this.sim.hunt?.carried) next.setRider(true, true);
    this.actors.removeChild(old.root);
    old.root.destroy({ children: true });
    this.actors.addChild(next.root);
    this.owner = next;
    next.onFootfall = () => this.audio?.footfall('owner');
    next.onStep = this.ownerStep;
    this.audio?.setOwner(id === 'samurai');
    this.ownerId = id;
    this.voice = VOICES[id];
    this.reason = deadlineReason(id, this.sim.seed, this.daylight);
    this.heldLine = null;
    this.nextLine = null;
    this.hud.setOwner(id);
    const s = next.root.scale.x;
    for (const h of [20, 120, 220, 320]) {
      for (const dir of [-1, 1]) this.dust.burst(next.root.x, next.root.y - h * s, 5, dir, s * 1.6);
    }
    this.speak(this.line(this.voice.takeOver));
    this.onOwnerChange?.(id);
  }

  private readonly ownerStep = (p: Point, dir: number, side: number): void =>
    this.snow?.print('shoe', p, dir, this.owner.root.scale.y, side);

  /** Debug: send a passer-by along. */
  debugPasserBy(): void {
    this.sim.spawnPasser();
  }

  /** Debug: a dog too shy to come out, just ahead. */
  debugShyDog(): void {
    this.sim.spawnShyDog(4.5);
  }

  /** Debug: she gives her paw to the next person she comes to. */
  debugPaw(): void {
    this.sim.nextPaw();
  }

  /** Debug: end the walk now, won or out of time (the end card follows as usual). */
  debugFinish(won: boolean): void {
    this.sim.debugFinish(won);
  }

  /** Debug: the ending the end card shows, whatever happened (null: the real one). */
  nextEnding: EndingId | null = null;

  /** Debug: day, golden hour, dusk, then back to the walk's own light. */
  debugLight(): void {
    const at = LIGHT_STOPS.findIndex((s) => s.held === this.heldLight);
    this.heldLight = LIGHT_STOPS[(at + 1) % LIGHT_STOPS.length]!.held;
  }

  get lightLabel(): string {
    const stop = LIGHT_STOPS.find((s) => s.held === this.heldLight);
    return this.heldLight && stop ? stop.name : this.daylight;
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
      : this.sim.snowy
        ? 'snow'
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
        : owner.walking
          ? 'walking'
          : owner.firm
            ? 'standing firm'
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
/** Her sideways moves in the doorway, px per metre (at the doorstep's scale). */
const OWNER_ASIDE_PX_PER_M = PX_PER_M * DOORSTEP_SCALE;
const OWNER_ASIDE_PX = 0.2 * OWNER_ASIDE_PX_PER_M;
/** Her hand on a shelf just above eye level, in front of her (facing-figure px). */
const SHELF_REACH = { x: 56, y: -436 } as const;
/** A lower shelf is this much further down (about her shoulder). */
const SHELF_LOW = 66;
/** Holding something up to look at it: beside her face, on that side (facing-figure px). */
const INSPECT_AT = { x: 38, y: -372 } as const;
/** Pushing the door in: the hand lets go over the last this-many px before her middle… */
const PUSH_LET_GO = 45;
/** …and stays at least this far out on its own side (px, facing-rig space). */
const PUSH_HAND_MIN_X = 22;
/**
 * The doorway walk in metres: the sidewalk up to the doorstep, then through the door
 * to just inside (seen end-on, so a short way on screen). Her steps follow it.
 */
/** Whims there's no other line for; and still at it after this long (s), a word more. */
const STUBBORN: ReadonlySet<BehaviorId> = new Set(['plant', 'pullBack', 'pullAhead', 'sniff']);
const STILL_AT_IT_S = 3.2;
/** How far the camera looks ahead for a cat or pigeons Miwa hasn't seen (m). */
const PEEK_M = 1.6;
const DOORWAY_OUTSIDE_M = 0.8;
const DOORWAY_INSIDE_M = 0.4;
function doorwayMetres(depth: number): number {
  return depth <= DOORSTEP
    ? (depth / DOORSTEP) * DOORWAY_OUTSIDE_M
    : DOORWAY_OUTSIDE_M + ((depth - DOORSTEP) / (1 - DOORSTEP)) * DOORWAY_INSIDE_M;
}
/**
 * Ground covered per gait cycle (two steps) on the doorway walk (m), so each leg of it
 * is whole steps: two up to the doorstep, one through the door, and a step aside to let
 * Miwa past counts as one (a sidestep is short: its 0.2 m counts double).
 */
const DOOR_STRIDE_M = 0.8;
const SIDESTEP_WEIGHT = 2;
/** Any step left unfinished when she stops closes quickly (cycles/s). */
const DOOR_FINISH_CYCLES_PER_S = 2.5;

/** The low sun: across the view, and how far down it is at the start and at dusk (px). */
const SUN_X = 0.68;
const SUN_Y = [330, 640] as const;
/** Debug: the lights to step through (null: the walk's own). */
const LIGHT_STOPS: readonly {
  name: string;
  held: { when: Daylight; clock: number } | null;
}[] = [
  { name: 'auto', held: null },
  { name: 'held at day', held: { when: 'day', clock: 0 } },
  { name: 'held at golden hour', held: { when: 'evening', clock: 0 } },
  { name: 'held at dusk', held: { when: 'evening', clock: 1 } },
];

/**
 * What they have to be home in time for (one per walk): as she says it to Miwa, and
 * as the HUD puts it to the player.
 */
/**
 * What the walk's clock counts down to: said in the owner's lines ({reason}), shown on
 * the clock. The samurai's walk is squeezed in before his training.
 */
interface DeadlineReason {
  said: string;
  shown: string;
  /** The end card's picture of it. */
  activity: Activity;
  /** Never in the evening (nobody has lunch at sunset). */
  dayOnly?: boolean;
}
const DEADLINE_REASONS: Readonly<Record<OwnerId, readonly DeadlineReason[]>> = {
  woman: [
    { said: 'your nap', shown: "Miwa's nap", activity: 'nap', dayOnly: true },
    { said: 'lunch', shown: 'lunch', activity: 'lunch', dayOnly: true },
    { said: 'your playdate', shown: "Miwa's playdate", activity: 'playdate' },
    { said: "Grandma's visit", shown: "Grandma's visit", activity: 'grandma' },
    { said: 'teatime', shown: 'teatime', activity: 'teatime' },
  ],
  samurai: [
    { said: 'shodo practice', shown: 'shodo practice', activity: 'shodo' },
    { said: 'bushido practice', shown: 'bushido practice', activity: 'bushido' },
    { said: 'kumite', shown: 'kumite', activity: 'kumite' },
    { said: 'kata training', shown: 'kata training', activity: 'kata' },
    { said: 'zazen', shown: 'zazen', activity: 'zazen' },
    { said: 'kendo class', shown: 'kendo class', activity: 'kendo' },
  ],
};

/** This walk's reason for this owner (the seed picks the same slot for either). */
function deadlineReason(owner: OwnerId, seed: number, light: Daylight): DeadlineReason {
  const xs = DEADLINE_REASONS[owner].filter((r) => light === 'day' || !r.dayOnly);
  return xs[Math.abs(seed) % xs.length]!;
}

const pick = <T>(xs: readonly T[]): T => xs[Math.floor(Math.random() * xs.length)]!;

/** She makes small talk no more often than this (s), and news she's had no chance to tell gets old. */
const CHAT_EVERY_S = 9;
const OLD_LINE_S = 7;
/** The choices give a shopkeeper's shout this long (s) on its own. */
const SHOUT_FIRST_S = 2.6;
/** The shopkeeper gets to shout "Stop, thief!" before you say what she's just done. */
const SHOUT_S = 4;
/** A paw: up once she's sat, shaken between these, and down this long before she's off (s). */
const PAW_UP_S = 0.3;
const PAW_SHAKE_S = [1.15, 2.2] as const;
const PAW_DOWN_S = 0.45;
/** One stroke of her head, brow to ruff and back over (s); on her for this much of it. */
const STROKE_S = 0.95;
const STROKE_ON = 0.62;
/** Not in the mood: she ducks the hand as it gets there (s), and again at the second go. */
const DUCK_AT_S = 0.22;
const DUCK_AGAIN_S = 1.15;
/** Something to press is at least this big for a thumb (real px). */
const THUMB_PX = 64;

/** Where a stroke is at `t`: along her head (0..1), on it or lifted over it (px). */
function strokeAt(t: number): { on: boolean; k: number; lift: number } {
  const u = (((t / STROKE_S) % 1) + 1) % 1;
  if (u < STROKE_ON) return { on: true, k: smoothstep(u / STROKE_ON), lift: 0 };
  const back = (u - STROKE_ON) / (1 - STROKE_ON);
  return { on: false, k: 1 - smoothstep(back), lift: 12 * Math.sin(Math.PI * back) };
}

/** Waiting by the shy dog, Miwa looks round at you this often (s). */
const ASK_EVERY_S = 2.4;
/** Cats and tied-up dogs sit by the building line, just behind the walkers. */
const CAT_LANE = 0.15;
/** A box of kittens is tucked in at the foot of the wall: room for everybody to walk by. */
const BOX_Y = GROUND_Y + 20;
/**
 * A tossed treat: flight time (s, plus a little per px, capped), the lob's height (px,
 * plus a little per px), how far over it turns, and where it's caught: just ahead of
 * and below her nose tip (px).
 */
const TREAT_FLIGHT_S = 0.3;
const TREAT_PX_PER_S = 1100;
const TREAT_FLIGHT_MAX_S = 0.6;
const TREAT_ARC_PX = 26;
const TREAT_ARC_PER_PX = 0.3;
const TREAT_TURNS = 1.5;
const TREAT_MOUTH_BELOW_NOSE = 2;
const TREAT_AHEAD_OF_NOSE = 20;
/** Her jaw opens for it over the last part of its flight (from this far through), to this. */
const TREAT_JAW_FROM = 0.65;
const TREAT_JAW_OPEN = 0.8;
/** Greeting a tied-up dog, Miwa comes over to its line (just in front of it). */
const GREET_LANE = CAT_LANE + 0.1;
/** Over the last this-much of the way up to it (m), and back out over this much after. */
const GREET_VEER_IN_M = 1.6;
const GREET_VEER_OUT_M = 0.7;
/** Pigeons peck out on the open pavement, toward the curb (in front of the walkers). */
const BIRD_LANE = 1.75;
/** A fresh scent's wisps: pale sage, a smell you can see. */
const SCENT_WISP = 0xe6efc4;

function place(c: Container, x: number, lane: number): void {
  c.x = x;
  c.y = laneY(lane);
  c.scale.set(laneScale(lane));
}
