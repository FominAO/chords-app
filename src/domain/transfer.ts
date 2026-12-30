import { parseChord } from './chords';
import {
  INSTRUMENTS,
  validateVoicing,
  type Voicing,
} from './chordLibrary';
import { createId } from './ids';
import {
  createDefaultSettings,
  SECTION_TYPE_LABELS,
  validateSongMetadata,
} from './song';
import type {
  ChordVoicings,
  FrettedVoicing,
  PianoVoicing,
  Playlist,
  Section,
  SectionType,
  Song,
  TimeSignature,
} from './types';

export const SONG_TRANSFER_FORMAT = 'chords-app/song';
export const LIBRARY_TRANSFER_FORMAT = 'chords-app/library';
export const TRANSFER_VERSION = 1 as const;

export type SongTransfer = Omit<Song, 'settings'>;

export interface PlaylistTransfer {
  name: string;
  songIds: string[];
}

export interface SongTransferEnvelope {
  format: typeof SONG_TRANSFER_FORMAT;
  version: typeof TRANSFER_VERSION;
  song: SongTransfer;
}

export interface LibraryTransferEnvelope {
  format: typeof LIBRARY_TRANSFER_FORMAT;
  version: typeof TRANSFER_VERSION;
  exportedAt: string;
  songs: SongTransfer[];
  playlists: PlaylistTransfer[];
}

export interface ParsedTransfer {
  kind: 'song' | 'library';
  songs: SongTransfer[];
  playlists: PlaylistTransfer[];
}

export interface TransferImportResult {
  format: 'song' | 'library';
  songCount: number;
  playlistCount: number;
  copyCount: number;
}

export interface PlannedTransferImport {
  songs: Song[];
  playlists: Playlist[];
  result: TransferImportResult;
}

type JsonRecord = Record<string, unknown>;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function requiredString(
  record: JsonRecord,
  key: string,
  field: string,
): string {
  const value = record[key];
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`Поле «${field}» должно быть непустой строкой.`);
  }
  return value;
}

function optionalString(
  record: JsonRecord,
  key: string,
  field: string,
): string | undefined {
  const value = record[key];
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== 'string') {
    throw new Error(`Поле «${field}» должно быть строкой.`);
  }
  return value;
}

function toSongTransfer(song: Song): SongTransfer {
  const transfer: SongTransfer = {
    id: song.id,
    title: song.title,
    sections: song.sections,
    customChords: song.customChords,
  };
  if (song.artist !== undefined) {
    transfer.artist = song.artist;
  }
  if (song.description !== undefined) {
    transfer.description = song.description;
  }
  if (song.tempoBpm !== undefined) {
    transfer.tempoBpm = song.tempoBpm;
  }
  if (song.timeSignature !== undefined) {
    transfer.timeSignature = song.timeSignature;
  }
  if (song.originalKey !== undefined) {
    transfer.originalKey = song.originalKey;
  }
  return transfer;
}

export function createSongEnvelope(song: Song): SongTransferEnvelope {
  return {
    format: SONG_TRANSFER_FORMAT,
    version: TRANSFER_VERSION,
    song: toSongTransfer(song),
  };
}

export function createLibraryEnvelope(
  songs: readonly Song[],
  playlists: readonly Playlist[],
  exportedAt = new Date().toISOString(),
): LibraryTransferEnvelope {
  return {
    format: LIBRARY_TRANSFER_FORMAT,
    version: TRANSFER_VERSION,
    exportedAt,
    songs: songs.map(toSongTransfer),
    playlists: playlists.map((playlist) => ({
      name: playlist.name,
      songIds: [...playlist.songIds],
    })),
  };
}

export function normalizeSongTitle(value: string): string {
  return value.trim().toLocaleLowerCase('ru');
}

export function normalizeSongArtist(value: string | undefined): string {
  return (value ?? '').trim().toLocaleLowerCase('ru');
}

export function songIdentity(song: Pick<Song, 'title' | 'artist'>): string {
  return `${normalizeSongTitle(song.title)}\u0000${normalizeSongArtist(
    song.artist,
  )}`;
}

function parseSection(raw: unknown, index: number): Section {
  if (!isRecord(raw)) {
    throw new Error(`Секция ${index + 1} повреждена.`);
  }

  const id = requiredString(raw, 'id', 'идентификатор секции');
  const type = raw.type;
  if (
    typeof type !== 'string' ||
    !Object.hasOwn(SECTION_TYPE_LABELS, type)
  ) {
    throw new Error(`Секция ${index + 1} имеет неизвестный тип.`);
  }
  if (typeof raw.body !== 'string') {
    throw new Error(`Текст секции ${index + 1} должен быть строкой.`);
  }

  const section: Section = {
    id,
    type: type as SectionType,
    body: raw.body,
  };
  const title = optionalString(raw, 'title', 'заголовок секции');
  if (title !== undefined) {
    section.title = title;
  }
  const note = optionalString(raw, 'note', 'заметка секции');
  if (note !== undefined) {
    section.note = note;
  }
  return section;
}

