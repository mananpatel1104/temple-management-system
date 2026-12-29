import type { GalleryAlbum, GalleryPhoto } from '@modules/gallery/types/gallery.types';

export interface DailyDarshanSource {
  listAlbums(type: 'daily_darshan'): Promise<GalleryAlbum[]>;
  listPhotos(albumId: string, params: { limit: number; offset: number }): Promise<{ photos: GalleryPhoto[]; total: number }>;
}

export interface DailyDarshanResult {
  albumId: string | null;
  photo: GalleryPhoto | null;
}

/** Use the existing public gallery endpoints. The server returns the
 * most recently uploaded, non-deleted photo first. Never substitute a
 * different album, a cover image or invented devotional content. */
export async function loadLatestDailyDarshan(source: DailyDarshanSource): Promise<DailyDarshanResult> {
  const albums = await source.listAlbums('daily_darshan');
  const album = albums.find(item => item.album_type === 'daily_darshan' && !item.is_archived);
  // listAlbums may create temporary offline cover URLs; this view never uses them.
  for (const item of albums) if (item.cover_image_url?.startsWith('blob:')) URL.revokeObjectURL(item.cover_image_url);
  if (!album) return { albumId: null, photo: null };
  const { photos } = await source.listPhotos(album.album_id, { limit: 1, offset: 0 });
  const photo = photos.find(item => item.album_id === album.album_id) ?? null;
  for (const item of photos) {
    if (item !== photo && item.photo_url?.startsWith('blob:')) URL.revokeObjectURL(item.photo_url);
  }
  return { albumId: album.album_id, photo };
}
