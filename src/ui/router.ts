import { useEffect, useState } from 'preact/hooks';

export type AppRoute =
  | { name: 'library' }
  | { name: 'song'; songId: string }
  | { name: 'edit'; songId: string }
  | { name: 'notFound' };

export const libraryHref = '#/';

export function songHref(songId: string): string {
  return `#/songs/${encodeURIComponent(songId)}`;
}

export function editSongHref(songId: string): string {
  return `#/songs/${encodeURIComponent(songId)}/edit`;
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

  const [first, second, third] = segments;
  if (first !== 'songs' || !second) {
    return { name: 'notFound' };
  }

  if (segments.length === 2) {
    return { name: 'song', songId: second };
  }

  if (segments.length === 3 && third === 'edit') {
    return { name: 'edit', songId: second };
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

