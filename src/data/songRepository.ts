import type { IDBPDatabase } from 'idb';
import type { Song } from '../domain/types';
import type { ChordsDB } from './db';

export async function listSongs(
  db: IDBPDatabase<ChordsDB>,
): Promise<Song[]> {
  return db.getAll('songs');
}

export async function getSong(
  db: IDBPDatabase<ChordsDB>,
  id: string,
): Promise<Song | undefined> {
  return db.get('songs', id);
}

export async function saveSong(
  db: IDBPDatabase<ChordsDB>,
  song: Song,
): Promise<void> {
  await db.put('songs', song);
}

export async function deleteSong(
  db: IDBPDatabase<ChordsDB>,
  id: string,
): Promise<void> {
  const tx = db.transaction(['songs', 'playlists'], 'readwrite');
  await tx.objectStore('songs').delete(id);

  const playlists = tx.objectStore('playlists');
  let cursor = await playlists.openCursor();

  while (cursor) {
    const playlist = cursor.value;
    const removedAt = playlist.songIds.indexOf(id);

    if (removedAt !== -1) {
      const songIds = playlist.songIds.filter((songId) => songId !== id);
      let currentIndex = playlist.currentIndex;

      if (songIds.length === 0) {
        currentIndex = 0;
      } else {
        if (removedAt < currentIndex) {
          currentIndex -= 1;
        } else if (removedAt === currentIndex) {
          currentIndex = Math.min(currentIndex, songIds.length - 1);
        }
        currentIndex = Math.max(0, Math.min(currentIndex, songIds.length - 1));
      }

      await cursor.update({ ...playlist, songIds, currentIndex });
    }

    cursor = await cursor.continue();
  }

  await tx.done;
}

