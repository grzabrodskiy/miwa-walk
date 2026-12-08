/**
 * Every shop sign gets its own typeface, like a real high street. All self-hosted
 * (@fontsource); main.ts loads them before the street is drawn. `size` evens out how
 * big each face looks at the same font size; `caps` for faces that read best upper case.
 */
export interface SignFont {
  family: string;
  weight: '400' | '700';
  size: number;
  caps?: boolean;
  spacing?: number;
}

export const SIGN_FONTS: readonly SignFont[] = [
  { family: 'Playfair Display', weight: '700', size: 1.05 },
  { family: 'Bebas Neue', weight: '400', size: 1.3, spacing: 3 },
  { family: 'Pacifico', weight: '400', size: 0.95 },
  { family: 'Alfa Slab One', weight: '400', size: 0.95 },
  { family: 'Righteous', weight: '400', size: 1.05 },
  { family: 'Josefin Sans', weight: '700', size: 1.1, caps: true, spacing: 2 },
  { family: 'Cinzel', weight: '700', size: 1.0, spacing: 1 },
  { family: 'Comfortaa', weight: '700', size: 1.0 },
  { family: 'Abril Fatface', weight: '400', size: 1.05 },
  { family: 'Lobster', weight: '400', size: 1.1 },
];

/** The sign face for facade chunk i: neighbouring shops never share one. */
export function signFontFor(i: number): SignFont {
  const n = SIGN_FONTS.length;
  return SIGN_FONTS[((i % n) + n) % n]!;
}

/** What to wait on before drawing: `document.fonts.load` specs. */
export const SIGN_FONT_SPECS = SIGN_FONTS.map((f) => `${f.weight} 40px "${f.family}"`);
