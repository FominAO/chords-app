import type { Song } from './types';

export type SearchableSong = Pick<Song, 'title' | 'artist'>;

const SEARCH_LOCALE = 'ru';

function lower(value: string | undefined): string {
  return (value ?? '').toLocaleLowerCase(SEARCH_LOCALE);
}

export function normalizeSearchQuery(query: string): string {
  return query.trim().toLocaleLowerCase(SEARCH_LOCALE);
}

export function songMatchesSearch(
  song: SearchableSong,
  query: string,
): boolean {
  const normalizedQuery = normalizeSearchQuery(query);
  if (!normalizedQuery) {
    return true;
  }

  return (
    lower(song.title).includes(normalizedQuery) ||
    lower(song.artist).includes(normalizedQuery)
  );
}

export function filterSongsBySearch<T extends SearchableSong>(
  songs: readonly T[],
  query: string,
): T[] {
  const normalizedQuery = normalizeSearchQuery(query);
  if (!normalizedQuery) {
    return [...songs];
  }

  return songs.filter(
    (song) =>
      lower(song.title).includes(normalizedQuery) ||
      lower(song.artist).includes(normalizedQuery),
  );
}
