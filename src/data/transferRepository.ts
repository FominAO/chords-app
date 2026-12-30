import type { IDBPDatabase } from 'idb';
import {
  parseTransferText,
  planTransferImport,
  type TransferImportResult,
} from '../domain/transfer';
import type { Playlist, Song } from '../domain/types';
import type { ChordsDB } from './db';

export interface LibrarySnapshot {
  songs: Song[];
  playlists: Playlist[];
}

export async function readLibrarySnapshot(
  db: IDBPDatabase<ChordsDB>,
): Promise<LibrarySnapshot> {
  const tx = db.transaction(['songs', 'playlists'], 'readonly');
  const songs = await tx.objectStore('songs').getAll();
  const playlists = await tx.objectStore('playlists').getAll();
  await tx.done;
  return { songs, playlists };
}

export async function importTransferText(
  db: IDBPDatabase<ChordsDB>,
  text: string,
): Promise<TransferImportResult> {
  const parsed = parseTransferText(text);
  const tx = db.transaction(['songs', 'playlists'], 'readwrite');
  const songsStore = tx.objectStore('songs');
  const playlistsStore = tx.objectStore('playlists');

  try {
    const existingSongs = await songsStore.getAll();
    const plan = planTransferImport(parsed, existingSongs);

    for (const song of plan.songs) {
      await songsStore.put(song);
    }
    for (const playlist of plan.playlists) {
      await playlistsStore.put(playlist);
    }

    await tx.done;
    return plan.result;
  } catch (error) {
    try {
      tx.abort();
    } catch {
      // The transaction may already have been aborted or completed.
    }
    throw error;
  }
}
