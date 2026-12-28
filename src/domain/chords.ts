import { mod12, shouldUseFlats, spellPitchClass } from './keys';

export interface ParsedChord {
  rootPc: number;
  quality: string;
  bassPc?: number;
  variant?: number;
}

const NATURAL_PCS: Record<string, number> = {
  C: 0,
  D: 2,
  E: 4,
  F: 5,
  G: 7,
  A: 9,
  B: 11,
};

const ACCIDENTAL_OFFSETS: Record<string, number> = {
  '#': 1,
  b: -1,
  '': 0,
};

const CHORD_RE =
  /^([A-G])([#b]?)([A-Za-z0-9+#b]*)(?:\/([A-G])([#b]?))?(?:_(\d+))?$/;

function pitchClass(letter: string, accidental: string): number {
  return mod12(NATURAL_PCS[letter] + ACCIDENTAL_OFFSETS[accidental]);
}

export function parseChord(token: string): ParsedChord | null {
  const value = token.trim();
  const match = CHORD_RE.exec(value);
  if (!match) {
    return null;
  }

  const quality = match[3] ?? '';
  if (quality.startsWith('#') || quality.startsWith('b')) {
    return null;
  }

  const variantText = match[6];
  let variant: number | undefined;
  if (variantText !== undefined) {
    const parsedVariant = Number(variantText);
    if (!Number.isSafeInteger(parsedVariant) || parsedVariant < 1) {
      return null;
    }
    variant = parsedVariant;
  }

  const chord: ParsedChord = {
    rootPc: pitchClass(match[1], match[2] ?? ''),
    quality,
  };

  if (match[4]) {
    chord.bassPc = pitchClass(match[4], match[5] ?? '');
  }

  if (variant !== undefined) {
    chord.variant = variant;
  }

  return chord;
}

function formatChord(
  chord: ParsedChord,
  semitones: number,
  originalKey: string | undefined,
  variantInParentheses: boolean,
): string {
  const useFlats = shouldUseFlats(originalKey, semitones);
  const root = spellPitchClass(chord.rootPc + semitones, useFlats);

  let label = `${root}${chord.quality}`;
  if (chord.bassPc !== undefined) {
    label += `/${spellPitchClass(chord.bassPc + semitones, useFlats)}`;
  }
  if (chord.variant !== undefined) {
    label += variantInParentheses ? `(${chord.variant})` : `_${chord.variant}`;
  }

  return label;
}

export function chordLabel(
  token: string,
  semitones = 0,
  originalKey?: string,
): string {
  const chord = parseChord(token);
  if (!chord) {
    return token;
  }
  return formatChord(chord, semitones, originalKey, true);
}

export function transposeChordToken(
  token: string,
  semitones: number,
  originalKey?: string,
): string {
  const chord = parseChord(token);
  if (!chord) {
    return token;
  }
  return formatChord(chord, semitones, originalKey, false);
}

