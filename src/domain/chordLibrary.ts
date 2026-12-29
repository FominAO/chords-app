import { parseChord, type ParsedChord } from './chords';
import { BUILTIN_CHORDS } from './builtinVoicings';
import { mod12, spellPitchClass } from './keys';
import type {
  ChordVoicings,
  FrettedVoicing,
  Instrument,
  PianoVoicing,
} from './types';

export const INSTRUMENTS: readonly Instrument[] = [
  'guitar',
  'ukulele',
  'piano',
];

export const INSTRUMENT_LABELS: Record<Instrument, string> = {
  guitar: 'Гитара',
  ukulele: 'Укулеле',
  piano: 'Фортепиано',
};

export const BUILTIN_QUALITIES = [
  '',
  'm',
  '5',
  'sus2',
  'sus4',
  '6',
  'm6',
  '7',
  'maj7',
  'm7',
  'dim',
  'aug',
  'dim7',
  'm7b5',
  'add9',
  '9',
] as const;

export type BuiltinQuality = (typeof BUILTIN_QUALITIES)[number];

export const CHORD_INTERVALS: Record<BuiltinQuality, readonly number[]> = {
  '': [0, 4, 7],
  m: [0, 3, 7],
  '5': [0, 7],
  sus2: [0, 2, 7],
  sus4: [0, 5, 7],
  '6': [0, 4, 7, 9],
  m6: [0, 3, 7, 9],
  '7': [0, 4, 7, 10],
  maj7: [0, 4, 7, 11],
  m7: [0, 3, 7, 10],
  dim: [0, 3, 6],
  aug: [0, 4, 8],
  dim7: [0, 3, 6, 9],
  m7b5: [0, 3, 6, 10],
  add9: [0, 4, 7, 14],
  '9': [0, 4, 7, 10, 14],
};

export const STRING_LABELS: Record<'guitar' | 'ukulele', readonly string[]> = {
  guitar: ['e', 'B', 'G', 'D', 'A', 'E'],
  ukulele: ['A', 'E', 'C', 'G'],
};

export const OPEN_STRING_MIDI: Record<
  'guitar' | 'ukulele',
  readonly number[]
> = {
  guitar: [64, 59, 55, 50, 45, 40],
  ukulele: [69, 64, 60, 67],
};

export const MAX_FRET = 24;
export const MAX_MIDI_NOTE = 127;
export const DEFAULT_KEYBOARD_START_MIDI = 48;
export const DEFAULT_KEYBOARD_END_MIDI = 83;

export type Voicing = FrettedVoicing | PianoVoicing;
export type CustomChordMap = Record<string, ChordVoicings>;
export type VoicingOrigin = 'builtin' | 'custom';

export interface ResolvedChordVoicing {
  instrument: Instrument;
  voicing: Voicing | null;
  origin: VoicingOrigin | null;
  requestedVariant?: number;
  isFallback: boolean;
  customKey?: string;
}

export interface FretboardString {
  visualIndex: number;
  state: 'open' | 'muted' | 'fretted';
  fret?: number;
}

export interface FretboardLayout {
  startFret: number;
  fretCount: number;
  strings: FretboardString[];
}

export interface KeyboardRange {
  startMidi: number;
  endMidi: number;
}

interface CustomEntry {
  key: string;
  voicings: ChordVoicings;
}

function isFrettedInstrument(
  instrument: Instrument,
): instrument is 'guitar' | 'ukulele' {
  return instrument !== 'piano';
}

function identityOf(chord: ParsedChord, includeVariant = true): ParsedChord {
  const identity: ParsedChord = {
    rootPc: mod12(chord.rootPc),
    quality: chord.quality,
  };

  if (chord.bassPc !== undefined) {
    identity.bassPc = mod12(chord.bassPc);
  }
  if (includeVariant && chord.variant !== undefined) {
    identity.variant = chord.variant;
  }

  return identity;
}

function sameIdentity(left: ParsedChord, right: ParsedChord): boolean {
  return (
    left.rootPc === right.rootPc &&
    left.quality === right.quality &&
    left.bassPc === right.bassPc &&
    left.variant === right.variant
  );
}

function findCustomEntry(
  customChords: CustomChordMap,
  target: ParsedChord,
  exactKey?: string,
): CustomEntry | undefined {
  if (exactKey && Object.hasOwn(customChords, exactKey)) {
    const parsed = parseChord(exactKey);
    if (parsed && sameIdentity(identityOf(parsed), target)) {
      return { key: exactKey, voicings: customChords[exactKey] };
    }
  }

  for (const [key, voicings] of Object.entries(customChords)) {
    const parsed = parseChord(key);
    if (parsed && sameIdentity(identityOf(parsed), target)) {
      return { key, voicings };
    }
  }

  return undefined;
}

function builtinKey(rootPc: number, quality: string): string {
  return `${mod12(rootPc)}|${quality}`;
}

