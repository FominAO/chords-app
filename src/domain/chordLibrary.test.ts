import { describe, expect, it } from 'vitest';
import { transposeChordToken } from './chords';
import {
  BUILTIN_QUALITIES,
  CHORD_INTERVALS,
  createFretboardLayout,
  getBuiltinVoicing,
  getVoicingMidiNotes,
  getVoicingNoteNames,
  keyboardRange,
  makeVariantToken,
  MAX_MIDI_NOTE,
  midiNoteName,
  nextVariantNumber,
  removeCustomVoicing,
  resolveChordVoicing,
  setCustomVoicing,
  validateVoicing,
  type BuiltinQuality,
  type CustomChordMap,
} from './chordLibrary';
import { BUILTIN_CHORDS } from './builtinVoicings';
import { mod12, spellPitchClass } from './keys';
import type {
  FrettedVoicing,
  Instrument,
  PianoVoicing,
} from './types';

const INSTRUMENTS: Instrument[] = ['guitar', 'ukulele', 'piano'];

const amShape: FrettedVoicing = { notes: [0, 1, 2, 2, 0, 'x'] };
const amAltShape: FrettedVoicing = { notes: ['x', 0, 2, 2, 1, 0] };
const bassShape: FrettedVoicing = { notes: [0, 2, 2, 2, 0, 'x'] };
const ukuleleShape: FrettedVoicing = { notes: [3, 0, 0, 0] };
const pianoShape: PianoVoicing = { notes: [57, 60, 64] };

function tokenFor(rootPc: number, quality: BuiltinQuality): string {
  return `${spellPitchClass(rootPc, false)}${quality}`;
}

function formulaPitchClasses(
  rootPc: number,
  quality: BuiltinQuality,
): Set<number> {
  return new Set(
    CHORD_INTERVALS[quality].map((interval) => mod12(rootPc + interval)),
  );
}

function requiredPitchClasses(
  rootPc: number,
  quality: BuiltinQuality,
  omitFifth: boolean,
): Set<number> {
  const required = formulaPitchClasses(rootPc, quality);
  if (omitFifth) {
    required.delete(mod12(rootPc + 7));
  }
  return required;
}

describe('встроенная библиотека аккордов', () => {
  it('покрывает все 12 тонов × 16 качеств × 3 инструмента', () => {
    expect(BUILTIN_QUALITIES).toHaveLength(16);
    for (const instrument of INSTRUMENTS) {
      expect(Object.keys(BUILTIN_CHORDS[instrument])).toHaveLength(192);
    }

    for (const instrument of INSTRUMENTS) {
      for (let rootPc = 0; rootPc < 12; rootPc += 1) {
        for (const quality of BUILTIN_QUALITIES) {
          const token = tokenFor(rootPc, quality);
          const resolved = resolveChordVoicing({}, token, instrument);

          expect(
            resolved.voicing,
            `${instrument}: ${token} должен иметь встроенную форму`,
          ).not.toBeNull();
          expect(resolved.origin).toBe('builtin');
          expect(resolved.isFallback).toBe(false);

          const voicing = resolved.voicing!;
          expect(validateVoicing(instrument, voicing)).toBeNull();
          const midiNotes = getVoicingMidiNotes(voicing, instrument);
          const actualPitchClasses = new Set(midiNotes.map(mod12));
          const formula = formulaPitchClasses(rootPc, quality);

          for (const pitchClass of actualPitchClasses) {
            if (!formula.has(pitchClass)) {
              throw new Error(
                `${instrument} ${token} (${JSON.stringify(voicing)}): ` +
                  `нота с классом ${pitchClass} не входит в формулу`,
              );
            }
          }

          const omitFifth = instrument === 'ukulele' && quality === '9';
          for (const pitchClass of requiredPitchClasses(
            rootPc,
            quality,
            quality !== '5',
          )) {
            expect(actualPitchClasses.has(pitchClass)).toBe(true);
          }

          if (omitFifth) {
            expect(actualPitchClasses.has(mod12(rootPc + 7))).toBe(false);
          }

          if (instrument !== 'piano') {
            const positiveFrets = (
              (voicing as FrettedVoicing).notes.filter(
                (note) => typeof note === 'number' && note > 0,
              ) as number[]
            );
            if (positiveFrets.length > 0) {
              expect(
                Math.max(...positiveFrets) - Math.min(...positiveFrets),
              ).toBeLessThanOrEqual(4);
            }
          }
        }
      }
    }
  });

  it('сохраняет привычные формы распространённых гитарных аккордов', () => {
    expect(BUILTIN_CHORDS.guitar['0|']).toEqual([0, 1, 0, 2, 3, 'x']);
    expect(BUILTIN_CHORDS.guitar['5|']).toEqual([1, 1, 2, 3, 3, 1]);
    expect(BUILTIN_CHORDS.guitar['7|']).toEqual([3, 0, 0, 0, 2, 3]);
    expect(BUILTIN_CHORDS.guitar['11|m']).toEqual([2, 3, 4, 4, 2, 'x']);
    expect(BUILTIN_CHORDS.guitar['0|7']).toEqual([0, 1, 3, 2, 3, 'x']);
  });
});

