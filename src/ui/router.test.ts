import { describe, expect, it } from 'vitest';
import {
  editPlaylistSongHref,
  editSongHref,
  libraryHref,
  parseRoute,
  playlistHref,
  playlistSongHref,
  playlistsHref,
  songHref,
} from './router';

describe('маршруты приложения', () => {
  it('разбирает существующие маршруты песен и библиотеки', () => {
    expect(parseRoute('')).toEqual({ name: 'library' });
    expect(parseRoute('#/')).toEqual({ name: 'library' });
    expect(parseRoute(songHref('song/1'))).toEqual({
      name: 'song',
      songId: 'song/1',
    });
    expect(parseRoute(editSongHref('song/1'))).toEqual({
      name: 'edit',
      songId: 'song/1',
    });
  });

  it('разбирает список и состав плейлиста', () => {
    expect(parseRoute(playlistsHref)).toEqual({ name: 'playlists' });
    expect(parseRoute(playlistHref('playlist/1'))).toEqual({
      name: 'playlist',
      playlistId: 'playlist/1',
    });
  });

  it('разбирает песню и редактор в контексте плейлиста', () => {
    expect(parseRoute(playlistSongHref('playlist/1', 'song/1'))).toEqual({
      name: 'song',
      songId: 'song/1',
      playlistId: 'playlist/1',
    });
    expect(parseRoute(editPlaylistSongHref('playlist/1', 'song/1'))).toEqual({
      name: 'edit',
      songId: 'song/1',
      playlistId: 'playlist/1',
    });
  });

  it('возвращает notFound для неполных и лишних сегментов', () => {
    expect(parseRoute('#/unknown')).toEqual({ name: 'notFound' });
    expect(parseRoute('#/songs')).toEqual({ name: 'notFound' });
    expect(parseRoute('#/songs/song/other')).toEqual({ name: 'notFound' });
    expect(parseRoute('#/playlists/p/songs')).toEqual({ name: 'notFound' });
    expect(parseRoute('#/playlists/p/songs/s/extra')).toEqual({
      name: 'notFound',
    });
    expect(parseRoute('#/playlists/p/extra')).toEqual({ name: 'notFound' });
    expect(libraryHref).toBe('#/');
  });
});
