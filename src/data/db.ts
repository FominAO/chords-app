import { openDB } from 'idb';
import type { DBSchema, IDBPDatabase } from 'idb';
import type { GlobalSettings, Playlist, Song } from '../domain/types';

export const DB_NAME = 'chords-app';
export const DB_VERSION = 1;

export interface ChordsDB extends DBSchema {
  songs: {
    key: string;
    value: Song;
  };
  playlists: {
    key: string;
    value: Playlist;
  };
  settings: {
    key: string;
    value: GlobalSettings;
  };
}

export type AppDatabase = IDBPDatabase<ChordsDB>;

type Migration = (db: IDBPDatabase<ChordsDB>) => void;

const MIGRATIONS: Record<number, Migration> = {
  1(db) {
    if (!db.objectStoreNames.contains('songs')) {
      db.createObjectStore('songs', { keyPath: 'id' });
    }
    if (!db.objectStoreNames.contains('playlists')) {
      db.createObjectStore('playlists', { keyPath: 'id' });
    }
    if (!db.objectStoreNames.contains('settings')) {
      db.createObjectStore('settings');
    }
  },
};

export function openAppDb(name: string = DB_NAME): Promise<IDBPDatabase<ChordsDB>> {
  return openDB<ChordsDB>(name, DB_VERSION, {
    upgrade(db, oldVersion) {
      for (let version = oldVersion + 1; version <= DB_VERSION; version += 1) {
        const migrate = MIGRATIONS[version];
        if (migrate) {
          migrate(db);
        }
      }
    },
  });
}

export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) {
    return false;
  }

  try {
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}
