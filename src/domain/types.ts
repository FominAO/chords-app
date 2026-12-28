export type Instrument = 'guitar' | 'ukulele' | 'piano';

export type SectionType =
  | 'intro'
  | 'verse'
  | 'chorus'
  | 'bridge'
  | 'solo'
  | 'other';

export type Fret = number | 'x';

export interface FrettedVoicing {
  notes: Fret[];
}

export interface PianoVoicing {
  notes: number[];
}

export interface ChordVoicings {
  guitar?: FrettedVoicing;
  ukulele?: FrettedVoicing;
  piano?: PianoVoicing;
}

export interface TimeSignature {
  numerator: number;
  denominator: 2 | 4 | 8 | 16;
}

export interface Section {
  id: string;
  type: SectionType;
  title?: string;
  note?: string;
  body: string;
}

export interface SongSettings {
  transpose: number;
  fontSize: number;
  collapsedSectionIds: string[];
}

export interface Song {
  id: string;
  title: string;
  artist?: string;
  description?: string;
  tempoBpm?: number;
  timeSignature?: TimeSignature;
  originalKey?: string;
  sections: Section[];
  customChords: Record<string, ChordVoicings>;
  settings: SongSettings;
}

export interface Playlist {
  id: string;
  name: string;
  songIds: string[];
  currentIndex: number;
}

export interface GlobalSettings {
  instrument: Instrument;
}

