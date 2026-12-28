import { createId } from './ids';
import { parseKey } from './keys';
import type {
  Section,
  SectionType,
  Song,
  SongSettings,
  TimeSignature,
} from './types';

export const DEFAULT_FONT_SIZE = 14;
export const MIN_FONT_SIZE = 12;
export const MAX_FONT_SIZE = 40;
export const MIN_TRANSPOSE = -11;
export const MAX_TRANSPOSE = 11;
export const MIN_TEMPO_BPM = 20;
export const MAX_TEMPO_BPM = 300;
export const MAX_TIME_SIGNATURE_NUMERATOR = 16;
export const TIME_SIGNATURE_DENOMINATORS = [2, 4, 8, 16] as const;

export const SECTION_TYPE_LABELS: Record<SectionType, string> = {
  intro: 'Вступление',
  verse: 'Куплет',
  chorus: 'Припев',
  bridge: 'Бридж',
  solo: 'Проигрыш/соло',
  other: 'Другая',
};

export interface SongValidationErrors {
  title?: string;
  tempoBpm?: string;
  timeSignature?: string;
  originalKey?: string;
}

export type SongMetadata = Pick<
  Song,
  'title' | 'tempoBpm' | 'timeSignature' | 'originalKey'
>;

export function createDefaultSettings(): SongSettings {
  return {
    transpose: 0,
    fontSize: DEFAULT_FONT_SIZE,
    collapsedSectionIds: [],
  };
}

export function createSection(init: Partial<Section> = {}): Section {
  const section: Section = {
    id: init.id ?? createId(),
    type: init.type ?? 'verse',
    body: init.body ?? '',
  };

  if (init.title !== undefined) {
    section.title = init.title;
  }
  if (init.note !== undefined) {
    section.note = init.note;
  }

  return section;
}

export function createSong(title: string, artist?: string): Song {
  const cleanTitle = title.trim();
  if (!cleanTitle) {
    throw new Error('Укажите название песни');
  }

  const cleanArtist = artist?.trim();
  const song: Song = {
    id: createId(),
    title: cleanTitle,
    sections: [createSection({ type: 'verse', title: 'Куплет 1' })],
    customChords: {},
    settings: createDefaultSettings(),
  };

  if (cleanArtist) {
    song.artist = cleanArtist;
  }

  return song;
}

export function validateSongMetadata(song: SongMetadata): SongValidationErrors {
  const errors: SongValidationErrors = {};

  if (!song.title.trim()) {
    errors.title = 'Укажите название песни';
  }

  if (
    song.tempoBpm !== undefined &&
    (!Number.isInteger(song.tempoBpm) ||
      song.tempoBpm < MIN_TEMPO_BPM ||
      song.tempoBpm > MAX_TEMPO_BPM)
  ) {
    errors.tempoBpm = `Темп — целое число от ${MIN_TEMPO_BPM} до ${MAX_TEMPO_BPM} BPM`;
  }

  if (song.timeSignature && !isValidTimeSignature(song.timeSignature)) {
    errors.timeSignature = 'Размер: числитель от 1 до 16, знаменатель 2, 4, 8 или 16';
  }

  if (
    song.originalKey !== undefined &&
    song.originalKey.trim() !== '' &&
    parseKey(song.originalKey) === null
  ) {
    errors.originalKey = 'Тональность: например C, Am, Bb или F#m';
  }

  return errors;
}

function isValidTimeSignature(signature: TimeSignature): boolean {
  return (
    Number.isInteger(signature.numerator) &&
    signature.numerator >= 1 &&
    signature.numerator <= MAX_TIME_SIGNATURE_NUMERATOR &&
    (TIME_SIGNATURE_DENOMINATORS as readonly number[]).includes(
      signature.denominator,
    )
  );
}

export function nextSectionTitle(
  sections: readonly Section[],
  type: SectionType,
): string {
  const ordinal = sections.filter((section) => section.type === type).length + 1;

  switch (type) {
    case 'verse':
      return `Куплет ${ordinal}`;
    case 'chorus':
      return `Припев ${ordinal}`;
    case 'intro':
      return ordinal === 1 ? 'Вступление' : `Вступление ${ordinal}`;
    case 'bridge':
      return ordinal === 1 ? 'Бридж' : `Бридж ${ordinal}`;
    case 'solo':
      return ordinal === 1 ? 'Проигрыш/соло' : `Проигрыш/соло ${ordinal}`;
    case 'other':
      return ordinal === 1 ? 'Секция' : `Секция ${ordinal}`;
  }
}
