import '@fontsource/fraunces/latin-400.css';
import '@fontsource/fraunces/latin-500.css';
import '@fontsource/fraunces/latin-600.css';
import '@fontsource/fraunces/latin-700.css';
import '@fontsource/shantell-sans/latin-600.css'; // (speech bubbles)
// Shop sign faces (see view/signFonts.ts).
import '@fontsource/playfair-display/latin-700.css';
import '@fontsource/bebas-neue/latin-400.css';
import '@fontsource/pacifico/latin-400.css';
import '@fontsource/alfa-slab-one/latin-400.css';
import '@fontsource/righteous/latin-400.css';
import '@fontsource/josefin-sans/latin-700.css';
import '@fontsource/cinzel/latin-700.css';
import '@fontsource/comfortaa/latin-700.css';
import '@fontsource/abril-fatface/latin-400.css';
import '@fontsource/lobster/latin-400.css';
import { readLaunchFlags } from '@/app/config';
import { Game } from '@/app/Game';
import { SIGN_FONT_SPECS } from '@/view/signFonts';

const host = document.getElementById('app');
if (!host) throw new Error('#app element missing');

const game = new Game(readLaunchFlags());
// Text is drawn to canvas, so the font has to be in before the first label is made.
const fontsReady = Promise.all([
  document.fonts.load('400 32px "Fraunces"'),
  document.fonts.load('500 32px "Fraunces"'),
  document.fonts.load('600 32px "Fraunces"'),
  document.fonts.load('700 32px "Fraunces"'),
  document.fonts.load('600 32px "Shantell Sans"'),
  ...SIGN_FONT_SPECS.map((spec) => document.fonts.load(spec)),
]).catch(() => undefined); // (falls back to the system font)
fontsReady
  .then(() => game.start(host))
  .catch((err: unknown) => {
    console.error(err);
    host.textContent = 'Miwa Walk failed to start. Check the console for details.';
  });

if (import.meta.env.DEV) {
  (window as unknown as { game: Game }).game = game;
}
