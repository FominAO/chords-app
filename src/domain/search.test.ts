import { describe, expect, it } from 'vitest';
import {
  filterSongsBySearch,
  normalizeSearchQuery,
  songMatchesSearch,
} from './search';

interface TestSong {
  id: string;
  title: string;
  artist?: string;
  description?: string;
}

const songs: TestSong[] = [
  {
    id: 'alpha',
    title: 'Альфа',
    artist: 'Иванов',
    description: 'Секретное описание',
  },
  { id: 'ballad', title: 'Баллада', artist: 'Петров' },
  { id: 'latin', title: 'Alpha Song', artist: 'Beta' },
  { id: 'rain', title: 'Летний дождь', artist: 'Иванов' },
  { id: 'unknown', title: 'Без исполнителя' },
];

function ids(result: readonly { id: string }[]): string[] {
  return result.map((song) => song.id);
}

describe('поиск песен по названию и исполнителю', () => {
  it('нормализует регистр и пробелы по краям запроса', () => {
    expect(normalizeSearchQuery('  АльФа  ')).toBe('альфа');
    expect(normalizeSearchQuery('ALPHA')).toBe('alpha');
    expect(normalizeSearchQuery('   ')).toBe('');
  });

  it('показывает все песни для пустого и пробельного запроса', () => {
    expect(ids(filterSongsBySearch(songs, ''))).toEqual(ids(songs));
    expect(ids(filterSongsBySearch(songs, '   '))).toEqual(ids(songs));
    expect(filterSongsBySearch(songs, '   ')).not.toBe(songs);
  });

  it('находит подстроку в названии без учёта регистра', () => {
    expect(ids(filterSongsBySearch(songs, 'АЛЬ'))).toEqual(['alpha']);
    expect(ids(filterSongsBySearch(songs, 'song'))).toEqual(['latin']);
    expect(songMatchesSearch(songs[2], 'SONG')).toBe(true);
    expect(songMatchesSearch(songs[2], 'АЛЬФА')).toBe(false);
  });

  it('находит подстроку в исполнителе и переживает отсутствие исполнителя', () => {
    expect(ids(filterSongsBySearch(songs, 'иван'))).toEqual([
      'alpha',
      'rain',
    ]);
    expect(ids(filterSongsBySearch(songs, 'петров'))).toEqual(['ballad']);
    expect(songMatchesSearch(songs[4], 'иванов')).toBe(false);
    expect(songMatchesSearch(songs[4], 'исполн')).toBe(true);
  });

  it('не ищет по описанию и возвращает пустой список без совпадений', () => {
    expect(filterSongsBySearch(songs, 'секретное')).toEqual([]);
    expect(filterSongsBySearch(songs, 'нет такого')).toEqual([]);
  });

  it('обрезает пробелы запроса, но не схлопывает внутренние', () => {
    const title = [{ id: 'home', title: 'Мой старый дом', artist: '' }];
    expect(ids(filterSongsBySearch(title, '  старый  '))).toEqual(['home']);
    expect(filterSongsBySearch(title, 'старый  дом')).toEqual([]);
  });

  it('не изменяет исходный массив и сохраняет относительный порядок', () => {
    const initialIds = ids(songs);
    const result = filterSongsBySearch(songs, 'иванов');

    expect(ids(result)).toEqual(['alpha', 'rain']);
    expect(result[0]).toBe(songs[0]);
    expect(ids(songs)).toEqual(initialIds);
  });
});
