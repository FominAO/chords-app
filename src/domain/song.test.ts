import { describe, expect, it } from 'vitest';
import { createSong, validateSongMetadata } from './song';

describe('песня по умолчанию', () => {
  it('создаёт пустую секцию и настройки отображения', () => {
    const song = createSong('  Тест  ', '  Исполнитель  ');

    expect(song.title).toBe('Тест');
    expect(song.artist).toBe('Исполнитель');
    expect(song.sections).toHaveLength(1);
    expect(song.sections[0]).toMatchObject({
      type: 'verse',
      title: 'Куплет 1',
      body: '',
    });
    expect(song.customChords).toEqual({});
    expect(song.settings).toEqual({
      transpose: 0,
      fontSize: 14,
      collapsedSectionIds: [],
    });
    expect(validateSongMetadata(song)).toEqual({});
  });

  it('не принимает пустое название', () => {
    const song = createSong('Тест');
    expect(validateSongMetadata({ ...song, title: '   ' })).toHaveProperty(
      'title',
    );
    expect(() => createSong('   ')).toThrow('Укажите название песни');
  });
});
