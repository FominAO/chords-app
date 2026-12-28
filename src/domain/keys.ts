export type KeyMode = 'major' | 'minor';

export interface ParsedKey {
  rootPc: number;
  mode: KeyMode;
  preferFlats: boolean;
  normalized: string;
}

interface CanonicalKey {
  name: string;
  flat: boolean;
}

const MAJOR_KEYS: readonly CanonicalKey[] = [
  { name: 'C', flat: false },
  { name: 'Db', flat: true },
  { name: 'D', flat: false },
  { name: 'Eb', flat: true },
  { name: 'E', flat: false },
  { name: 'F', flat: true },
  { name: 'F#', flat: false },
  { name: 'G', flat: false },
  { name: 'Ab', flat: true },
  { name: 'A', flat: false },
  { name: 'Bb', flat: true },
  { name: 'B', flat: false },
];

const MINOR_KEYS: readonly CanonicalKey[] = [
  { name: 'C', flat: true },
  { name: 'C#', flat: false },
  { name: 'D', flat: true },
  { name: 'Eb', flat: true },
  { name: 'E', flat: false },
  { name: 'F', flat: true },
  { name: 'F#', flat: false },
  { name: 'G', flat: true },
  { name: 'G#', flat: false },
  { name: 'A', flat: false },
  { name: 'Bb', flat: true },
  { name: 'B', flat: false },
];

const LETTER_PCS: Record<string, number> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
};

const SHARP_NAMES = [
  'C',
  'C#',
  'D',
  'D#',
  'E',
  'F',
  'F#',
  'G',
  'G#',
  'A',
  'A#',
  'B',
];

const FLAT_NAMES = [
  'C',
  'Db',
  'D',
  'Eb',
  'E',
  'F',
  'Gb',
  'G',
  'Ab',
  'A',
  'Bb',
  'B',
];

export function mod12(value: number): number {
  return ((value % 12) + 12) % 12;
}

export function parseKey(input: string | null | undefined): ParsedKey | null {
  if (!input) {
    return null;
  }

  const match = /^([A-G])([#b]?)(m)?$/.exec(input.trim());
  if (!match) {
    return null;
  }

  const letter = match[1];
  const accidental = match[2] ?? '';
  const minorFlag = match[3];

  let rootPc = LETTER_PCS[letter];
  if (accidental === '#') {
    rootPc += 1;
  } else if (accidental === 'b') {
    rootPc -= 1;
  }
  rootPc = mod12(rootPc);

  const mode: KeyMode = minorFlag ? 'minor' : 'major';
  const table = mode === 'major' ? MAJOR_KEYS : MINOR_KEYS;
  const canonical = table[rootPc];

  let preferFlats: boolean;
  if (accidental === 'b') {
    preferFlats = true;
  } else if (accidental === '#') {
    preferFlats = false;
  } else {
    preferFlats = canonical.flat;
  }

  return {
    rootPc,
    mode,
    preferFlats,
    normalized: `${letter}${accidental}${minorFlag ?? ''}`,
  };
}

export function transposeKey(
  originalKey: string | null | undefined,
  semitones: number,
): string | undefined {
  const parsed = parseKey(originalKey);
  if (!parsed) {
    return undefined;
  }

  if (semitones === 0) {
    return parsed.normalized;
  }

  const table = parsed.mode === 'major' ? MAJOR_KEYS : MINOR_KEYS;
  const target = table[mod12(parsed.rootPc + semitones)];
  return `${target.name}${parsed.mode === 'minor' ? 'm' : ''}`;
}

export function shouldUseFlats(
  originalKey: string | null | undefined,
  semitones: number,
): boolean {
  const parsed = parseKey(originalKey);
  if (!parsed) {
    return false;
  }

  if (semitones === 0) {
    return parsed.preferFlats;
  }

  const table = parsed.mode === 'major' ? MAJOR_KEYS : MINOR_KEYS;
  return table[mod12(parsed.rootPc + semitones)].flat;
}

export function spellPitchClass(pitchClass: number, preferFlats: boolean): string {
  return (preferFlats ? FLAT_NAMES : SHARP_NAMES)[mod12(pitchClass)];
}

