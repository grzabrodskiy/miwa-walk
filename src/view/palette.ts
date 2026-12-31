/**
 * Graybox palette (morning light). Red is reserved for the owner's hair and the
 * shiba so the two heroes always pop against the street — keep it that way.
 */
export const PALETTE = {
  bg: 0x1b1d21,
  skyTop: '#7fb6db',
  skyBottom: '#f5e2c6',
  cloud: 0xfdf8f0,
  far: 0xb7cad6,
  mid: 0x96aec0,
  midWindow: 0xb9cad6,
  facade: [0xe8d5b9, 0xdcc0a2, 0xc8d4cb, 0xe6cdb4, 0xbccbd8, 0xd8c9e0] as const,
  facadeTrim: 0x5f524b,
  glass: 0x4f7488,
  windowFrame: 0xf4ede2,
  door: 0x6e4a3a,
  awning: [0x3f7f7a, 0xe0a458, 0x5a6fa8, 0x8c6bb1, 0x6f9b52] as const,
  awningStripe: 0xf7efe2,
  sign: [0x2f3e46, 0x5c3d2e, 0x31525c] as const,
  hedge: 0x6b8f5a,
  hedgeDark: 0x55764a,
  fence: 0xb08a64,
  sidewalk: 0xd3cabd,
  sidewalkSeam: 0xbdb2a4,
  curb: 0xa79c90,
  curbTop: 0xc9c0b4,
  road: 0x5d5f66,
  roadMark: 0xe8e2d0,
  lamp: 0x3b4549,
  hydrant: 0xd6a03a,

  owner: {
    skin: 0xf2c6a5,
    blush: 0xec9c8a,
    hair: 0xc23b22,
    hairShade: 0x9c2c18,
    coat: 0x2f5d62,
    coatShade: 0x244a4e,
    scarf: 0xf1e4cc,
    pants: 0x3b3f55,
    pantsShade: 0x22232d,
    shoe: 0x1e1e24,
    eye: 0x2a1d18,
  },
  /** The samurai: indigo kimono, charcoal hakama, ochre obi, white headband. No red. */
  samurai: {
    skin: 0xd9a27c,
    skinShade: 0xbb8461,
    /**
     * His far arm and hand (the side away from us): halfway to skinShade, so it reads as
     * the same skin a little in shadow, not a darker skin tone.
     */
    skinFar: 0xca936e,
    skinFarRim: 0xb17b5b,
    skinFarCrease: 0xad7958,
    /** Outline of his hands, and the gaps between the fingers. */
    handLine: 0x8f5f41,
    brow: 0x2a221e,
    kimono: 0x2e3c66,
    kimonoShade: 0x232e50,
    kimonoRim: 0x161d33,
    collar: 0x1a2138,
    juban: 0xf1ead9,
    obi: 0xc9a046,
    obiShade: 0xa27f31,
    hakama: 0x4b4c57,
    hakamaShade: 0x35363f,
    pleat: 0x2c2d35,
    tabi: 0xf4efe4,
    tabiShade: 0xd6cfbf,
    straw: 0xc8ab6e,
    thong: 0x22232b,
    band: 0xf6f1e6,
    bandShade: 0xd8cfbd,
    saya: 0x1c1c22,
    tsuka: 0x2b3552,
    tsuba: 0xb8923e,
    eye: 0x231a16,
    glasses: 0x24272f,
    glassesRim: 0x2b4580, // dark blue
    rivet: 0xc9ced6,
  },
  shiba: {
    fur: 0xd8772b,
    furShade: 0xb45f1f,
    cream: 0xf7e8d0,
    nose: 0x1f1a18,
    collar: 0x7d4cc2,
    tag: 0xe8b64a,
  },
  leash: 0x7d4cc2,

  ui: {
    panel: 0x1d2326,
    text: 0xfff8ee,
    textDim: 0xc9c1b6,
    strength: 0xf2b544,
    strengthLow: 0xe0533d,
    lost: 0x4a2f2b,
    bond: 0xe86a7a,
    treat: 0xe8c48a,
    button: 0x24302f,
    buttonHi: 0x37504c,
    /** End card basket: an item got (green) or not (a muted rose: the one red outside
     *  the hair and the shiba, kept well off their orange-reds, by the user's request). */
    got: 0x6fc48f,
    missed: 0xd0646e,
  },
} as const;

/** The controls' colours: the mark over a thing on the street is the colour of what you press for it. */
export const KEY_COLORS = {
  walk: 0xd9cdb8,
  enter: 0xf2c46b,
  pet: 0x8fc6a8,
  act: 0x86b6d9,
} as const;

/** Multiplies RGB by (1 - amount); negative amounts lighten toward white. */
export function shade(color: number, amount: number): number {
  const r = (color >> 16) & 0xff;
  const g = (color >> 8) & 0xff;
  const b = color & 0xff;
  const f = (c: number) =>
    Math.round(amount >= 0 ? c * (1 - amount) : c + (255 - c) * -amount) & 0xff;
  return (f(r) << 16) | (f(g) << 8) | f(b);
}

/**
 * Kiwi Maru: a warm, rounded face with a hand-cut feel (from a Japanese foundry), for
 * everything the game itself says (HUD, toasts, menus, buttons). Self-hosted and
 * loaded before the game starts (uiFonts.ts).
 */
export const UI_FONT = '"Kiwi Maru", "Hiragino Maru Gothic ProN", "Trebuchet MS", sans-serif';
/** Yusei Magic: felt-tip marker lettering, for what people say (speech bubbles). */
export const SPEECH_FONT = '"Yusei Magic", "Kiwi Maru", "Segoe Print", sans-serif';
/** Speech and thought bubbles carry this label (photos are taken without them). */
export const BUBBLE = 'bubble';
/** All UI font sizes are scaled by this (room to tune the face without touching every label). */
export const UI_FONT_SCALE = 1;
