import { OWNER_IDS, type OwnerId } from '@/scenes/voices';
import { PHOTO_KINDS, type PhotoKind } from '@/view/photos/moments';

/** One photo in the album. */
export interface AlbumEntry {
  /** The picture, as a JPEG data URL. */
  img: string;
  owner: OwnerId;
  /** The day it was taken (YYYY-MM-DD). */
  day: string;
}

const KEY = 'shiba-walk.album.';

/**
 * Miwa's album: the latest photo of each kind of moment, kept on this device only. With
 * storage blocked or full, photos still go in, but only until the page closes (`kept`
 * says so).
 */
export class Album {
  private readonly entries = new Map<PhotoKind, AlbumEntry>();
  /** False once a photo couldn't be stored. */
  kept = true;

  constructor(private readonly storage: Pick<Storage, 'getItem' | 'setItem'> | null) {
    if (!storage) this.kept = false;
    for (const kind of PHOTO_KINDS) {
      const entry = this.read(kind);
      if (entry) this.entries.set(kind, entry);
    }
  }

  get count(): number {
    return this.entries.size;
  }

  has(kind: PhotoKind): boolean {
    return this.entries.has(kind);
  }

  get(kind: PhotoKind): AlbumEntry | null {
    return this.entries.get(kind) ?? null;
  }

  put(kind: PhotoKind, entry: AlbumEntry): void {
    this.entries.set(kind, entry);
    try {
      if (!this.storage) throw new Error('no storage');
      this.storage.setItem(KEY + kind, JSON.stringify(entry));
    } catch {
      this.kept = false;
    }
  }

  private read(kind: PhotoKind): AlbumEntry | null {
    try {
      const raw = this.storage?.getItem(KEY + kind);
      if (!raw) return null;
      const e = JSON.parse(raw) as Partial<AlbumEntry>;
      const owner = OWNER_IDS.find((id) => id === e.owner);
      if (typeof e.img !== 'string' || !e.img.startsWith('data:image/') || !owner) return null;
      return { img: e.img, owner, day: typeof e.day === 'string' ? e.day : '' };
    } catch {
      return null; // (blocked, or not something we wrote)
    }
  }
}

/** The browser's storage, or null where it's blocked (even asking can throw). */
export function deviceStorage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
