import { describe, expect, it } from 'vitest';
import { createDefaultSettings } from './song';
import {
  createLibraryEnvelope,
  createSongEnvelope,
  normalizeSongArtist,
  normalizeSongTitle,
  parseTransferText,
  planTransferImport,
  songIdentity,
  type SongTransfer,
} from './transfer';
import type { Playlist, Song } from './types';

function song(overrides: Partial<Song> = {}): Song {
  return {
    id: 'song-a',
    title: 'Альфа',
    artist: 'Исполнитель А',
    description: 'Описание',
    tempoBpm: 120,
    timeSignature: { numerator: 4, denominator: 4 },
    originalKey: 'Am',
    sections: [
      {
        id: 's1',
        type: 'verse',
        title: 'Куплет',
        note: 'Тихо',
        body: '[Am]Текст',
      },
    ],
    customChords: {
      Am: { guitar: { notes: [0, 1, 2, 2, 0, 'x'] } },
      'C/G': { piano: { notes: [48, 55, 60, 64] } },
    },
    settings: {
      transpose: 3,
      fontSize: 22,
      collapsedSectionIds: ['s1'],
    },
    ...overrides,
  };
}

function playlist(overrides: Partial<Playlist> = {}): Playlist {
  return {
    id: 'playlist-a',
    name: 'Дорога',
    songIds: ['song-a', 'song-b'],
    currentIndex: 1,
    ...overrides,
  };
}

