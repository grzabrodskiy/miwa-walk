import kiwi400 from '@fontsource/kiwi-maru/files/kiwi-maru-latin-400-normal.woff2?url';
import kiwi500 from '@fontsource/kiwi-maru/files/kiwi-maru-latin-500-normal.woff2?url';
import yusei400 from '@fontsource/yusei-magic/files/yusei-magic-latin-400-normal.woff2?url';

/**
 * The UI and speech faces. Kiwi Maru stops at 500 and Yusei Magic has only 400, so
 * each file is registered for a range of weights: a label asking for 600 or 700 gets
 * the real 500 cut, never a browser's smeared fake bold.
 */
const FACES: [family: string, url: string, weight: string][] = [
  ['Kiwi Maru', kiwi400, '100 499'],
  ['Kiwi Maru', kiwi500, '500 900'],
  ['Yusei Magic', yusei400, '100 900'],
];

/** Registers the faces and resolves once they're loaded (canvas text needs them first). */
export async function loadUiFonts(): Promise<void> {
  await Promise.all(
    FACES.map(async ([family, url, weight]) => {
      const face = new FontFace(family, `url(${url}) format('woff2')`, { weight });
      document.fonts.add(await face.load());
    }),
  );
}