export function getBuiltinVoicing(
  chord: ParsedChord,
  instrument: Instrument,
): Voicing | undefined {
  if (chord.bassPc !== undefined) {
    return undefined;
  }

  const key = builtinKey(chord.rootPc, chord.quality);

  if (instrument === 'piano') {
    const notes = BUILTIN_CHORDS.piano[key];
    return notes ? { notes: [...notes] } : undefined;
  }

  const notes = BUILTIN_CHORDS[instrument][key];
  return notes ? { notes: [...notes] } : undefined;
}

export function resolveChordVoicing(
  customChords: CustomChordMap,
  token: string,
  instrument: Instrument,
): ResolvedChordVoicing {
  const chord = parseChord(token);
  if (!chord) {
    return { instrument, voicing: null, origin: null, isFallback: false };
  }

  const requestedVariant = chord.variant;
  const variantIdentity = identityOf(chord);
  const baseIdentity = identityOf(chord, false);

  if (requestedVariant !== undefined) {
    const variantEntry = findCustomEntry(
      customChords,
      variantIdentity,
      token.trim(),
    );
    const voicing = variantEntry?.voicings[instrument];
    if (variantEntry && voicing) {
      return {
        instrument,
        voicing,
        origin: 'custom',
        requestedVariant,
        isFallback: false,
        customKey: variantEntry.key,
      };
    }
  }

  const baseEntry = findCustomEntry(customChords, baseIdentity);
  const baseVoicing = baseEntry?.voicings[instrument];
  if (baseEntry && baseVoicing) {
    return {
      instrument,
      voicing: baseVoicing,
      origin: 'custom',
      requestedVariant,
      isFallback: requestedVariant !== undefined,
      customKey: baseEntry.key,
    };
  }

  const builtinVoicing = getBuiltinVoicing(baseIdentity, instrument);
  if (builtinVoicing) {
    return {
      instrument,
      voicing: builtinVoicing,
      origin: 'builtin',
      requestedVariant,
      isFallback: requestedVariant !== undefined,
    };
  }

  return {
    instrument,
    voicing: null,
    origin: null,
    requestedVariant,
    isFallback: false,
  };
}

function cloneVoicing(instrument: Instrument, voicing: Voicing): Voicing {
  if (!isFrettedInstrument(instrument)) {
    return { notes: [...(voicing as PianoVoicing).notes] };
  }
  return { notes: [...(voicing as FrettedVoicing).notes] };
}

export function validateVoicing(
  instrument: Instrument,
  voicing: Voicing,
): string | null {
  if (!Array.isArray(voicing.notes)) {
    return 'Аппликатура должна содержать массив нот.';
  }

  if (!isFrettedInstrument(instrument)) {
    const pianoNotes = (voicing as PianoVoicing).notes;
    if (pianoNotes.length === 0) {
      return 'Укажите хотя бы одну ноту.';
    }
    if (
      pianoNotes.some(
        (note) =>
          !Number.isInteger(note) ||
          note < 0 ||
          note > MAX_MIDI_NOTE,
      )
    ) {
      return 'Ноты фортепиано — целые MIDI-числа от 0 до 127.';
    }
    return null;
  }

  const expectedCount = instrument === 'guitar' ? 6 : 4;
  const frettedNotes = (voicing as FrettedVoicing).notes;
  if (frettedNotes.length !== expectedCount) {
    return `Для инструмента «${INSTRUMENT_LABELS[instrument]}» нужно ${expectedCount} значений струн.`;
  }

  let hasSoundingString = false;
  for (const note of frettedNotes) {
    if (note === 'x') {
      continue;
    }
    if (
      !Number.isInteger(note) ||
      note < 0 ||
      note > MAX_FRET
    ) {
      return `Лад — целое число от 0 до ${MAX_FRET}; заглушённая струна обозначается x.`;
    }
    hasSoundingString = true;
  }

  if (!hasSoundingString) {
    return 'Нужна хотя бы одна звучащая струна.';
  }

  return null;
}

export function setCustomVoicing(
  customChords: CustomChordMap,
  token: string,
  instrument: Instrument,
  voicing: Voicing,
): CustomChordMap {
  const parsed = parseChord(token);
  if (!parsed) {
    throw new Error('Некорректное имя аккорда.');
  }

  const validationError = validateVoicing(instrument, voicing);
  if (validationError) {
    throw new Error(validationError);
  }

  const exactKey = token.trim();
  const existing = findCustomEntry(
    customChords,
    identityOf(parsed),
    exactKey,
  );
  const storedVoicing = cloneVoicing(instrument, voicing);

  if (existing) {
    return {
      ...customChords,
      [existing.key]: {
        ...existing.voicings,
        [instrument]: storedVoicing,
      },
    };
  }

  return {
    ...customChords,
    [exactKey]: { [instrument]: storedVoicing },
  };
}

