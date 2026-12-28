import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { createSong } from '../domain/song';
import { DB_VERSION, openAppDb } from './db';

function deleteDatabase(name: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(name);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
    request.onblocked = () =>
      reject(new Error(`Не удалось удалить тестовую базу ${name}`));
  });
}

describe('схема IndexedDB', () => {
  it('создаёт хранилища версии 1 и сохраняет данные после повторного открытия', async () => {
    const name = `chords-app-test-${crypto.randomUUID()}`;
    const song = createSong('Проверка схемы');

    try {
      let db = await openAppDb(name);
      expect(db.version).toBe(DB_VERSION);
      expect(Array.from(db.objectStoreNames).sort()).toEqual([
        'playlists',
        'settings',
        'songs',
      ]);

      await db.put('songs', song);
      db.close();

      db = await openAppDb(name);
      expect(await db.get('songs', song.id)).toEqual(song);
      db.close();
    } finally {
      await deleteDatabase(name);
    }
  });
});

