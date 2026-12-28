import { describe, expect, it } from 'vitest';
import { parseKey, shouldUseFlats, transposeKey } from './keys';

describe('тональности', () => {
  it('разбирает мажор и минор', () => {
    expect(parseKey('F#m')).toEqual({
      rootPc: 6,
      mode: 'minor',
      preferFlats: false,
      normalized: 'F#m',
    });
    expect(parseKey('Bb')).toEqual({
      rootPc: 10,
      mode: 'major',
      preferFlats: true,
      normalized: 'Bb',
    });
    expect(parseKey('H')).toBeNull();
    expect(parseKey('Am7')).toBeNull();
  });

  it('транспонирует тональность и сохраняет исходное написание при нуле', () => {
    expect(transposeKey('C', 1)).toBe('Db');
    expect(transposeKey('Am', 3)).toBe('Cm');
    expect(transposeKey('F#m', 1)).toBe('Gm');
    expect(transposeKey('C#', 0)).toBe('C#');
    expect(transposeKey('C#m', 0)).toBe('C#m');
    expect(transposeKey(undefined, 2)).toBeUndefined();
    expect(transposeKey('', 2)).toBeUndefined();
  });

  it('выбирает диезы или бемоли по текущей тональности', () => {
    expect(shouldUseFlats('F', 0)).toBe(true);
    expect(shouldUseFlats('C', 0)).toBe(false);
    expect(shouldUseFlats('Am', 0)).toBe(false);
    expect(shouldUseFlats('C', 1)).toBe(true);
    expect(shouldUseFlats(undefined, 0)).toBe(false);
  });
});