describe('поиск аппликатур', () => {
  it('находит встроенные аккорды при энгармонической записи', () => {
    const sharp = resolveChordVoicing({}, 'C#m7', 'guitar');
    const flat = resolveChordVoicing({}, 'Dbm7', 'guitar');

    expect(sharp.origin).toBe('builtin');
    expect(flat.origin).toBe('builtin');
    expect(sharp.voicing).toEqual(flat.voicing);
    expect(getBuiltinVoicing({ rootPc: 1, quality: 'm7' }, 'guitar')).toEqual(
      sharp.voicing,
    );
  });

  it('учитывает пользовательские базовые формы и варианты отдельно для инструментов', () => {
    const custom: CustomChordMap = {
      Am: { guitar: amShape },
      Am_1: { guitar: amAltShape },
    };

    const customBase = resolveChordVoicing(custom, 'Am', 'guitar');
    expect(customBase.origin).toBe('custom');
    expect(customBase.voicing).toEqual(amShape);

    const builtinBase = resolveChordVoicing(custom, 'Am', 'piano');
    expect(builtinBase.origin).toBe('builtin');
    expect(builtinBase.isFallback).toBe(false);

    const customVariant = resolveChordVoicing(custom, 'Am_1', 'guitar');
    expect(customVariant.origin).toBe('custom');
    expect(customVariant.isFallback).toBe(false);
    expect(customVariant.customKey).toBe('Am_1');
    expect(customVariant.voicing).toEqual(amAltShape);
  });

  it('считает энгармонические написания одним аккордом и для пользовательских форм', () => {
    const custom: CustomChordMap = {
      Db: { guitar: amShape },
      'A#m_1': { piano: pianoShape },
    };

    expect(resolveChordVoicing(custom, 'C#', 'guitar').origin).toBe('custom');
    expect(resolveChordVoicing(custom, 'C#', 'guitar').voicing).toEqual(
      amShape,
    );
    expect(resolveChordVoicing(custom, 'Bbm_1', 'piano').origin).toBe(
      'custom',
    );
    expect(resolveChordVoicing(custom, 'Bbm_1', 'piano').isFallback).toBe(
      false,
    );
  });

  it('показывает базу с признаком fallback, если вариант не задан', () => {
    const custom: CustomChordMap = {
      Am: { guitar: amShape },
    };

    const fallbackBuiltin = resolveChordVoicing({}, 'Am_1', 'guitar');
    expect(fallbackBuiltin.origin).toBe('builtin');
    expect(fallbackBuiltin.isFallback).toBe(true);
    expect(fallbackBuiltin.requestedVariant).toBe(1);
    expect(fallbackBuiltin.voicing).toEqual(
      resolveChordVoicing({}, 'Am', 'guitar').voicing,
    );

    const fallbackCustom = resolveChordVoicing(custom, 'Am_1', 'guitar');
    expect(fallbackCustom.origin).toBe('custom');
    expect(fallbackCustom.isFallback).toBe(true);
    expect(fallbackCustom.voicing).toEqual(amShape);
  });

  it('не подменяет слэш-аккорд корневым и сообщает об отсутствии формы', () => {
    const customRoot: CustomChordMap = {
      C: { guitar: bassShape },
    };

    expect(resolveChordVoicing(customRoot, 'C/G', 'guitar').voicing).toBeNull();

    const customSlash: CustomChordMap = {
      'C/G': { guitar: amAltShape },
    };
    expect(resolveChordVoicing(customSlash, 'C/G', 'guitar').origin).toBe(
      'custom',
    );
    expect(resolveChordVoicing({}, 'Cadd11', 'guitar').voicing).toBeNull();
  });
});

