import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createPlaylist } from '../domain/playlist';
import { openAppDb } from './db';
import {
  deletePlaylist,
  getPlaylist,
  listPlaylists,
  savePlaylist,
} from './playlistRepository';

type TestDb = Awaited<ReturnType<typeof openAppDb>>;

let db!: TestDb;
let dbName = '';

function deleteDatabase(name: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(name);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
    request.onblocked = () =>
      reject(new Error(`Не удалось удалить тестовую базу ${name}`));
  });
}

beforeEach(async () => {
  dbName = `chords-app-playlist-test-${crypto.randomUUID()}`;
  db = await openAppDb(dbName);
});

afterEach(async () => {
  db.close();
  await deleteDatabase(dbName);
});

describe('репозиторий плейлистов', () => {
  it('сохраняет, читает, изменяет и удаляет плейлисты', async () => {
    const first = createPlaylist('Первый');
    first.songIds = ['song-a', 'song-b'];
    first.currentIndex = 1;
    const second = createPlaylist('Второй');

    await savePlaylist(db, first);
    await savePlaylist(db, second);

    expect(await getPlaylist(db, first.id)).toEqual(first);
    expect((await listPlaylists(db)).map((item) => item.id).sort()).toEqual(
      [first.id, second.id].sort(),
    );

    const moved = { ...first, currentIndex: 0 };
    await savePlaylist(db, moved);
    expect(await getPlaylist(db, first.id)).toEqual(moved);

    await deletePlaylist(db, first.id);
    expect(await getPlaylist(db, first.id)).toBeUndefined();
    expect(await listPlaylists(db)).toEqual([second]);
  });
});
