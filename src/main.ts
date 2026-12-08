import { readLaunchFlags } from '@/app/config';
import { Game } from '@/app/Game';

const host = document.getElementById('app');
if (!host) throw new Error('#app element missing');

const game = new Game(readLaunchFlags());
game.start(host).catch((err: unknown) => {
  console.error(err);
  host.textContent = 'Shiba Walk failed to start. Check the console for details.';
});

if (import.meta.env.DEV) {
  (window as unknown as { game: Game }).game = game;
}
