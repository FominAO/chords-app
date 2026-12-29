import type { IDBPDatabase } from 'idb';
import type { Playlist } from '../domain/types';
import type { ChordsDB } from './db';

export async function listPlaylists(
  db: IDBPDatabase<ChordsDB>,
): Promise<Playlist[]> {
  return db.getAll('playlists');
}

export async function getPlaylist(
  db: IDBPDatabase<ChordsDB>,
  id: string,
): Promise<Playlist | undefined> {
  return db.get('playlists', id);
}

export async function savePlaylist(
  db: IDBPDatabase<ChordsDB>,
  playlist: Playlist,
): Promise<void> {
  await db.put('playlists', playlist);
}

export async function deletePlaylist(
  db: IDBPDatabase<ChordsDB>,
  id: string,
): Promise<void> {
  await db.delete('playlists', id);
}
