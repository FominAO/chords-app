import { createId } from './ids';
import type { Playlist } from './types';

export const PLAYLIST_NAME_ERROR = 'Укажите название плейлиста';

export interface PlaylistNavigation {
  currentSongId?: string;
  previousSongId?: string;
  nextSongId?: string;
  position: number;
  total: number;
}

export function validatePlaylistName(name: string): string | null {
  return name.trim() ? null : PLAYLIST_NAME_ERROR;
}

export function createPlaylist(name: string): Playlist {
  const cleanName = name.trim();
  if (!cleanName) {
    throw new Error(PLAYLIST_NAME_ERROR);
  }

  return {
    id: createId(),
    name: cleanName,
    songIds: [],
    currentIndex: 0,
  };
}

export function renamePlaylist(playlist: Playlist, name: string): Playlist {
  const cleanName = name.trim();
  if (!cleanName) {
    throw new Error(PLAYLIST_NAME_ERROR);
  }

  return { ...playlist, name: cleanName };
}

function clampIndex(length: number, index: number): number {
  if (length <= 0) {
    return 0;
  }
  if (!Number.isInteger(index)) {
    return 0;
  }
  return Math.min(Math.max(index, 0), length - 1);
}

export function normalizePlaylist(playlist: Playlist): Playlist {
  const currentIndex = clampIndex(
    playlist.songIds.length,
    playlist.currentIndex,
  );
  if (currentIndex === playlist.currentIndex) {
    return playlist;
  }
  return { ...playlist, currentIndex };
}

export function getPlaylistCurrentSongId(
  playlist: Playlist,
): string | undefined {
  const normalized = normalizePlaylist(playlist);
  return normalized.songIds[normalized.currentIndex];
}

function indexOfCurrentSong(
  before: Playlist,
  nextSongIds: readonly string[],
): number {
  const normalized = normalizePlaylist(before);
  const currentSongId = normalized.songIds[normalized.currentIndex];
  if (currentSongId !== undefined) {
    const nextIndex = nextSongIds.indexOf(currentSongId);
    if (nextIndex !== -1) {
      return nextIndex;
    }
  }
  return clampIndex(nextSongIds.length, normalized.currentIndex);
}

export function addSongToPlaylist(
  playlist: Playlist,
  songId: string,
): Playlist {
  const normalized = normalizePlaylist(playlist);
  if (normalized.songIds.includes(songId)) {
    return normalized;
  }

  return {
    ...normalized,
    songIds: [...normalized.songIds, songId],
  };
}

export function removeSongFromPlaylist(
  playlist: Playlist,
  songId: string,
): Playlist {
  const normalized = normalizePlaylist(playlist);
  if (!normalized.songIds.includes(songId)) {
    return normalized;
  }

  const songIds = normalized.songIds.filter((id) => id !== songId);
  return {
    ...normalized,
    songIds,
    currentIndex: indexOfCurrentSong(normalized, songIds),
  };
}

export function movePlaylistSong(
  playlist: Playlist,
  fromIndex: number,
  toIndex: number,
): Playlist {
  const normalized = normalizePlaylist(playlist);
  const length = normalized.songIds.length;
  if (
    !Number.isInteger(fromIndex) ||
    !Number.isInteger(toIndex) ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= length ||
    toIndex >= length ||
    fromIndex === toIndex
  ) {
    return normalized;
  }

  const songIds = [...normalized.songIds];
  const [moved] = songIds.splice(fromIndex, 1);
  songIds.splice(toIndex, 0, moved);

  return {
    ...normalized,
    songIds,
    currentIndex: indexOfCurrentSong(normalized, songIds),
  };
}

export function setPlaylistCurrentSong(
  playlist: Playlist,
  songId: string,
): Playlist {
  const normalized = normalizePlaylist(playlist);
  const index = normalized.songIds.indexOf(songId);
  if (index === -1 || index === normalized.currentIndex) {
    return normalized;
  }

  return { ...normalized, currentIndex: index };
}

export function getPlaylistNavigation(
  playlist: Playlist,
): PlaylistNavigation {
  const normalized = normalizePlaylist(playlist);
  const total = normalized.songIds.length;
  if (total === 0) {
    return { position: 0, total: 0 };
  }

  const index = normalized.currentIndex;
  return {
    currentSongId: normalized.songIds[index],
    previousSongId:
      index > 0 ? normalized.songIds[index - 1] : undefined,
    nextSongId:
      index < total - 1 ? normalized.songIds[index + 1] : undefined,
    position: index + 1,
    total,
  };
}
