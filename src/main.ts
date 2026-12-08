import '@fontsource/nunito/latin-700.css';
import '@fontsource/nunito/latin-800.css';
import { readLaunchFlags } from '@/app/config';
import { Game } from '@/app/Game';

const host = document.getElementById('app');
if (!host) throw new Error('#app element missing');

const game = new Game(readLaunchFlags());
// Text is drawn to canvas, so the font has to be in before the first label is made.
const fontsReady = Promise.all([
  document.fonts.load('700 32px "Nunito"'),
  document.fonts.load('800 32px "Nunito"'),
]).catch(() => undefined); // (falls back to the system font)
fontsReady
  .then(() => game.start(host))
  .catch((err: unknown) => {
    console.error(err);
    host.textContent = 'Shiba Walk failed to start. Check the console for details.';
  });

if (import.meta.env.DEV) {
  (window as unknown as { game: Game }).game = game;
}