describe('пользовательские аккорды', () => {
  it('проверяет формат аппликатур', () => {
    expect(validateVoicing('guitar', amShape)).toBeNull();
    expect(validateVoicing('ukulele', ukuleleShape)).toBeNull();
    expect(validateVoicing('piano', pianoShape)).toBeNull();

    expect(
      validateVoicing('guitar', { notes: ['x', 'x', 'x', 'x', 'x', 'x'] }),
    ).toMatch(/звучащая струна/);
    expect(
      validateVoicing('ukulele', { notes: [0, 0, 0, 0, 0] }),
    ).toMatch(/нужно 4/);
    expect(
      validateVoicing('guitar', { notes: [0, 2, 2, 1, 0, 25] }),
    ).toMatch(/от 0 до 24/);
    expect(
      validateVoicing('piano', { notes: [] }),
    ).toMatch(/хотя бы одну ноту/);
    expect(
      validateVoicing('piano', { notes: [60, 128] }),
    ).toMatch(/от 0 до 127/);
  });

  it('добавляет, обновляет и удаляет формы, не затрагивая другие инструменты', () => {
    const original: CustomChordMap = {};
    const withBase = setCustomVoicing(original, 'Am', 'guitar', amShape);
    expect(original).toEqual({});
    expect(withBase.Am.guitar?.notes).toEqual(amShape.notes);

    const replaced = setCustomVoicing(withBase, 'Am', 'guitar', bassShape);
    expect(Object.keys(replaced)).toEqual(['Am']);
    expect(replaced.Am.guitar?.notes).toEqual(bassShape.notes);

    const withVariant = setCustomVoicing(
      replaced,
      'Am_1',
      'piano',
      pianoShape,
    );
    expect(Object.keys(withVariant).sort()).toEqual(['Am', 'Am_1']);

    const withBothInstruments = setCustomVoicing(
      withVariant,
      'Am_1',
      'guitar',
      amAltShape,
    );
    expect(withBothInstruments.Am_1.piano?.notes).toEqual(pianoShape.notes);
    expect(withBothInstruments.Am_1.guitar?.notes).toEqual(amAltShape.notes);

    const withoutGuitar = removeCustomVoicing(
      withBothInstruments,
      'Am_1',
      'guitar',
    );
    expect(withoutGuitar.Am_1.guitar).toBeUndefined();
    expect(withoutGuitar.Am_1.piano?.notes).toEqual(pianoShape.notes);

    const withoutVariant = removeCustomVoicing(
      withoutGuitar,
      'Am_1',
      'piano',
    );
    expect(withoutVariant.Am_1).toBeUndefined();
    expect(withoutVariant.Am.guitar?.notes).toEqual(bassShape.notes);
  });

  it('переназначает совпадающий по звучанию аккорд и обновляет существующую запись', () => {
    const withAlias = setCustomVoicing({}, 'A#m_1', 'guitar', amAltShape);
    const withPiano = setCustomVoicing(
      withAlias,
      'Bbm_1',
      'piano',
      pianoShape,
    );

    expect(Object.keys(withPiano)).toEqual(['A#m_1']);
    expect(withPiano['A#m_1'].guitar?.notes).toEqual(amAltShape.notes);
    expect(withPiano['A#m_1'].piano?.notes).toEqual(pianoShape.notes);

    const removed = removeCustomVoicing(withPiano, 'Bbm_1', 'piano');
    expect(removed).toEqual(withAlias);
  });

  it('находит следующий свободный номер варианта и строит токен', () => {
    expect(nextVariantNumber({}, 'Am')).toBe(1);

    const first = setCustomVoicing({}, 'Am_1', 'guitar', amAltShape);
    expect(nextVariantNumber(first, 'Am')).toBe(2);
    expect(nextVariantNumber(first, 'C')).toBe(1);

    const second = setCustomVoicing(first, 'Am_2', 'piano', pianoShape);
    expect(nextVariantNumber(second, 'Am')).toBe(3);

    const alias = setCustomVoicing({}, 'A#m_1', 'guitar', amAltShape);
    expect(nextVariantNumber(alias, 'Bbm')).toBe(2);

    expect(makeVariantToken('Am', 2)).toBe('Am_2');
    expect(makeVariantToken('C/G', 1)).toBe('C/G_1');
    expect(makeVariantToken('Am_4', 5)).toBe('Am_5');
  });

  it('не принимает некорректные имена и аппликатуры', () => {
    expect(() => setCustomVoicing({}, 'H', 'guitar', amShape)).toThrow();
    expect(() =>
      setCustomVoicing(
        {},
        'Am',
        'guitar',
        { notes: ['x', 'x', 'x', 'x', 'x', 'x'] },
      ),
    ).toThrow();
  });
});

