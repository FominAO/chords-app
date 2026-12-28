import { describe, expect, it } from 'vitest';
import { chordLabel, parseChord, transposeChordToken } from './chords';

describe('аккорды', () => {
  it('разбирает основные формы, бас и пользовательский вариант', () => {
    expect(parseChord('Am')).toEqual({ rootPc: 9, quality: 'm' });
    expect(parseChord('F#m7')).toEqual({ rootPc: 6, quality: 'm7' });
    expect(parseChord('Cadd9')).toEqual({ rootPc: 0, quality: 'add9' });
    expect(parseChord('C/G')).toEqual({ rootPc: 0, quality: '', bassPc: 7 });
    expect(parseChord('C/G_2')).toEqual({
      rootPc: 0,
      quality: '',
      bassPc: 7,
      variant: 2,
    });
    expect(parseChord('Am_1')).toEqual({
      rootPc: 9,
      quality: 'm',
      variant: 1,
    });
    expect(chordLabel('Am_1')).toBe('Am(1)');
    expect(chordLabel('C/G_2')).toBe('C/G(2)');
  });

  it('отвергает H и некорректные записи', () => {
    expect(parseChord('H')).toBeNull();
    expect(parseChord('C##')).toBeNull();
    expect(parseChord('Am_0')).toBeNull();
    expect(parseChord('C/')).toBeNull();
  });

  it('транспонирует корень, качество, бас и вариант', () => {
    expect(chordLabel('Am', 3)).toBe('Cm');
    expect(chordLabel('Am_1', 3)).toBe('Cm(1)');
    expect(transposeChordToken('Am_1', 3)).toBe('Cm_1');
    expect(chordLabel('C/G', 2)).toBe('D/A');
    expect(transposeChordToken('C/G', 2)).toBe('D/A');
    expect(chordLabel('F#m7_2', -1)).toBe('Fm7(2)');
    expect(transposeChordToken('F#m7_2', -1)).toBe('Fm7_2');
  });

  it('учитывает тональность, диезы/бемоли и границы диапазона', () => {
    expect(chordLabel('A#', 0, 'F')).toBe('Bb');
    expect(chordLabel('A#', 0)).toBe('A#');
    expect(chordLabel('C', 1, 'C')).toBe('Db');
    expect(chordLabel('C', -11)).toBe('C#');
    expect(chordLabel('C', 11)).toBe('B');
    expect(chordLabel('H', 1)).toBe('H');
  });
});
