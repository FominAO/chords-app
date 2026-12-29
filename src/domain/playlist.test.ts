import { describe, expect, it } from 'vitest';
import {
  addSongToPlaylist,
  createPlaylist,
  getPlaylistCurrentSongId,
  getPlaylistNavigation,
  movePlaylistSong,
  normalizePlaylist,
  removeSongFromPlaylist,
  renamePlaylist,
  setPlaylistCurrentSong,
  validatePlaylistName,
} from './playlist';
import type { Playlist } from './types';

function playlist(
  songIds: string[],
  currentIndex = 0,
  name = 'Дорога',
): Playlist {
  return { id: 'p1', name, songIds, currentIndex };
}

describe('плейлисты', () => {
  it('создаёт и переименовывает плейлист, проверяя название', () => {
    expect(validatePlaylistName('   ')).toBe('Укажите название плейлиста');
    expect(validatePlaylistName(' Дорога ')).toBeNull();
    expect(() => createPlaylist('  ')).toThrow('Укажите название плейлиста');

    const created = createPlaylist('  Дорога ');
    expect(created.name).toBe('Дорога');
    expect(created.songIds).toEqual([]);
    expect(created.currentIndex).toBe(0);
    expect(created.id).toBeTruthy();

    const renamed = renamePlaylist(created, '  В путь ');
    expect(renamed.name).toBe('В путь');
    expect(created.name).toBe('Дорога');
    expect(() => renamePlaylist(created, ' ')).toThrow(
      'Укажите название плейлиста',
    );
  });

  it('добавляет песни по одной и не допускает повторов', () => {
    const original = playlist([], 5);
    const first = addSongToPlaylist(original, 'a');
    expect(first.songIds).toEqual(['a']);
    expect(first.currentIndex).toBe(0);
    expect(original.songIds).toEqual([]);

    const second = addSongToPlaylist(first, 'b');
    expect(second.songIds).toEqual(['a', 'b']);
    expect(addSongToPlaylist(second, 'a').songIds).toEqual(['a', 'b']);
  });

  it('сохраняет текущую песню при удалении и корректирует позицию на границах', () => {
    const base = playlist(['a', 'b', 'c'], 1);
    const afterCurrent = removeSongFromPlaylist(base, 'c');
    expect(afterCurrent.songIds).toEqual(['a', 'b']);
    expect(afterCurrent.currentIndex).toBe(1);
    expect(getPlaylistCurrentSongId(afterCurrent)).toBe('b');

    const beforeCurrent = removeSongFromPlaylist(base, 'a');
    expect(beforeCurrent.songIds).toEqual(['b', 'c']);
    expect(beforeCurrent.currentIndex).toBe(0);
    expect(getPlaylistCurrentSongId(beforeCurrent)).toBe('b');

    const current = removeSongFromPlaylist(base, 'b');
    expect(current.songIds).toEqual(['a', 'c']);
    expect(current.currentIndex).toBe(1);
    expect(getPlaylistCurrentSongId(current)).toBe('c');

    const last = playlist(['a', 'b', 'c'], 2);
    const lastCurrent = removeSongFromPlaylist(last, 'c');
    expect(lastCurrent.currentIndex).toBe(1);
    expect(getPlaylistCurrentSongId(lastCurrent)).toBe('b');

    const empty = removeSongFromPlaylist(playlist(['a']), 'a');
    expect(empty.songIds).toEqual([]);
    expect(empty.currentIndex).toBe(0);
    expect(removeSongFromPlaylist(base, 'unknown')).toEqual(base);
  });

  it('переставляет песни, оставляя текущей ту же песню', () => {
    const base = playlist(['a', 'b', 'c', 'd'], 1);
    const movedToStart = movePlaylistSong(base, 3, 0);
    expect(movedToStart.songIds).toEqual(['d', 'a', 'b', 'c']);
    expect(getPlaylistCurrentSongId(movedToStart)).toBe('b');
    expect(movedToStart.currentIndex).toBe(2);

    const movedCurrent = movePlaylistSong(movedToStart, 2, 0);
    expect(movedCurrent.songIds).toEqual(['b', 'd', 'a', 'c']);
    expect(movedCurrent.currentIndex).toBe(0);

    expect(movePlaylistSong(base, 0, -1)).toEqual(base);
    expect(movePlaylistSong(base, 0, 4)).toEqual(base);
    expect(movePlaylistSong(base, -1, 2)).toEqual(base);
    expect(movePlaylistSong(base, 0, 0)).toEqual(base);
    expect(movePlaylistSong(base, 0.5, 1)).toEqual(base);
  });

  it('выбирает текущую песню и сообщает соседей без циклического перехода', () => {
    expect(getPlaylistNavigation(playlist([]))).toEqual({
      position: 0,
      total: 0,
    });

    const base = playlist(['a', 'b', 'c'], 1);
    expect(getPlaylistNavigation(base)).toEqual({
      currentSongId: 'b',
      previousSongId: 'a',
      nextSongId: 'c',
      position: 2,
      total: 3,
    });
    expect(getPlaylistNavigation(playlist(['a', 'b'], 0))).toEqual({
      currentSongId: 'a',
      previousSongId: undefined,
      nextSongId: 'b',
      position: 1,
      total: 2,
    });
    expect(getPlaylistNavigation(playlist(['a', 'b'], 1))).toEqual({
      currentSongId: 'b',
      previousSongId: 'a',
      nextSongId: undefined,
      position: 2,
      total: 2,
    });

    expect(setPlaylistCurrentSong(base, 'c').currentIndex).toBe(2);
    expect(setPlaylistCurrentSong(base, 'unknown')).toEqual(base);
  });

  it('нормализует невалидную текущую позицию', () => {
    expect(normalizePlaylist(playlist(['a', 'b', 'c'], -5)).currentIndex).toBe(0);
    expect(normalizePlaylist(playlist(['a', 'b', 'c'], 99)).currentIndex).toBe(2);
    expect(normalizePlaylist(playlist(['a', 'b', 'c'], NaN)).currentIndex).toBe(0);
    expect(normalizePlaylist(playlist([], 99)).currentIndex).toBe(0);
    expect(normalizePlaylist(playlist(['a'], 0))).toEqual(playlist(['a'], 0));
  });
});