function parseCustomChords(raw: unknown): Record<string, ChordVoicings> {
  if (!isRecord(raw)) {
    throw new Error('Поле «пользовательские аккорды» повреждено.');
  }

  const customChords: Record<string, ChordVoicings> = {};

  for (const [token, rawVoicings] of Object.entries(raw)) {
    if (parseChord(token) === null) {
      throw new Error(`Некорректное имя аккорда «${token}».`);
    }
    if (!isRecord(rawVoicings)) {
      throw new Error(`Аппликатуры аккорда «${token}» повреждены.`);
    }

    const voicings: ChordVoicings = {};
    let count = 0;
    for (const instrument of INSTRUMENTS) {
      const rawVoicing = rawVoicings[instrument];
      if (rawVoicing === undefined) {
        continue;
      }
      if (!isRecord(rawVoicing) || !Array.isArray(rawVoicing.notes)) {
        throw new Error(
          `Аппликатура аккорда «${token}» для инструмента «${instrument}» повреждена.`,
        );
      }

      const candidate = {
        notes: rawVoicing.notes,
      } as unknown as Voicing;
      const validationError = validateVoicing(instrument, candidate);
      if (validationError) {
        throw new Error(
          `Аппликатура аккорда «${token}»: ${validationError}`,
        );
      }

      const notes = rawVoicing.notes;
      if (instrument === 'guitar') {
        voicings.guitar = { notes: [...notes] } as FrettedVoicing;
      } else if (instrument === 'ukulele') {
        voicings.ukulele = { notes: [...notes] } as FrettedVoicing;
      } else {
        voicings.piano = { notes: [...notes] } as PianoVoicing;
      }
      count += 1;
    }

    if (count === 0) {
      throw new Error(`У аккорда «${token}» нет ни одной аппликатуры.`);
    }
    customChords[token] = voicings;
  }

  return customChords;
}

function parseTimeSignature(raw: unknown): TimeSignature {
  if (
    !isRecord(raw) ||
    typeof raw.numerator !== 'number' ||
    typeof raw.denominator !== 'number'
  ) {
    throw new Error('Поле «музыкальный размер» повреждено.');
  }
  return {
    numerator: raw.numerator,
    denominator: raw.denominator as TimeSignature['denominator'],
  };
}

function parseSongTransfer(raw: unknown): SongTransfer {
  if (!isRecord(raw)) {
    throw new Error('Данные песни повреждены.');
  }

  const id = requiredString(raw, 'id', 'идентификатор песни');
  const title = requiredString(raw, 'title', 'название песни');
  const artist = optionalString(raw, 'artist', 'исполнитель');
  const description = optionalString(raw, 'description', 'описание');
  const originalKey = optionalString(raw, 'originalKey', 'исходная тональность');

  if (raw.tempoBpm !== undefined && typeof raw.tempoBpm !== 'number') {
    throw new Error('Поле «темп» должно быть числом.');
  }
  const tempoBpm = raw.tempoBpm as number | undefined;
  const timeSignature =
    raw.timeSignature === undefined
      ? undefined
      : parseTimeSignature(raw.timeSignature);

  if (!Array.isArray(raw.sections)) {
    throw new Error('Поле «секции» должно быть массивом.');
  }
  const sections = raw.sections.map(parseSection);
  const sectionIds = new Set<string>();
  for (const section of sections) {
    if (sectionIds.has(section.id)) {
      throw new Error('В песне повторяются идентификаторы секций.');
    }
    sectionIds.add(section.id);
  }

  const customChords = parseCustomChords(raw.customChords);
  const transfer: SongTransfer = {
    id,
    title,
    sections,
    customChords,
  };
  if (artist !== undefined) {
    transfer.artist = artist;
  }
  if (description !== undefined) {
    transfer.description = description;
  }
  if (tempoBpm !== undefined) {
    transfer.tempoBpm = tempoBpm;
  }
  if (timeSignature !== undefined) {
    transfer.timeSignature = timeSignature;
  }
  if (originalKey !== undefined) {
    transfer.originalKey = originalKey;
  }

  const errors = validateSongMetadata(transfer);
  const error = Object.values(errors).find(Boolean);
  if (error) {
    throw new Error(`Песня «${title}»: ${error}.`);
  }

  return transfer;
}

