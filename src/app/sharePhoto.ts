import type { Container, Renderer } from 'pixi.js';
import type { PhotoSharer } from '@/view/AlbumPanel';

/** Can this browser hand a picture to other apps (phones, mostly)? */
function canShareFiles(): boolean {
  try {
    const probe = new File([''], 'miwa.png', { type: 'image/png' });
    return typeof navigator.share === 'function' && navigator.canShare?.({ files: [probe] });
  } catch {
    return false;
  }
}

/**
 * Shares a print from the album: the system's share sheet where there is one, else it's
 * saved as a picture. Nothing leaves the device unless the player sends it.
 */
export function photoSharer(renderer: Renderer, touch: boolean): PhotoSharer {
  // (On a desktop, a saved file is handier than the system's sheet.)
  const sheet = touch && canShareFiles();
  return {
    label: sheet ? 'Share' : 'Save picture',
    share: async (card: Container, kind: string) => {
      const name = `miwa-${kind}.png`;
      let file: File;
      try {
        // (All in one go: a share has to start within the tap that asked for it.)
        const canvas = renderer.extract.canvas({ target: card, resolution: 1.5 });
        file = pngFile(canvas.toDataURL!('image/png'), name);
      } catch {
        return 'That didn’t work. Try again?';
      }
      if (sheet) {
        try {
          await navigator.share({ files: [file] });
          return null;
        } catch (e) {
          // Closing the share sheet isn't a failure; anything else: save it instead.
          if (e instanceof DOMException && e.name === 'AbortError') return null;
        }
      }
      const url = URL.createObjectURL(file);
      const a = document.createElement('a');
      a.href = url;
      a.download = name;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      return `Saved as ${name}`;
    },
  };
}

function pngFile(dataUrl: string, name: string): File {
  const raw = atob(dataUrl.slice(dataUrl.indexOf(',') + 1));
  const bytes = Uint8Array.from(raw, (c) => c.charCodeAt(0));
  return new File([bytes], name, { type: 'image/png' });
}
