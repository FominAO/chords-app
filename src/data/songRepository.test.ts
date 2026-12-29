import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createSection, createSong } from '../domain/song';
import { openAppDb } from './db';
import {
  deleteSong,
  getSong,
  listSongs,
  saveSong,
} from './songRepository';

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
  dbName = `chords-app-test-${crypto.randomUUID()}`;
  db = await openAppDb(dbName);
});

afterEach(async () => {
  db.close();
  await deleteDatabase(dbName);
});

describe('репозиторий песен', () => {
  it('сохраняет и читает полный документ песни', async () => {
    const song = createSong('Песня', 'Автор');
    song.description = 'Капо на 2 ладу';
    song.tempoBpm = 120;
    song.timeSignature = { numerator: 4, denominator: 4 };
    song.originalKey = 'Am';
    song.sections = [
      createSection({
        id: 's1',
        type: 'verse',
        title: 'Куплет',
        note: 'Тихо',
        body: '{c:yellow}[Am]Я{/c} помню',
      }),
      createSection({
        id: 's2',
        type: 'chorus',
        title: 'Припев',
        body: '[C][G]',
      }),
    ];
    song.customChords = {
      'Am_1': {
        guitar: { notes: ['x', 1, 2, 2, 0, 'x'] },
        piano: { notes: [57, 60, 64] },
      },
      'C/G': {
        ukulele: { notes: [0, 0, 0, 3] },
      },
    };
    song.settings = {
      transpose: 3,
      fontSize: 18,
      collapsedSectionIds: ['s2'],
    };

    await saveSong(db, song);

    expect(await getSong(db, song.id)).toEqual(song);
    expect(await listSongs(db)).toEqual([song]);

    const updated = { ...song, title: 'Новое название' };
    await saveSong(db, updated);
    expect(await getSong(db, song.id)).toEqual(updated);
  });

  it('удаляет песню и корректирует плейлисты', async () => {
    const songA = createSong('A');
    const songB = createSong('B');
    const songC = createSong('C');
    await saveSong(db, songA);
    await saveSong(db, songB);
    await saveSong(db, songC);

    await db.put('playlists', {
      id: 'p1',
      name: 'Первый',
      songIds: [songA.id, songB.id, songC.id],
      currentIndex: 1,
    });
    await db.put('playlists', {
      id: 'p2',
      name: 'Второй',
      songIds: [songA.id],
      currentIndex: 0,
    });
    await db.put('playlists', {
      id: 'p3',
      name: 'Третий',
      songIds: [songB.id, songC.id],
      currentIndex: 1,
    });

    await deleteSong(db, songA.id);
    expect(await getSong(db, songA.id)).toBeUndefined();
    expect(await db.get('playlists', 'p1')).toEqual({
      id: 'p1',
      name: 'Первый',
      songIds: [songB.id, songC.id],
      currentIndex: 0,
    });
    expect(await db.get('playlists', 'p2')).toEqual({
      id: 'p2',
      name: 'Второй',
      songIds: [],
      currentIndex: 0,
    });
    expect(await db.get('playlists', 'p3')).toEqual({
      id: 'p3',
      name: 'Третий',
      songIds: [songB.id, songC.id],
      currentIndex: 1,
    });

    await deleteSong(db, songB.id);
    expect(await db.get('playlists', 'p1')).toEqual({
      id: 'p1',
      name: 'Первый',
      songIds: [songC.id],
      currentIndex: 0,
    });
    expect(await db.get('playlists', 'p3')).toEqual({
      id: 'p3',
      name: 'Третий',
      songIds: [songC.id],
      currentIndex: 0,
    });
    expect(
      (await listSongs(db)).map((song) => song.id).sort(),
    ).toEqual([songC.id]);
  });

  it('корректирует текущую позицию при удалении текущей и последней песни', async () => {
    const songA = createSong('A');
    const songB = createSong('B');
    const songC = createSong('C');
    await saveSong(db, songA);
    await saveSong(db, songB);
    await saveSong(db, songC);

    await db.put('playlists', {
      id: 'p1',
      name: 'Плейлист',
      songIds: [songA.id, songB.id, songC.id],
      currentIndex: 1,
    });

    await deleteSong(db, songB.id);
    expect(await db.get('playlists', 'p1')).toEqual({
      id: 'p1',
      name: 'Плейлист',
      songIds: [songA.id, songC.id],
      currentIndex: 1,
    });

    await deleteSong(db, songC.id);
    expect(await db.get('playlists', 'p1')).toEqual({
      id: 'p1',
      name: 'Плейлист',
      songIds: [songA.id],
      currentIndex: 0,
    });
  });
});
