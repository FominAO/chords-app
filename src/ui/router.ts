import { useEffect, useState } from 'preact/hooks';

export type AppRoute =
  | { name: 'library' }
  | { name: 'playlists' }
  | { name: 'playlist'; playlistId: string }
  | { name: 'song'; songId: string; playlistId?: string }
  | { name: 'edit'; songId: string; playlistId?: string }
  | { name: 'notFound' };

export const libraryHref = '#/';
export const playlistsHref = '#/playlists';

export function songHref(songId: string): string {
  return `#/songs/${encodeURIComponent(songId)}`;
}

export function editSongHref(songId: string): string {
  return `#/songs/${encodeURIComponent(songId)}/edit`;
}

export function playlistHref(playlistId: string): string {
  return `#/playlists/${encodeURIComponent(playlistId)}`;
}

export function playlistSongHref(
  playlistId: string,
  songId: string,
): string {
  return `${playlistHref(playlistId)}/songs/${encodeURIComponent(songId)}`;
}

export function editPlaylistSongHref(
  playlistId: string,
  songId: string,
): string {
  return `${playlistSongHref(playlistId, songId)}/edit`;
}

export function navigate(hash: string): void {
  if (window.location.hash !== hash) {
    window.location.hash = hash;
  }
}

export function parseRoute(hash: string): AppRoute {
  const path = hash
    .replace(/^#/, '')
    .replace(/^\/+/, '')
    .replace(/\/+$/, '');

  if (!path) {
    return { name: 'library' };
  }

  let segments: string[];
  try {
    segments = path.split('/').map(decodeURIComponent);
  } catch {
    return { name: 'notFound' };
  }

  const [first, second, third, fourth, fifth] = segments;

  if (first === 'playlists') {
    if (!second) {
      return segments.length === 1
        ? { name: 'playlists' }
        : { name: 'notFound' };
    }
    if (segments.length === 2) {
      return { name: 'playlist', playlistId: second };
    }
    if (segments.length === 4 && third === 'songs' && fourth) {
      return {
        name: 'song',
        songId: fourth,
        playlistId: second,
      };
    }
    if (
      segments.length === 5 &&
      third === 'songs' &&
      fourth &&
      fifth === 'edit'
    ) {
      return {
        name: 'edit',
        songId: fourth,
        playlistId: second,
      };
    }
    return { name: 'notFound' };
  }

  if (first === 'songs' && second) {
    if (segments.length === 2) {
      return { name: 'song', songId: second };
    }

    if (segments.length === 3 && third === 'edit') {
      return { name: 'edit', songId: second };
    }
  }

  return { name: 'notFound' };
}

export function useHashRoute(): AppRoute {
  const [route, setRoute] = useState<AppRoute>(() =>
    parseRoute(window.location.hash),
  );

  useEffect(() => {
    const handleChange = () => {
      setRoute(parseRoute(window.location.hash));
    };

    window.addEventListener('hashchange', handleChange);
    return () => window.removeEventListener('hashchange', handleChange);
  }, []);

  return route;
}
