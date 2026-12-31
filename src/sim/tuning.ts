/**
 * Every gameplay number lives here so designers can tune feel in one place
 * (and, later, from a live tuning panel). Units: meters, seconds, strength points.
 */
export const TUNING = {
  sim: { hz: 60 },

  leash: {
    length: 2.0,
    /** Relative speed (m/s) that counts as full strain. */
    strainVelocityRef: 1.6,
    tensionResponse: 12,
    /** Closing speed (m/s) above which slack -> taut counts as a snap. */
    snapMinSpeed: 0.7,
    /** Closing speed that maps to snap intensity 1. */
    snapFullSpeed: 2.5,
  },

  owner: {
    walkSpeed: 1.35,
    accel: 3.2,
    maxStrength: 100,
    minEndurance: 35,
    /** Strength/s drained at full strain. */
    strainDrain: 24,
    /** Endurance (max strength) permanently lost per strength point drained this walk. */
    fatiguePerDrain: 0.1,
    /** Endurance lost per second of walking, regardless of effort. */
    passiveFatigue: 0.06,
    /**
     * Recovery (strength/s) once the leash has been slack for `regenDelay` s. Slower
     * while walking than standing still (waiting is how you catch your breath), and
     * faster while exhausted so being out of breath doesn't drag on.
     */
    regen: 5.5,
    regenDelay: 1.5,
    regenWalkingMul: 0.6,
    exhaustedRegenMul: 1.2,
    /**
     * Holding firm: standing still for `holdAfter` s when she bolts on a chase and hits
     * the end of the leash (or within `holdWindow` s of bolting, if it's already taut),
     * you stop her dead. It costs this much strength, gains a little bond, no mood lost.
     */
    holdAfter: 0.2,
    holdWindow: 0.45,
    holdCost: 6,
    holdBond: 1,
    anchorWalking: 1.0,
    anchorStanding: 1.6,
    exhaustedAnchorMul: 0.45,
    exhaustedWalkMul: 0.6,
    /**
     * Tired: below this share of full strength she walks slower, down to tiredWalkMul at
     * zero. Keeping your strength up is keeping your pace.
     */
    tiredBelow: 0.4,
    tiredWalkMul: 0.75,
    exhaustDuration: 2.5,
    /**
     * Out of breath, she can't hold Miwa back, so Miwa leads: she sets off back the way
     * you came at `ledSpeed` (m/s), and the owner follows her, keeping this much of the
     * lead (m) between them, at up to this × walk speed. Your walk input is ignored until
     * she's caught her breath (`exhaustRecoverAt` strength): lost ground and lost time.
     */
    followGap: 1.5,
    followSpeedMul: 1.05,
    ledSpeed: 0.9,
    exhaustRecoverAt: 35,
  },

  shiba: {
    accel: 7,
    maxSpeed: 3.2,
    trotOffset: 1.3,
    followGain: 1.6,
    startMood: 0.55,
    moodBase: 0.35,
    moodBondWeight: 0.35,
    /** Mood creeps back toward its baseline this fast (/s): how you treat her lingers. */
    moodDrift: 0.01,
    /** Dragged through a strike (mood lost /s at full strain): force sours her. */
    dragMoodPenalty: 0.14,
    energyDecay: 0.003,
    sniffSatisfiedMood: 0.06,
    /**
     * She never walks backward: past faceMoveSpeed (m/s) she faces the way she's going,
     * until she slows under faceRestSpeed. Not while dug in or dragged (leash strain over
     * draggedStrain): then she skids, which is the point.
     */
    faceMoveSpeed: 0.4,
    faceRestSpeed: 0.12,
    draggedStrain: 0.15,
    /** Motion blend toward the upcoming behavior during its tell (anticipation). */
    tellMotionBlend: 0.3,
  },

  /**
   * Input buffer (s): a press that can't act yet (praise on cooldown,
   * Enter just before the door's in range) is held this long and acts as soon
   * as it can, so a slightly early tap is never lost.
   */
  inputBuffer: 0.18,

  /**
   * Her mood, read as three states (Happy from happyAt, Grumpy below grumpyAt; leaving a
   * state takes `hysteresis` more, so she doesn't flicker between them). By state:
   * `odds` scales how often a whim takes her, `length` how long a strike lasts, and
   * `resolve` how much pulling it takes to break one.
   */
  mood: {
    happyAt: 0.7,
    grumpyAt: 0.3,
    hysteresis: 0.06,
    happy: { odds: 0.6, length: 0.7, resolve: 0.7 },
    okay: { odds: 1, length: 1, resolve: 1 },
    grumpy: { odds: 1.5, length: 1.4, resolve: 1.5 },
  },

  /**
   * "Good girl!", said with every stroke (see `pet`). If she's earned it, it makes her proud: happier,
   * more trusting, and she sticks close for a bit. But she can only take so much fuss: `room` times, one more
   * every `roomEvery` s. Beyond that it goes to her head, and she does as she pleases for `spoiled` s:
   * whims this much likelier, and this much sooner.
   */
  praise: {
    room: 3,
    roomEvery: 24,
    spoiled: 16,
    spoiledOdds: 5,
    spoiledSooner: 0.35,
    /** It's fresh this long (s) after she's come along by herself, let an animal be, given her paw… */
    freshFor: 5,
    /** …or once she's trotted along nicely for this long (s). */
    goodAfter: 12,
    bond: 1.5,
    mood: 0.06,
    /** At heel this long (s): no whims, and straight past posts and shop doors. (Not cats or dogs: that takes a treat.) */
    heel: 12,
  },

  /**
   * Walking on against her with the leash tight pulls her along and wears down her
   * resolve (this much /s at full strain) until she gives in, at a cost in mood and bond.
   */
  pull: {
    wear: 0.12,
    breakMoodCost: 0.04,
    breakBondCost: 1,
  },

  /** Street cats: the chase distraction. Distances in m, speeds in m/s. */
  cats: {
    /**
     * Route positions: where the first cat may be (rolled per walk, so walks don't all
     * open the same way), then spacing between cats, and the chance each slot has one.
     */
    firstAt: [10, 30] as const,
    spacing: [16, 28] as const,
    chance: 0.8,
    /**
     * Miwa spots a sitting cat this far ahead of her. Must stay inside the
     * framing (~3.3 m ahead of her at the narrowest 4:3 view) so the player
     * sees the cat before her tell. Not till it's been in sight a while, though (see
     * `sight`), unless it's right in front of her.
     */
    perceive: 3.0,
    /** The cat bolts when a dog gets this close (timed to land with the leash snap). */
    fleeRadius: 1.8,
    /**
     * A sprint off the mark, then a fast gallop. Real cats flee at ~8 m/s; far
     * faster than a leashed shiba (chaseSpeed), so she never catches one.
     */
    burstSpeed: 8.0,
    burstTime: 0.6,
    lopeSpeed: 5.5,
    /**
     * A fleeing cat is gone once it's this far from the owner: past the edge of
     * the widest framing, so it always runs off screen rather than vanishing.
     */
    offscreen: 9,
    /** Miwa's sprint speed toward the cat. */
    chaseSpeed: 3.4,
    /** Once it's gone she keeps straining after it this long (s) before giving up. */
    lingerAfter: 3,
    /** Chance a cat tempts her into a chase; otherwise she snubs it. */
    temptChance: 0.75,
    /**
     * Chance a cat likes dogs: she doesn't bolt, and (unless Miwa's in a mood) gets up and comes over to
     * say hello, at this pace (m/s).
     */
    friendlyChance: 0.4,
    walkSpeed: 0.85,
    /** Chance a cat darts back past her when it bolts (else it runs on ahead). */
    runsBackChance: 0.4,
    /** Her scream sends sitting cats running from this far away (m). */
    screamScare: 9,
  },

  /**
   * You see a cat or pigeons before she does: from `from` m ahead of her, with the camera
   * easing forward for a look. That's your chance to scream, or treat. She notices once
   * they've been in sight `notice` s, or at `close` m whatever happens; till then no whim of
   * her own gets in first. Coming on them
   * nearer than `warnFrom` (out of a shop, say), there's no time for a choice.
   */
  sight: { from: 6.6, notice: 3.2, close: 2.1, warnFrom: 5.5 },

  /** Pigeons pecking on the pavement: a quick lunge, never a catch. */
  birds: {
    /** Where the first flock may be (rolled per walk), then the spacing. */
    firstAt: [8, 26] as const,
    spacing: [18, 32] as const,
    chance: 0.75,
    /** Keep them clear of cats and dogs (m) so encounters don't pile up. */
    minGap: 5,
    count: [3, 5] as const,
    /** Same framing rule as cats: on screen before her tell. */
    perceive: 3.0,
    /** They take off when a dog, or the owner, gets this close (m). */
    flushRadius: 1.6,
    /** Then they're up and away (m/s), gone after this long (s). */
    flySpeed: 4.5,
    flyTime: 1.8,
    /** Chance she lunges for them (else she can't be bothered). */
    temptChance: 0.7,
    /** Once they're in the air she gives up this soon after (s). */
    giveUpAfter: 0.5,
    /** Her scream sends them up from this far away (m). */
    screamScare: 9,
  },
  /**
   * People with something for you, at a price (sim/asks.ts): the first of them this far along (m),
   * and this far apart. The photo and the chat take `takes` s of standing there and then this
   * many story minutes; what the gossip has to say comes first, then your choices (`opening` s); `near`: the gossip stops you this close (m).
   */
  asks: {
    first: [14, 30] as const,
    apart: [26, 44] as const,
    photo: { takes: 3.4, minutes: 2, treats: 2 },
    /** Said you'd help him: a second press this soon (s) is still the same yes; this far off (m), you've left him to it. */
    swap: { settle: 0.7, leftAt: 9 },
    gossip: { opening: 2.2, takes: 6.5, minutes: 1.5, near: 1.05, strength: 25, strengthLeft: 12 },
    /** Holding the walk down as she stops you isn't walking off, for this long (s); this far (m) is. */
    grace: 2.2,
    leftAt: 0.6,
  },

  /**
   * The drill: a shiba shakes it off, nose to tail, once the rain's over, or she's met a dog, a
   * cat or something loud. She stands for it (`lasts` s), and she's the better for it (`mood`).
   * This often after an encounter, not twice within `rest` s, and only if she gets to it within
   * `within` s (wet, she always does), trotting along again for `settle` s.
   */
  drill: { settle: 0.6, lasts: 1.35, chance: 0.8, rest: 14, within: 4, mood: 0.04 },

  /**
   * Recover: after a strike ends she takes it for a beat (s, by kind), trotting along.
   * Nothing new sets her off until it's over, so strikes don't chain back to back.
   */
  recover: {
    proud: 0.9,
    smug: 1.5,
    huff: 1.2,
    content: 1.0,
    deflated: 1.1,
    shake: 0.9,
  },

  /**
   * Scent spots: lamp posts and hydrants. Some carry a fresh scent (rolled per spot,
   * shown by a wisp); she notices one `perceive` m ahead and goes to read it, unless
   * she read one in the last `rest` s. Letting her get there and finish is worth `mood`
   * (stand still and the leash may not reach: she strains for it, and gets nothing).
   */
  scent: {
    freshChance: 0.25,
    perceive: 2.4,
    rest: 15,
    approachSpeed: 1.5,
    mood: 0.1,
    /** She reads it from this far short of the post (m: her nose at its foot)… */
    noseGap: 0.3,
    /** …and counts as there within this (m). The mood only comes if she got to read. */
    readAt: 0.25,
  },
  /** Dogs tied up outside shops: greet, snub, or get barked at. */
  dogs: {
    /** Where the first dog may be tied (rolled per walk), then the spacing. */
    firstAt: [12, 34] as const,
    spacing: [18, 32] as const,
    chance: 0.85,
    /** Keep dog spots clear of cat spots (m) so encounters don't overlap. */
    minGapToCat: 7,
    /** A tied dog takes up this much pavement either side of its spot (m), per its size. */
    tiedHalfBase: 0.35,
    tiedHalfPerSize: 0.4,
    /** Relative size per breed (1 = medium). Drives looks, nose reach and her opinion. */
    breeds: {
      chihuahua: 0.5,
      pomeranian: 0.52,
      pug: 0.6,
      dachshund: 0.6,
      terrier: 0.62,
      beagle: 0.78,
      spaniel: 0.85,
      poodle: 0.95,
      collie: 1.0,
      lab: 1.15,
      husky: 1.15,
      shepherd: 1.22,
      dane: 1.5,
    },
    /** Only small dogs (size below this) are ever yappy, and this often. */
    yappyMaxSize: 0.7,
    yappyChance: 0.5,
    /** Same framing rule as cats: the dog must be on screen before her tell. */
    perceive: 3.0,
    /**
     * Chance she asks to greet a friendly dog (else she snubs it): rises with
     * mood, and she likes small dogs: + (sizeRef - size) * sizeWeight.
     */
    greetBase: 0.4,
    greetMoodWeight: 0.4,
    sizeRef: 0.9,
    sizeWeight: 0.9,
    /** Dogs smaller than this she greets with love; bigger ones with curiosity. */
    loveMaxSize: 0.75,
    /** Dogs this size and up make her wary: a snub costs a little mood. */
    bigAt: 1.1,
    waryMood: 0.04,
    approachSpeed: 1.8,
    /** Nose reach ahead of body centre (m): hers, and a dog's per unit size. Noses meet. */
    shibaNoseReach: 0.5,
    noseReachPerSize: 0.34,
    /** Close enough to the nose spot to count as sniffing (m). */
    noseTolerance: 0.08,
    greetMood: 0.12,
    greetBond: 0.6,
    /**
     * While she says hello to a dog ahead, walking on brings the owner up to this far
     * behind Miwa (m), then she waits (rather than walking in between the two dogs);
     * how quickly she eases to that stop (1/s).
     */
    greetWaitGap: 0.9,
    greetWaitEase: 3,
    barkRadius: 2.4,
    barkCooldown: 1.4,
    /** Every yap at her costs this much mood: nobody likes being yapped at. */
    barkMood: 0.05,
    screamBackChance: 0.6,
    /**
     * Her scream: every dog this near (m) answers, after a beat (s) that grows with the
     * distance (s per m), so it runs down the street. These breeds howl.
     */
    earshot: 8,
    answerAfter: 0.3,
    answerPerM: 0.09,
    howlers: ['husky', 'beagle', 'dachshund', 'shepherd'] as readonly string[],
  },

  /**
   * Surprises (sim/Finds.ts): what saying yes to Miwa can turn up. At most one of each a
   * walk, so an open-minded walk meets two or three.
   */
  finds: {
    /** Chance a fresh scent has something lying at the foot of its post. */
    atPostChance: 0.4,
    /** Chance one of the walk's first `among` cats or flocks is special. */
    kittensChance: 0.5,
    /** Half the room she and her box take up: never across a doorway (m). */
    boxHalf: 0.5,
    /** …and the room there is to a lamp post or hydrant, and to a tied-up dog or pigeons (m). */
    boxRoomAtPost: 0.8,
    boxRoom: 3,
    /** You're told about something special this far off (m), … */
    tellFrom: 4.6,
    /** …and within this far of it (m) she can start on it; from further off, you walk up first. */
    standWithin: 2.7,
    /**
     * Said yes to: on the way there she's on her best behavior (topped up to this, s), you leave
     * her this much leash to spare (m), and if it hasn't worked out after this long (s), on you go.
     */
    onTheWay: 0.3,
    slack: 0.25,
    seeFor: 14,
    /**
     * How often at least one shiba friend is about, at least two, three, all four. The first
     * sits within the first range (m), the rest within the second: walks get that far.
     */
    friendsAbout: [1, 0.5, 0.2, 0.05] as const,
    firstFriendWithin: [10, 42] as const,
    friendsWithin: [10, 85] as const,
    /** Room between two friends, and to a cat, dog, flock or scent spot (m), if there is any. */
    friendGap: 12,
    friendRoom: 6,
    friendRoomAtPost: 2,
    pigeonChance: 0.6,
    among: 4,
    /** Nose to the ground this long (s) before she turns it up; kittens take their time. */
    noseFor: 1.3,
    kittensAfter: 1.1,
    /** A scream sends the kittens down into their box for this long (s). */
    kittensHide: 10,
    /** Every find cheers her up and brings you closer; kittens most of all. */
    mood: 0.12,
    bond: 1.5,
    kittensMood: 0.2,
    /** After the kittens she walks at heel, still thinking about them, for this long (s). */
    kittensHeel: 12,
    /**
     * What she carries, or who's with her, stays this long (s): meanwhile no whims, no
     * distractions, no refusing doors. (The glove, or a lost puppy: until that's settled.)
     */
    stay: {
      ball: 15,
      stick: 22,
      butterfly: 14,
      pigeon: 14,
      friend: 45,
      glove: Infinity,
      wallet: Infinity,
      puppy: Infinity,
    },
    /**
     * Either, or: a glove lies at one of the first posts, this often, and whoever lost it is
     * back the way you came, this far (m). They can have it back within `reach` of her, for treats and a
     * lot of trust; carry it `keepAfter` (m) further from them and it's Miwa's toy, and she
     * thinks a bit less of you for it (`keepBond`).
     */
    gloveChance: 0.4,
    gloveWithin: [17, 75] as const,
    gloveOwnerBack: [13, 19] as const,
    gloveThanks: 2,
    gloveBond: 14,
    keepAfter: 7,
    keepBond: 10,
    gloveOwnerRoom: 1.6,
    /**
     * Or (never both) a wallet, this often when it isn't a glove or a puppy, at a post this far along
     * (m). Whoever's in the photo is standing this much further on (m). Ask them: they're a friend from
     * then on (`past`). Ask somebody else, and that's `wrong` story minutes gone. Walk on past them (by
     * `keepAfter`), or off the other way, and you've kept it: this many treats, and less trust.
     */
    walletChance: 0.9,
    walletWithin: [12, 70] as const,
    walletOwnerOn: [5, 38] as const,
    walletBond: 14,
    walletWrong: 2,
    walletTreats: 2,
    reach: 1.7,
    /** Biscuits in the bag (treats, up to shops.treatsMax). */
    treats: 1,
    /** She stands this far from the cat's box (m from its middle). */
    boxGap: 0.9,
    /** A shiba friend keeping her company, and going home after at `homeSpeed` (m/s). */
    friend: {
      gain: 1.8,
      accel: 7,
      maxSpeed: 3.5,
      homeSpeed: 1.7,
      faceSpeed: 0.25,
      playAccel: 9,
    },
    /** Who they are: how big next to her, and how far ahead of her they trot (m). */
    friends: {
      kuro: { size: 1, ahead: 1.25 },
      goma: { size: 1.05, ahead: 1.35 },
      mochi: { size: 0.95, ahead: 1.2 },
      kinako: { size: 0.76, ahead: 1.1 },
    },
    /**
     * What each of them does for you while they're along (one at a time: so, who?). Kuro sees off cats,
     * pigeons and yappers this far ahead of him (m). Goma knows where the next shop you need is, and
     * that it has what you want. With Mochi, Miwa's good as gold. Kinako cheers everybody up: this much
     * mood and strength a second.
     */
    powers: {
      kuro: { guards: 4.4 },
      kinako: { mood: 0.02, strength: 2.5 },
    },
    /**
     * Two friends meeting (sim/Play.ts). One who's along runs ahead from `spotAt` (m) off.
     * One she's passed tags along `followGap` behind (out of sight) if there's another within
     * `followFor`, and sets off for them when Miwa's `callAt` away: they gallop past her.
     * (If she's that close as she passes, they're up as soon as she's `passedBy`, unless
     * she'd get there first: nearer than `callAtLeast`.)
     */
    play: {
      spotAt: 5.6,
      followGap: 6,
      followFor: 60,
      callAt: 11.5,
      callAtLeast: 8,
      passedBy: 1.5,
      /**
       * Noses together (s): longer if Miwa isn't within `inView` (m) yet, up to `sniffAtMost`,
       * then for `sniffSeen` more. A play-bow (at least this much if she's on their heels).
       */
      sniff: 1.1,
      sniffAtMost: 1.8,
      sniffSeen: 0.7,
      inView: 4.7,
      bow: 0.95,
      bowAtLeast: 0.5,
      /** Miwa this close (m) hurries them on. */
      crowd: 1.45,
      /** Backing off to bow: how far (m) and how fast (m/s). */
      bowRoom: 0.35,
      backOff: 0.9,
      /** Turning to run, and how long the chaser gives them (s). */
      turn: 0.25,
      headStart: 0.1,
      /** Running up, being chased, chasing (m/s), and how far behind the chaser stops (m). */
      dash: 3.4,
      runner: 3.6,
      chaser: 3.4,
      tail: 1.3,
      /**
       * They run to this far ahead of Miwa (m), at least `dashAtLeast`, then back to just past
       * home; or, out of her sight, first back to `upTo` from her and then home.
       */
      lead: 5,
      upTo: 1.6,
      dashAtLeast: 2.2,
      pastHome: 1.4,
      /** It does Miwa good to see it. */
      mood: 0.05,
      bond: 0.5,
    },
  },

  /**
   * Either, or: Miwa walks out of a shop with something nobody's paid for. Back in and pay
   * (it costs the time, and she trusts you more for it), or get `awayAt` (m) from the door and
   * away with it (what you came for, too): she's thrilled, but that shop won't have her back,
   * and word gets round: no more titbits or free treats in any of them today.
   */
  /** What the street remembers from the walks before (sim/past.ts). */
  past: {
    /** The shops that know them are on this first stretch of the street (m), if `tries` find one. */
    within: 48,
    tries: 300,
    /** Settling up for last time: she trusts you more (less than for going straight back). */
    settleBond: 8,
    settleMood: 0.05,
    /** What the shop they paid has saved for her, on top of a titbit: treats for the bag. */
    savedTreats: 1,
    /**
     * Whoever got their glove back is out somewhere here (m), and tosses her a biscuit once
     * she's this close (m) and not up to anything.
     */
    fanWithin: [12, 34] as const,
    fanReach: 1.5,
    fanMood: 0.2,
    fanBond: 6,
    /** Whoever's wallet they kept is out there too, and none too pleased. */
    crossMood: 0.12,
    crossBond: 5,
  },

  theft: {
    /** How often, in a shop where she does that and nobody's fed her (once a walk). */
    chance: 0.85,
    awayAt: 4.5,
    /** Making a run for it: the owner's this much quicker till they're away. */
    hurry: 1.25,
    paidMood: 0.05,
    paidBond: 14,
  },

  /**
   * Got away without paying: this often the Shiba police (Officer Kuma) catch up with them, so
   * long after (s), from this far ahead (m). Stand still for the ticket (`write` s, and this many
   * story minutes): that settles it, and every shop's friendly again. Or a treat; or run.
   */
  police: {
    chance: 0.85,
    after: [9, 18] as const,
    from: 13,
    /** Not with less than this to go (story minutes). */
    lateAt: 4,
    speed: 2.7,
    accel: 7,
    /** Stands this far in front of Miwa (m). */
    stand: 1.35,
    write: 6.5,
    minutes: 2,
    /** Holding the walk down as they're stopped isn't running off, for this long (s). */
    grace: 2.2,
    /** This far from where they were stopped (m) is. */
    ranAt: 0.7,
    /** Running takes this much strength (and leaves this much), and Kuma gives up after (s). */
    strength: 35,
    strengthLeft: 12,
    chase: 3.5,
    gone: 14,
  },

  /**
   * Either, or: Kinako, lost, on this many walks (then nobody's lost a glove). Whoever's
   * looking for her is back the way you came. Walk her home and Miwa trusts you a lot more;
   * walk on and she comes along for the rest of the day: company, and a puppy who wants to
   * play every so often.
   */
  puppy: {
    chance: 0.4,
    within: [20, 75] as const,
    ownerBack: [13, 19] as const,
    /** Room to sit by herself: to the other animals, and to a post (m). */
    room: 7,
    roomAtPost: 2,
    /** Missed or drawn away from, she's still there if you come back from this far (m). */
    again: 5,
    /** Home: this near (m) she's off to whoever it is, and sits down this far from them. */
    reach: 2.4,
    besideThem: 0.72,
    homeMood: 0.12,
    homeBond: 16,
    thanks: 1,
    /** Carry on this much further from home (m), and she's coming with you. */
    keepAfter: 7,
    /** Trotting behind the two of you: this far back from the owner, and from Miwa (m). */
    behindOwner: 0.85,
    behindMiwa: 1.2,
    /** She waits this far to the side of a shop door (m). */
    atDoor: 1.15,
    /** "Play with me!": the first time after this long (s), then this often. */
    playFirst: [7, 12] as const,
    playEvery: [26, 40] as const,
    /** Racing after Miwa, she's about this far behind her (m), this fast at most (m/s). */
    onHerTail: 0.95,
    playSpeed: 3.4,
  },

  /** The missing kitten (sim/Kitten.ts): a step of the story on each walk. */
  kitten: {
    /** Where today's bit of it is (m): near enough that you'll pass it on any walk. */
    posterWithin: [7, 60] as const,
    printsWithin: [10, 38] as const,
    witnessWithin: [6, 80] as const,
    /** It hides somewhere along these many metres; the girl who's lost it is this much further on. */
    hidesFrom: 12,
    within: 22,
    ownerOn: [11, 24] as const,
    /** Somebody who knows Miwa tells you where: this far on from them (off the screen), or more. */
    afterWitness: 11,
    /** With it in your basket from last time, she's out here somewhere. */
    homeWithin: [10, 30] as const,
    sitsWithin: [9, 36] as const,
    /** Half as wide as a planter, and room to the animals, the people and the posts (m). */
    half: 0.45,
    /** Miwa waits this far short of it (m), so there's room to look out. */
    standsOff: 1,
    room: { animals: 2.4, people: 1.5, posts: 0.9, least: 0.6 },
    /** Reading the poster, or the prints (s); and waiting for it to dare come out. */
    looks: 1.6,
    waits: 5,
    /** A treat, and it's out this soon (s). */
    tempted: 1.1,
    /** A scream this near (m) and it's off, till another day. */
    hears: 9,
    /** What each clue, finding it, and bringing it home do for her. */
    clueMood: 0.08,
    clueBond: 3,
    foundMood: 0.2,
    foundBond: 6,
    homeMood: 0.2,
    homeBond: 14,
    /** Her owner's this near (m): yes, and you walk up; you hand it over from here (m); it sits this far from her, a moment later (s). */
    calls: 5,
    reach: 1.8,
    besideHer: 0.42,
    hops: 0.6,
    /** This many walks, and it's a cat. */
    growsUp: 6,
  },

  /**
   * Either, or: a dog too shy to come out from behind a planter, on this many walks. A treat
   * brings it out; if that was your last one, Miwa doesn't forget it. Or keep it for her.
   */
  shy: {
    chance: 0.6,
    within: [28, 130] as const,
    breed: 'spaniel',
    /** Miwa waits this far short of its nose (m), and this long (s; walking on hurries her). */
    gap: 0.3,
    waits: 6.5,
    hurry: 3,
    /** From the treat to its coming out, and how long they say hello for after that (s). */
    comesOut: 1.7,
    hello: 2,
    again: 5,
    mood: 0.15,
    bond: 5,
    lastMood: 0.25,
    lastBond: 14,
  },

  /**
   * Saying hi (the action button): to whoever's outside a shop, a dog, a cat. It takes a few seconds,
   * and it's always worth something: each person has one thing for you (`gifts`: how likely), and you
   * can see what before you stop.
   */
  hello: {
    gifts: { treat: 0.2, rest: 0.25, tip: 0.25, cheer: 0.3 },
    /** A sit-down's worth this much strength; and nobody offers one with more than this left. */
    rest: 35,
    restBelow: 70,
    /** A fuss: this much happier, on top of the paw; and at heel for this long (s). */
    cheer: 0.12,
    heel: 22,
    /** They're out of mind once you're this far past them (m). */
    past: 0.9,
    /** A cat: she stops this far short of it (m), for this long nose to nose (s); happier by this much. */
    cat: { gap: 0.72, noseFor: 1.2, mood: 0.14, bond: 2 },
    /**
     * Somebody walking by: every so often (s), from off the screen ahead to off it behind (m). You can
     * say hi from this far off (m); Miwa stops this far short of them, for this long (s).
     */
    passer: {
      first: [5, 10] as const,
      every: [9, 20] as const,
      from: 11.5,
      gone: 13,
      tellFrom: 5.6,
      gap: 0.75,
      sniffFor: 1.3,
      gifts: { treat: 0.15, rest: 0, tip: 0.35, cheer: 0.5 },
    },
  },

  /**
   * Miwa gives people her paw: whoever's standing outside a shop, strangers and all, and you,
   * if you stand about for a while. It takes a moment, and everybody's happier for it.
   */
  paw: {
    /** She takes to somebody this far off (m), this often by her mood, with a rest between (s). */
    perceive: 2.4,
    chance: { happy: 0.35, okay: 0.25, grumpy: 0.05 },
    rest: 9,
    /** Coming out of a shop, a moment before she takes to anybody (s). */
    settle: 1.5,
    /** She sits this far from them, on their free hand's side (m), and stays this long (s). */
    gap: 0.72,
    tolerance: 0.05,
    shakeFor: 2.2,
    mood: 0.08,
    bond: 2.5,
    /** You: once you've stood still this long (s), and not again for this long; how near (m). */
    you: { after: 4, rest: 45, gap: 0.5, mood: 0.04, bond: 1.5 },
  },

  /**
   * Stroking her: stand still and press her, and she comes over and sits for it. She's a
   * shiba, so it's up to her: in a bad mood she leans out of reach, unless she's just had a
   * treat. It lifts her mood; again straight away is only for the love of it.
   */
  pet: {
    /** She sits this far in front of you (m). */
    gap: 0.8,
    tolerance: 0.05,
    /** One press is this long a stroke (s); hold, and it goes on, up to `most`. */
    forS: 2.4,
    most: 9,
    /** Your hand's on its way there, and back, in this long (s). */
    reach: 0.35,
    /** She's had a proper stroke after this long (s): that's when it counts. */
    countsAt: 0.9,
    mood: 0.06,
    bond: 1.5,
    /** …and it doesn't count again for this long (s). */
    rest: 25,
    /** How often she ducks, by her mood; and for how long she leans away (s). */
    ducks: { happy: 0, okay: 0.12, grumpy: 0.9 },
    duckFor: 2.1,
    /** A treat's in the air this long (s): hands free first. */
    afterTreat: 0.9,
    /** Not in the middle of something, thanks (s between saying so). */
    noEvery: 1.2,
  },

  /**
   * Her secret wish (sim/Wish.ts): one thing she'd love today. She shows it now and then, a
   * bit plainer each time; work it out and she's yours. Never found out, it costs nothing.
   */
  wish: {
    /** She first shows it this soon (s), then this long after the last time. */
    firstAt: [11, 16] as const,
    every: [20, 30] as const,
    /** For this long (s); and she'd rather there was nothing else to look at this near (m). */
    hintFor: 2.4,
    quiet: 4,
    /** …but she won't wait for that for ever (s). */
    patience: 8,
    /** Coming out of a shop, a moment first (s). */
    settle: 2,
    /** Try something else within this long (s) and she lets you know; then shows you again. */
    guessFor: 9,
    afterNo: 4.5,
    /** Pressed up against your leg, this far ahead of you (m). */
    lean: 0.24,
    /** Watching the street: she sits down once you've stood this long (s); that's it after this long. */
    sitAfter: 0.7,
    sitFor: 4,
    linger: 1.6,
    /** The sticks: the first within this (m), then this far apart, with room round them (m). */
    stickFirst: [10, 18] as const,
    stickEvery: [26, 36] as const,
    stickHalf: 0.2,
    stickRoom: 0.8,
    stickShift: 14,
    /** She spots one this far off (m: near enough to reach if you stop), stands this far short of it, and has it if you wait (s). */
    stickSee: 0.85,
    stickGap: 0.34,
    stickWait: 0.55,
    /** Past it, she looks back for it this often (s), till it's this far off (m). */
    stickBack: [5, 8] as const,
    stickFar: 15,
    /** Granted: she's over the moon, trusts you more, and walks at heel for this long (s). */
    mood: 0.3,
    bond: 12,
    heel: 10,
  },

  /**
   * Snowy days: the street's white from the start, no rain, and Miwa's in heaven. Let her
   * play it out and she's happier for it; or walk on, as with any whim.
   */
  snow: {
    /** How many walks are snowy: usually, and in the winter months (the app says which). */
    chance: 0.15,
    winterChance: 0.4,
    /** It takes her this soon after setting out (s), then this long after the last time. */
    firstAt: [5, 9] as const,
    every: [17, 30] as const,
    /** …as zoomies this often, else a pounce. */
    zoomies: 0.5,
    /** Too happy to dig her heels in: the sulky whims' scores are cut to this. */
    sulks: 0.8,
    /** To and fro: about this far ahead of you, this far each way (m), in this long (s). */
    zoomAt: 1.1,
    zoomReach: 0.85,
    zoomEvery: 1.8,
    zoomGain: 4,
    /** The pounce: this fast (m/s) for this long (s), then ploughing on, nose down. */
    pounceSpeed: 1.9,
    pounceFor: 0.45,
    ploughSpeed: 0.35,
    ploughFor: 1.5,
    /** Snow's a little slower going: walking speed × this. */
    footing: 0.94,
    /** Let her finish: this much happier, and closer to you. */
    mood: 0.12,
    bond: 0.6,
  },

  /** Rain: at most one shower a walk. Miwa hates getting wet and runs for an awning. */
  rain: {
    /** Chance a walk gets a shower, when it starts (s) and how long it lasts (s). */
    chance: 0.7,
    startAt: [25, 70] as const,
    duration: [24, 40] as const,
    /** Fade in/out (s). */
    ramp: 4,
    /** Intensity at which she wants cover (and below which the shower counts as over). */
    coverAt: 0.45,
    /** She'll only run for an awning this close (m); otherwise she trudges on, grumbling. */
    seekRange: 7,
    seekSpeed: 2.0,
    /** After being pulled out of shelter (or finding none), wait this long before trying again (s). */
    recheck: 3.5,
    /** Must be this far inside an awning (m) to count as dry. */
    shelterMargin: 0.3,
    /** Mood lost per second while out in full rain (outpaces the natural recovery drift). */
    /** Mood lost per second out in the rain at full pour: she hates it, and fast. */
    wetMood: 0.08,
    /**
     * The owner's umbrella covers this far (m) either side of its centre, which sits
     * `umbrellaAhead` m in front of her. Walk up to Miwa in the rain and she's covered:
     * she loves it, and walks close (`umbrellaHeel` m ahead) for the rest of the shower.
     */
    umbrellaAhead: 0.1,
    umbrellaReach: 0.55,
    umbrellaHeel: 0.35,
    shareMood: 0.1,
    shareBond: 0.8,
    /** Seconds of soaking before she bothers to shake off when it stops. */
    shakeAfter: 0.6,
  },

  /** Shop visits: step in through a door with Miwa, come back out a few seconds later. */
  shops: {
    /**
     * How close to a door (m) she must be to go in: generous, as a thumb on a phone
     * isn't precise (she walks the rest herself). Where two doors are close, the
     * nearer one is the one you go into.
     */
    enterRange: 1.6,
    /** This close (m), you're right in front of it: it's the door you mean, whatever else is about. */
    inFront: 0.6,
    /** Miwa waits this far behind her at the door (m). */
    doorGap: 0.45,
    /** Owner walks to the door at this speed (m/s); Miwa follows at up to followSpeed. */
    approachSpeed: 1.2,
    /**
     * Arriving, she slows over the last step at this rate (m/s²) but never below
     * approachMinSpeed (m/s): an ever-slower creep read as slow-motion, dragging strides.
     */
    approachDecel: 2.5,
    approachMinSpeed: 0.45,
    followSpeed: 1.8,
    /**
     * Going in (turn, step up, open the door, walk in, Miwa follows), time inside, coming
     * out (s). The view's beats (view/doorChoreo.ts) are laid out inside these windows.
     * Inside is brisk (buying, or just looking: over to the near shelves and back), unless
     * there's something to see: Miwa being fed, or it's sold out, or somebody knows them
     * (`moment`), or Miwa getting up to something (`gag`).
     */
    inTime: 2.3,
    insideTime: { buying: 4.25, looking: 3.55, moment: 5.7, gag: 7.2 },
    outTime: 2.3,
    /** Miwa leaves her spot behind the owner and lines up on the door this far into going in (s). */
    followAt: 1.15,
    /**
     * Coming out she holds the door on its hinge side, so Miwa squeezes past on the
     * other (toward the way they're walking) instead of through her: this far aside
     * (m) from `outAsideAt` s, then out ahead of her from `outAheadAt` s.
     */
    outAsideAt: 0.7,
    outAside: 0.24,
    outAheadAt: 1.42,
    outAhead: 0.8,
    /**
     * Sometimes somebody in a café, restaurant or pet shop gives Miwa a little something
     * (a puppuccino, a bit of chicken, a sample treat). Chance per visit, by shop class.
     */
    feedChance: { pet: 0.5, food: 0.5, other: 0 },
    fedMood: 0.2,
    fedBond: 0.5,
    /** Miwa gets up to something in there (sim/gags.ts): chance per visit, if nobody fed her. */
    gagChance: 0.6,
    /**
     * Something comes of most visits, needed or not (once a shop). Fed in a food shop, she
     * walks at heel for `heel` s after; or she won't leave (`stays`: she sits tight this long, s);
     * or a little way on she pulls to go back in for more (`back`), if you're this far off (m).
     * Otherwise it's one of `other`, by weight, this often. Minutes are story minutes.
     */
    turns: {
      chance: 0.7,
      fed: { meal: 1, stays: 1, back: 1 },
      other: { gift: 1, clock: 1, item: 0.6, chat: 1.4, broke: 1.2 },
      heel: 14,
      stays: 9,
      backAt: [1.5, 6] as const,
      backOwner: 0.7,
      minutes: { chat: 3, clock: 3 },
      /** Nobody keeps you talking with less than this long to go (story minutes). */
      lateAt: 7,
      /** What a shelf takes out of you to put back up (strength), and what it leaves you. */
      strength: 30,
      strengthLeft: 12,
      crashAt: 3.05,
    },
    /** Pet shop: refill treats to this many. */
    treatsMax: 5,
    /**
     * Wanting in: walking past a shop she loves, she may lock onto its door and pull for
     * it. Chance per door (rolled once, as it comes within `pullPerceive` m ahead).
     */
    pullChance: { pet: 0.7, food: 0.35, other: 0 },
    pullPerceive: 2.2,
    pullSpeed: 1.5,
    /** Going in when she asked to: a happier Miwa. */
    eagerMood: 0.08,
    eagerBond: 0.6,
    /**
     * Refusing: at the door she may balk (plants, looks away). Chance by shop; never when
     * she asked to go in. A treat coaxes her in; walking off (or `balkTime` s) gives up.
     */
    balkChance: { pet: 0.05, food: 0.08, other: 0.35 },
    /**
     * At a door she's refused, a treat may change her mind on the spot: this chance,
     * × lerp(reconsiderMood[0], [1], mood). No guarantee: she may eat it and still say no.
     */
    reconsiderChance: 0.5,
    reconsiderMood: [0.6, 1.3] as const,
    balkTime: 6.5,
    /**
     * Her mood scales both whims: × lerp(atMood0, atMood1, mood). A grumpy Miwa balks far
     * more and rarely asks to go in; a happy one goes along with almost anything.
     */
    balkMood: [2.2, 0.25] as const,
    pullMood: [0.5, 1.3] as const,
    /** Every visit cheers her up a little (once inside): the pet shop most, food next. */
    visitMood: { pet: 0.1, food: 0.08, other: 0.02 },
  },

  /** The shiba scream, on command: she plants and yells. */
  scream: {
    duration: 1.4,
    /** Till she's got her breath back (s): long, so it's for the right cat. */
    cooldown: 15,
    /** …after answering a yappy dog: she wasn't asked, and it doesn't take so much. */
    answerCooldown: 4,
    /** Leash resistance while screaming: she digs in. */
    anchor: 2.2,
    /** How fast she brakes to a stop (m/s²). */
    brake: 9,
  },

  treats: {
    /** A second treat this soon (s) after the last is a double tap, and isn't given. */
    cooldown: 1,
    start: 3,
    rewardWindow: 2.0,
    rewardBond: 3,
    snackBond: 0.5,
    mood: 0.15,
    lureDuration: 4,
    /**
     * After a treat (any kind) she only has eyes for your pocket this long (s): at heel,
     * no whims, and every cat, dog, pigeon, scent and shop door goes ignored.
     */
    focusTime: 12,
    /**
     * …when she's hungry for it. Each treat fills her up this much (0..1), and it wears off
     * at `hungrier` a second; quite full, a treat holds her for only `fullFocus` of the time.
     */
    fill: 0.5,
    hungrier: 0.02,
    fullFocus: 0.3,
  },

  /** The street: cats and dogs are placed along this much of it (m). */
  route: { length: 260 },

  /**
   * The time limit: "25 minutes till your nap". Each walk's limit is fitted to its own
   * list: walking to the furthest shop on it at `pace` m/s plus `perShop` s a visit, and
   * `spare` s for Miwa. (A set amount, not a share: a door she refuses costs as much on a
   * short walk as on a long one, and that's what keeps the three lengths equally hard.)
   * A typical player makes it about half the time. It's shown in story minutes rounded to `roundTo` (the clock runs at
   * whatever speed makes that fit). Warnings at these many story minutes left.
   */
  deadline: {
    pace: 1.5,
    perShop: 16.5,
    spare: 54,
    roundTo: 5,
    secondsPerMinute: 7,
    warnAt: [10, 5],
  },

  /** The morning's shopping list: one thing each from different kinds of shop. */
  errands: {
    /** Only shops within this far along the street go on the list (m). */
    within: 200,
    /**
     * Sometimes a shop's out of what you came for: try another of that kind. Each thing
     * on the list can be sold out once at most (and that shop stays out of it).
     */
    soldOutChance: 0.2,
  },

  /**
   * Walk durations (picked on the options screen): only how long the list is. The
   * difficulty is the same on all three: the deadline is fitted to the list with the
   * same time to spare (TUNING.deadline.spare), animals turn up just as often per metre, and
   * Miwa is the same dog. Tuned so a typical player wins about half.
   */
  durations: {
    short: { count: 4 },
    normal: { count: 6 },
    long: { count: 8 },
  },
} as const;

export type Duration = keyof typeof TUNING.durations;
export const DURATIONS = Object.keys(TUNING.durations) as Duration[];
