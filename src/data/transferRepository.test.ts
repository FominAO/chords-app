import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createDefaultSettings, createSong } from '../domain/song';
import {
  createLibraryEnvelope,
  createSongEnvelope,
} from '../domain/transfer';
import type { Playlist } from '../domain/types';
import { openAppDb } from './db';
import { saveSong } from './songRepository';
import {
  importTransferText,
  readLibrarySnapshot,
} from './transferRepository';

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
  dbName = `chords-app-transfer-test-${crypto.randomUUID()}`;
  db = await openAppDb(dbName);
});

afterEach(async () => {
  db.close();
  await deleteDatabase(dbName);
});

function testSong(title: string, artist?: string) {
  const song = createSong(title, artist);
  song.sections[0].body = '[Am]Текст песни';
  return song;
}

function testPlaylist(
  name: string,
  songIds: string[],
  currentIndex = 0,
): Playlist {
  return {
    id: crypto.randomUUID(),
    name,
    songIds,
    currentIndex,
  };
}

describe('JSON-экспорт и импорт в IndexedDB', () => {
  it('читает согласованный снимок библиотеки', async () => {
    const song = testSong('Песня', 'Автор');
    await saveSong(db, song);
    await db.put('playlists', testPlaylist('Подборка', [song.id]));

    const snapshot = await readLibrarySnapshot(db);
    expect(snapshot.songs).toEqual([song]);
    expect(snapshot.playlists).toHaveLength(1);
    expect(snapshot.playlists[0].name).toBe('Подборка');
  });

  it('импортирует копию песни с новым ID, настройками по умолчанию и без перезаписи', async () => {
    const existing = testSong('Альфа', 'Исполнитель А');
    existing.settings = {
      transpose: 4,
      fontSize: 25,
      collapsedSectionIds: ['s1'],
    };
    await saveSong(db, existing);
    await db.put('settings', { instrument: 'piano' }, 'global');

    const incoming = testSong('Альфа', 'исполнитель а');
    incoming.id = existing.id;
    incoming.settings = {
      transpose: 9,
      fontSize: 34,
      collapsedSectionIds: ['s1'],
    };

    const result = await importTransferText(
      db,
      JSON.stringify(createSongEnvelope(incoming)),
    );
    expect(result).toEqual({
      format: 'song',
      songCount: 1,
      playlistCount: 0,
      copyCount: 1,
    });

    const snapshot = await readLibrarySnapshot(db);
    expect(snapshot.songs).toHaveLength(2);
    expect(snapshot.songs).toContainEqual(existing);
    const imported = snapshot.songs.find((song) => song.id !== existing.id);
    expect(imported).toBeDefined();
    expect(imported?.id).not.toBe(existing.id);
    expect(imported?.title).toBe('Альфа');
    expect(imported?.artist).toBe('исполнитель а');
    expect(imported?.settings).toEqual(createDefaultSettings());
    expect(await db.get('settings', 'global')).toEqual({ instrument: 'piano' });
  });

  it('импортирует библиотеку с плейлистами, новыми ID и переназначенными ссылками', async () => {
    const existing = testSong('Существующая', 'Автор');
    await saveSong(db, existing);
    await db.put('settings', { instrument: 'guitar' }, 'global');

    const first = testSong('Первая', 'Автор');
    const second = testSong('Вторая', 'Автор');
    const sourcePlaylist = testPlaylist(
      'Поездка',
      [first.id, second.id],
      1,
    );
    const text = JSON.stringify(
      createLibraryEnvelope([first, second], [sourcePlaylist]),
    );

    const result = await importTransferText(db, text);
    expect(result).toEqual({
      format: 'library',
      songCount: 2,
      playlistCount: 1,
      copyCount: 0,
    });

    let snapshot = await readLibrarySnapshot(db);
    expect(snapshot.songs).toHaveLength(3);
    expect(snapshot.songs).toContainEqual(existing);
    expect(snapshot.playlists).toHaveLength(1);
    const importedSongs = snapshot.songs.filter(
      (song) => song.id !== existing.id,
    );
    expect(new Set(importedSongs.map((song) => song.id)).size).toBe(2);
    expect(importedSongs.every((song) => song.id !== first.id)).toBe(true);
    expect(importedSongs.every((song) => song.id !== second.id)).toBe(true);

    const importedPlaylist = snapshot.playlists[0];
    expect(importedPlaylist.id).not.toBe(sourcePlaylist.id);
    expect(importedPlaylist.name).toBe('Поездка');
    expect(importedPlaylist.currentIndex).toBe(0);
    expect(importedPlaylist.songIds).toEqual(
      importedSongs
        .slice()
        .sort((left, right) => {
          const order = ['Первая', 'Вторая'];
          return order.indexOf(left.title) - order.indexOf(right.title);
        })
        .map((song) => song.id),
    );
    expect(await db.get('settings', 'global')).toEqual({
      instrument: 'guitar',
    });

    const firstImportIds = new Set(snapshot.songs.map((song) => song.id));
    const secondResult = await importTransferText(db, text);
    expect(secondResult).toEqual({
      format: 'library',
      songCount: 2,
      playlistCount: 1,
      copyCount: 2,
    });
    snapshot = await readLibrarySnapshot(db);
    expect(snapshot.songs).toHaveLength(5);
    expect(snapshot.playlists).toHaveLength(2);
    expect(
      [...firstImportIds].every((id) =>
        snapshot.songs.some((song) => song.id === id),
      ),
    ).toBe(true);
    expect(snapshot.songs).toContainEqual(existing);
  });

  it('не меняет библиотеку при некорректном импорте', async () => {
    const existing = testSong('Существующая', 'Автор');
    await saveSong(db, existing);
    await db.put('settings', { instrument: 'piano' }, 'global');
    await db.put(
      'playlists',
      testPlaylist('Локальный', [existing.id], 0),
    );
    const before = await readLibrarySnapshot(db);
    const settingsBefore = await db.get('settings', 'global');

    await expect(importTransferText(db, '{')).rejects.toThrow(
      /корректным JSON/,
    );
    const incoming = testSong('Новая', 'Автор');
    const brokenLibrary = createLibraryEnvelope([incoming], []);
    const broken = {
      ...brokenLibrary,
      playlists: [{ name: 'Битая', songIds: ['missing-song'] }],
    };
    await expect(
      importTransferText(db, JSON.stringify(broken)),
    ).rejects.toThrow(/отсутствующую в файле/);
    const newer = { ...brokenLibrary, version: 2 };
    await expect(
      importTransferText(db, JSON.stringify(newer)),
    ).rejects.toThrow(/более новой/);

    expect(await readLibrarySnapshot(db)).toEqual(before);
    expect(await db.get('settings', 'global')).toEqual(settingsBefore);
  });
});
