import { ENDING_IDS, type EndingId, ENDINGS } from '../endings/endings';
import { MOMENTS, PHOTO_KINDS, type PhotoKind } from './moments';

/** Everything Miwa's album collects: photos of the walk, and how it ended. */
export type AlbumKind = PhotoKind | EndingId;

export interface AlbumPage {
  name: string;
  kinds: readonly AlbumKind[];
  /** Under the title once every slot's filled. */
  full: string;
}

export const ALBUM_PAGES: readonly AlbumPage[] = [
  { name: 'Moments', kinds: PHOTO_KINDS, full: 'Every last one. She’s very photogenic.' },
  { name: 'Endings', kinds: ENDING_IDS, full: 'Every ending there is. So far.' },
];
export const ALBUM_KINDS: readonly AlbumKind[] = ALBUM_PAGES.flatMap((p) => p.kinds);

const ABOUT: Record<AlbumKind, { title: string; hint: string }> = { ...MOMENTS, ...ENDINGS };
/** The line under its picture, and how to get it. */
export const about = (kind: AlbumKind) => ABOUT[kind];