describe('ноты и геометрия', () => {
  it('извлекает ноты из строя и раскладывает маркеры струн', () => {
    expect(getVoicingMidiNotes(amShape, 'guitar').sort((a, b) => a - b)).toEqual(
      [45, 52, 57, 60, 64],
    );
    expect(getVoicingMidiNotes(amShape, 'guitar')).toHaveLength(5);
    expect(getVoicingNoteNames(amShape, 'guitar', 9)).toEqual([
      'A',
      'C',
      'E',
    ]);

    expect(getVoicingMidiNotes(ukuleleShape, 'ukulele').sort((a, b) => a - b)).toEqual(
      [60, 64, 67, 72],
    );
    expect(getVoicingNoteNames(ukuleleShape, 'ukulele', 0)).toEqual([
      'C',
      'E',
      'G',
    ]);
    expect(midiNoteName(60)).toBe('C4');
    expect(midiNoteName(61, true)).toBe('Db4');

    const layout = createFretboardLayout(amShape.notes);
    expect(layout.startFret).toBe(1);
    expect(layout.fretCount).toBe(5);
    expect(layout.strings.map((item) => item.state)).toEqual([
      'muted',
      'open',
      'fretted',
      'fretted',
      'fretted',
      'open',
    ]);
    expect(layout.strings[2].fret).toBe(2);
    expect(layout.strings[0].fret).toBeUndefined();
    expect(layout.strings[1].fret).toBeUndefined();
  });

  it('подбирает окно грифа для высоких и широких позиций и диапазон клавиатуры', () => {
    const high = createFretboardLayout(['x', 9, 11, 11, 10, 9]);
    expect(high.startFret).toBe(8);
    expect(high.fretCount).toBe(5);

    const wide = createFretboardLayout([1, 7, 0, 0, 0, 0]);
    expect(wide.startFret).toBe(1);
    expect(wide.fretCount).toBe(7);

    expect(keyboardRange([])).toEqual({ startMidi: 48, endMidi: 83 });
    expect(keyboardRange([36, 96])).toEqual({ startMidi: 36, endMidi: 107 });
    expect(keyboardRange([0, MAX_MIDI_NOTE])).toEqual({
      startMidi: 0,
      endMidi: MAX_MIDI_NOTE,
    });
  });
});

describe('транспонирование и пользовательские формы', () => {
  it('ищет и сохраняет форму по звучащему имени аккорда', () => {
    const sourceToken = 'Am_1';
    const soundingToken = transposeChordToken(sourceToken, 3);
    expect(soundingToken).toBe('Cm_1');

    const withOriginal = setCustomVoicing({}, sourceToken, 'guitar', amShape);

    const fallback = resolveChordVoicing(
      withOriginal,
      soundingToken,
      'guitar',
    );
    expect(fallback.origin).toBe('builtin');
    expect(fallback.isFallback).toBe(true);
    expect(fallback.requestedVariant).toBe(1);

    const withSounding = setCustomVoicing(
      withOriginal,
      soundingToken,
      'guitar',
      amAltShape,
    );
    const resolved = resolveChordVoicing(withSounding, soundingToken, 'guitar');
    expect(resolved.origin).toBe('custom');
    expect(resolved.isFallback).toBe(false);
    expect(resolved.voicing).toEqual(amAltShape);
    expect(withSounding.Am_1.guitar?.notes).toEqual(amShape.notes);
  });

  it('не переносит пользовательскую форму на слэш-аккорд после транспонирования', () => {
    const withSlash = setCustomVoicing({}, 'C/G', 'guitar', amAltShape);
    const sounding = transposeChordToken('C/G', 2);
    expect(sounding).toBe('D/A');
    expect(resolveChordVoicing(withSlash, sounding, 'guitar').voicing).toBeNull();
  });
});