describe('JSON-перенос песен и библиотеки', () => {
  it('экспортирует одну песню без пользовательских настроек', () => {
    const original = song();
    const envelope = createSongEnvelope(original);

    expect(envelope.format).toBe('chords-app/song');
    expect(envelope.version).toBe(1);
    expect(Object.hasOwn(envelope.song, 'settings')).toBe(false);
    expect(envelope.song).toMatchObject({
      id: 'song-a',
      title: 'Альфа',
      artist: 'Исполнитель А',
      tempoBpm: 120,
      originalKey: 'Am',
      sections: original.sections,
      customChords: original.customChords,
    });
    expect(original.settings.transpose).toBe(3);
  });

  it('экспортирует библиотеку с плейлистами, но без настроек и позиций', () => {
    const first = song();
    const second = song({ id: 'song-b', title: 'Бета', settings: createDefaultSettings() });
    const envelope = createLibraryEnvelope(
      [first, second],
      [playlist({ songIds: [first.id, second.id], currentIndex: 1 })],
      '2026-12-30T00:00:00.000Z',
    );

    expect(envelope.format).toBe('chords-app/library');
    expect(envelope.version).toBe(1);
    expect(envelope.exportedAt).toBe('2026-12-30T00:00:00.000Z');
    expect(envelope.songs).toHaveLength(2);
    expect(envelope.songs.every((item) => !Object.hasOwn(item, 'settings'))).toBe(
      true,
    );
    expect(envelope.playlists).toEqual([
      { name: 'Дорога', songIds: ['song-a', 'song-b'] },
    ]);
    expect(Object.hasOwn(envelope.playlists[0], 'currentIndex')).toBe(false);
    expect(Object.hasOwn(envelope, 'globalSettings')).toBe(false);
  });

  it('сравнивает название и исполнителя без регистра и пробелов по краям', () => {
    expect(normalizeSongTitle('  Кино ')).toBe('кино');
    expect(normalizeSongArtist('  Группа  ')).toBe('группа');
    expect(normalizeSongArtist(undefined)).toBe('');
    expect(
      songIdentity({ title: '  Кино ', artist: '  Группа  ' }),
    ).toBe(songIdentity({ title: 'кино', artist: 'группа' }));
    expect(songIdentity({ title: 'Кино' })).toBe(
      songIdentity({ title: 'Кино', artist: '' }),
    );
    expect(songIdentity({ title: 'Кино', artist: 'группа' })).not.toBe(
      songIdentity({ title: 'Кино', artist: 'группа два' }),
    );
    expect(songIdentity({ title: 'Кино', artist: 'А  Б' })).not.toBe(
      songIdentity({ title: 'Кино', artist: 'А Б' }),
    );
  });

  it('разбирает корректные конверты песни и библиотеки', () => {
    const envelope = createSongEnvelope(song());
    const parsedSong = parseTransferText(JSON.stringify(envelope));
    expect(parsedSong.kind).toBe('song');
    expect(parsedSong.songs).toEqual([envelope.song]);
    expect(parsedSong.playlists).toEqual([]);

    const library = createLibraryEnvelope(
      [song(), song({ id: 'song-b', title: 'Бета', artist: undefined })],
      [playlist()],
    );
    const parsedLibrary = parseTransferText(
      `\uFEFF${JSON.stringify(library)}`,
    );
    expect(parsedLibrary.kind).toBe('library');
    expect(parsedLibrary.songs).toHaveLength(2);
    expect(parsedLibrary.playlists).toEqual([
      { name: 'Дорога', songIds: ['song-a', 'song-b'] },
    ]);
  });

  it('строит импорт с новыми ID, ремапом плейлистов и настройками по умолчанию', () => {
    const profile = 'profile';
    const incoming = createLibraryEnvelope(
      [
        song({
          id: 'old-a',
          title: '  Альфа ',
          artist: 'исполнитель а',
        }),
        song({
          id: 'old-b',
          title: 'Бета',
          artist: undefined,
        }),
      ],
      [
        playlist({
          name: 'Новая',
          songIds: ['old-a', 'old-b'],
          currentIndex: 1,
        }),
      ],
      '2026-12-30T00:00:00.000Z',
    );
    const parsed = parseTransferText(JSON.stringify(incoming));
    let counter = 0;
    const plan = planTransferImport(
      parsed,
      [song(), song({ id: 'other', title: 'Другая', artist: 'Другой' })],
      () => `${profile}-${++counter}`,
    );

    expect(plan.songs.map((item) => item.id)).toEqual([
      'profile-1',
      'profile-2',
    ]);
    expect(plan.playlists).toEqual([
      {
        id: 'profile-3',
        name: 'Новая',
        songIds: ['profile-1', 'profile-2'],
        currentIndex: 0,
      },
    ]);
    expect(plan.songs.every((item) => item.settings.transpose === 0)).toBe(true);
    expect(plan.result).toEqual({
      format: 'library',
      songCount: 2,
      playlistCount: 1,
      copyCount: 1,
    });

    const injected = {
      format: 'chords-app/song',
      version: 1,
      song: {
        ...createSongEnvelope(song()).song,
        settings: { transpose: 7, fontSize: 30, collapsedSectionIds: ['s1'] },
      },
    };
    const imported = parseTransferText(JSON.stringify(injected));
    const importedPlan = planTransferImport(imported, [], () => 'fresh');
    expect(importedPlan.songs[0].settings).toEqual(createDefaultSettings());
    expect(importedPlan.songs[0].id).toBe('fresh');
  });

  it('отклоняет повреждённые, неполные файлы и неподдерживаемые версии', () => {
    expect(() => parseTransferText('{')).toThrow(/корректным JSON/);
    expect(() => parseTransferText('[]')).toThrow(/JSON-объект/);
    expect(() => parseTransferText('{"format":"other","version":1}')).toThrow(
      /Неизвестный формат/,
    );

    const base = createSongEnvelope(song());
    expect(() =>
      parseTransferText(JSON.stringify({ ...base, version: 2 })),
    ).toThrow(/более новой/);
    expect(() =>
      parseTransferText(JSON.stringify({ ...base, version: 0 })),
    ).toThrow(/версия/);
    expect(() =>
      parseTransferText(JSON.stringify({ format: base.format, version: 1 })),
    ).toThrow(/Данные песни/);

    expect(() =>
      parseTransferText(
        JSON.stringify({
          ...base,
          song: {
            ...base.song,
            sections: [{ ...base.song.sections[0], type: 'unknown' }],
          },
        }),
      ),
    ).toThrow(/неизвестный тип/);

    expect(() =>
      parseTransferText(
        JSON.stringify({
          ...base,
          song: {
            ...base.song,
            customChords: {
              Am: { guitar: { notes: [0, 1] } },
            },
          },
        }),
      ),
    ).toThrow(/Аппликатура аккорда/);

    const library = createLibraryEnvelope(
      [song()],
      [playlist({ songIds: ['song-a'], currentIndex: 0 })],
    );
    expect(() =>
      parseTransferText(
        JSON.stringify({
          ...library,
          songs: [
            { ...library.songs[0], id: 'same' },
            { ...library.songs[0], id: 'same' },
          ],
        }),
      ),
    ).toThrow(/повторяются идентификаторы/);
    expect(() =>
      parseTransferText(
        JSON.stringify({
          ...library,
          playlists: [{ name: 'Битая', songIds: ['missing'] }],
        }),
      ),
    ).toThrow(/отсутствующую в файле/);
  });

  it('не принимает библиотеку с некорректным списком плейлистов', () => {
    const library = createLibraryEnvelope(
      [song()],
      [playlist({ songIds: ['song-a'], currentIndex: 0 })],
    );
    const withExtra = {
      ...library,
      playlists: [{ ...library.playlists[0], currentIndex: 4 }],
    };
    expect(parseTransferText(JSON.stringify(withExtra)).playlists).toEqual([
      library.playlists[0],
    ]);

    const badSongs: SongTransfer[] = library.songs;
    expect(() =>
      parseTransferText(
        JSON.stringify({
          ...library,
          songs: badSongs,
          playlists: [
            { name: 'Битая', songIds: ['song-a', 'song-a'] },
          ],
        }),
      ),
    ).toThrow(/повторяющуюся песню/);
  });
});
