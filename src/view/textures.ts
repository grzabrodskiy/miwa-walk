import { Texture } from 'pixi.js';

/** Small procedural textures generated once via 2D canvas (gradients, vignette). */
function canvasTexture(
  w: number,
  h: number,
  paint: (ctx: CanvasRenderingContext2D) => void,
): Texture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable');
  paint(ctx);
  return Texture.from(canvas);
}

export function verticalGradient(stops: readonly [number, string][]): Texture {
  return canvasTexture(4, 256, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    for (const [at, color] of stops) g.addColorStop(at, color);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 4, 256);
  });
}

export function vignette(strength = 0.38): Texture {
  return canvasTexture(256, 256, (ctx) => {
    const g = ctx.createRadialGradient(128, 128, 70, 128, 128, 182);
    g.addColorStop(0, 'rgba(20,16,24,0)');
    g.addColorStop(1, `rgba(20,16,24,${strength})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
  });
}