function parsePlaylistTransfer(
  raw: unknown,
  index: number,
  songIdsInFile: ReadonlySet<string>,
): PlaylistTransfer {
  if (!isRecord(raw)) {
    throw new Error(`Плейлист ${index + 1} повреждён.`);
  }

  const name = requiredString(raw, 'name', 'название плейлиста').trim();
  if (!Array.isArray(raw.songIds)) {
    throw new Error(`Поле «песни плейлиста» у «${name}» должно быть массивом.`);
  }

  const songIds: string[] = [];
  for (const songId of raw.songIds) {
    if (typeof songId !== 'string' || songId.trim() === '') {
      throw new Error(`Плейлист «${name}» содержит некорректную ссылку на песню.`);
    }
    if (!songIdsInFile.has(songId)) {
      throw new Error(
        `Плейлист «${name}» ссылается на отсутствующую в файле песню.`,
      );
    }
    if (songIds.includes(songId)) {
      throw new Error(`Плейлист «${name}» содержит повторяющуюся песню.`);
    }
    songIds.push(songId);
  }

  return { name, songIds };
}

function checkVersion(record: JsonRecord): void {
  const version = record.version;
  if (
    typeof version !== 'number' ||
    !Number.isInteger(version) ||
    version < 1
  ) {
    throw new Error('Некорректная версия формата файла.');
  }
  if (version > TRANSFER_VERSION) {
    throw new Error(
      'Файл создан более новой версией приложения и не поддерживается.',
    );
  }
  if (version !== TRANSFER_VERSION) {
    throw new Error('Неподдерживаемая версия формата файла.');
  }
}

function parseLibraryTransfer(record: JsonRecord): ParsedTransfer {
  if (!Array.isArray(record.songs)) {
    throw new Error('Поле «песни» должно быть массивом.');
  }
  const songs = record.songs.map(parseSongTransfer);
  const songIds = new Set<string>();
  for (const song of songs) {
    if (songIds.has(song.id)) {
      throw new Error('В файле библиотеки повторяются идентификаторы песен.');
    }
    songIds.add(song.id);
  }

  if (!Array.isArray(record.playlists)) {
    throw new Error('Поле «плейлисты» должно быть массивом.');
  }
  const playlists = record.playlists.map((playlist, index) =>
    parsePlaylistTransfer(playlist, index, songIds),
  );

  return { kind: 'library', songs, playlists };
}

export function parseTransferValue(value: unknown): ParsedTransfer {
  if (!isRecord(value)) {
    throw new Error('Файл должен содержать JSON-объект.');
  }

  if (value.format === SONG_TRANSFER_FORMAT) {
    checkVersion(value);
    return {
      kind: 'song',
      songs: [parseSongTransfer(value.song)],
      playlists: [],
    };
  }
  if (value.format === LIBRARY_TRANSFER_FORMAT) {
    checkVersion(value);
    return parseLibraryTransfer(value);
  }

  throw new Error(
    'Неизвестный формат файла. Ожидается экспорт песни или библиотеки.',
  );
}

export function parseTransferText(text: string): ParsedTransfer {
  let value: unknown;
  try {
    value = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    throw new Error('Файл не является корректным JSON.');
  }
  return parseTransferValue(value);
}

export function planTransferImport(
  parsed: ParsedTransfer,
  existingSongs: readonly Song[],
  nextId: () => string = createId,
): PlannedTransferImport {
  const existingIdentities = new Set(existingSongs.map(songIdentity));
  const songIdMap = new Map<string, string>();
  let copyCount = 0;

  const songs = parsed.songs.map((transfer) => {
    const newId = nextId();
    songIdMap.set(transfer.id, newId);
    if (existingIdentities.has(songIdentity(transfer))) {
      copyCount += 1;
    }

    const song: Song = {
      ...transfer,
      id: newId,
      settings: createDefaultSettings(),
    };
    return song;
  });

  const playlists = parsed.playlists.map((playlist) => ({
    id: nextId(),
    name: playlist.name,
    songIds: playlist.songIds.map((oldSongId) => {
      const mapped = songIdMap.get(oldSongId);
      if (!mapped) {
        throw new Error(
          `Плейлист «${playlist.name}» ссылается на отсутствующую песню.`,
        );
      }
      return mapped;
    }),
    currentIndex: 0,
  }));

  return {
    songs,
    playlists,
    result: {
      format: parsed.kind,
      songCount: songs.length,
      playlistCount: playlists.length,
      copyCount,
    },
  };
}