export function removeCustomVoicing(
  customChords: CustomChordMap,
  token: string,
  instrument: Instrument,
): CustomChordMap {
  const parsed = parseChord(token);
  if (!parsed) {
    return customChords;
  }

  const existing = findCustomEntry(
    customChords,
    identityOf(parsed),
    token.trim(),
  );
  if (!existing || !existing.voicings[instrument]) {
    return customChords;
  }

  const nextVoicings: ChordVoicings = { ...existing.voicings };
  delete nextVoicings[instrument];

  const next = { ...customChords };
  if (Object.keys(nextVoicings).length === 0) {
    delete next[existing.key];
  } else {
    next[existing.key] = nextVoicings;
  }
  return next;
}

export function nextVariantNumber(
  customChords: CustomChordMap,
  token: string,
): number {
  const parsed = parseChord(token);
  if (!parsed) {
    return 1;
  }

  const baseIdentity = identityOf(parsed, false);
  const used = new Set<number>();

  for (const key of Object.keys(customChords)) {
    const entry = parseChord(key);
    if (
      !entry ||
      entry.variant === undefined ||
      !sameIdentity(identityOf(entry, false), baseIdentity)
    ) {
      continue;
    }
    used.add(entry.variant);
  }

  let variant = 1;
  while (used.has(variant)) {
    variant += 1;
  }
  return variant;
}

export function makeVariantToken(token: string, variant: number): string {
  if (!Number.isInteger(variant) || variant < 1) {
    throw new Error('Номер варианта должен быть положительным целым числом.');
  }
  const baseToken = token.trim().replace(/_\d+$/, '');
  return `${baseToken}_${variant}`;
}

export function getVoicingMidiNotes(
  voicing: Voicing,
  instrument: Instrument,
): number[] {
  if (!isFrettedInstrument(instrument)) {
    return [...(voicing as PianoVoicing).notes];
  }

  const tuning = OPEN_STRING_MIDI[instrument];
  const notes = (voicing as FrettedVoicing).notes;
  const midiNotes: number[] = [];

  for (let index = 0; index < notes.length && index < tuning.length; index += 1) {
    const fret = notes[index];
    if (fret !== 'x') {
      midiNotes.push(tuning[index] + fret);
    }
  }
  return midiNotes;
}

export function getVoicingPitchClasses(
  voicing: Voicing,
  instrument: Instrument,
): number[] {
  return [
    ...new Set(
      getVoicingMidiNotes(voicing, instrument).map((midi) => mod12(midi)),
    ),
  ];
}

export function getVoicingNoteNames(
  voicing: Voicing,
  instrument: Instrument,
  rootPc: number,
  preferFlats = false,
): string[] {
  const pitchClasses = new Set(
    getVoicingPitchClasses(voicing, instrument),
  );
  const names: string[] = [];

  for (let offset = 0; offset < 12; offset += 1) {
    const pitchClass = mod12(rootPc + offset);
    if (pitchClasses.has(pitchClass)) {
      names.push(spellPitchClass(pitchClass, preferFlats));
    }
  }
  return names;
}

export function midiNoteName(midi: number, preferFlats = false): string {
  return `${spellPitchClass(mod12(midi), preferFlats)}${Math.floor(midi / 12) - 1}`;
}

function fretWindow(notes: readonly (number | 'x')[]): {
  startFret: number;
  fretCount: number;
} {
  const positiveFrets = notes.filter(
    (note): note is number => typeof note === 'number' && note > 0,
  );
  if (positiveFrets.length === 0) {
    return { startFret: 1, fretCount: 5 };
  }

  const maxFret = Math.max(...positiveFrets);
  if (maxFret <= 5) {
    return { startFret: 1, fretCount: 5 };
  }

  const minFret = Math.min(...positiveFrets);
  const span = maxFret - minFret;
  const startFret = span > 4 ? minFret : Math.max(1, minFret - 1);
  return {
    startFret,
    fretCount: Math.max(5, maxFret - startFret + 1),
  };
}

export function createFretboardLayout(
  notes: readonly (number | 'x')[],
): FretboardLayout {
  const window = fretWindow(notes);
  const strings: FretboardString[] = [...notes]
    .reverse()
    .map((fret, visualIndex) => {
      if (fret === 'x') {
        return { visualIndex, state: 'muted' as const };
      }
      if (fret === 0) {
        return { visualIndex, state: 'open' as const };
      }
      return { visualIndex, state: 'fretted' as const, fret };
    });

  return { ...window, strings };
}

export function keyboardRange(notes: readonly number[]): KeyboardRange {
  let startMidi = DEFAULT_KEYBOARD_START_MIDI;
  let endMidi = DEFAULT_KEYBOARD_END_MIDI;

  if (notes.length > 0) {
    const minMidi = Math.min(...notes);
    const maxMidi = Math.max(...notes);
    startMidi = Math.min(startMidi, Math.floor(minMidi / 12) * 12);
    endMidi = Math.max(endMidi, Math.floor(maxMidi / 12) * 12 + 11);
  }

  return {
    startMidi: Math.max(0, startMidi),
    endMidi: Math.min(MAX_MIDI_NOTE, endMidi),
  };
}
