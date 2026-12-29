// Generates src/domain/builtinVoicings.ts.
// Run with: node scripts/generate-builtin-voicings.mjs
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const QUALITIES = {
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

const TUNINGS = {
  // Stored order is the first string to the last string (high to low for guitar).
  guitar: [64, 59, 55, 50, 45, 40],
  ukulele: [69, 64, 60, 67],
};

// Hand-curated corrections override algorithmic results where needed.
// Keys are "<rootPc>|<quality>".
const OVERRIDES = {
  guitar: {
    '0|': [0, 1, 0, 2, 3, 'x'], // C: x32010
    '2|': [2, 3, 2, 0, 'x', 'x'], // D: xx0232
    '4|': [0, 0, 1, 2, 2, 0], // E: 022100
    '5|': [1, 1, 2, 3, 3, 1], // F: 133211
    '7|': [3, 0, 0, 0, 2, 3], // G: 320003
    '9|': [0, 2, 2, 2, 0, 'x'], // A: x02220
    '11|': [2, 4, 4, 4, 2, 'x'], // B: x24442
    '2|m': [1, 3, 2, 0, 'x', 'x'], // Dm: xx0231
    '4|m': [0, 0, 0, 2, 2, 0], // Em: 022000
    '6|m': [2, 2, 2, 4, 4, 2], // F#m: 244222
    '9|m': [0, 1, 2, 2, 0, 'x'], // Am: x02210
    '10|': [1, 3, 3, 3, 1, 'x'], // Bb: x13331
    '11|m': [2, 3, 4, 4, 2, 'x'], // Bm: x24432
    '0|7': [0, 1, 3, 2, 3, 'x'], // C7: x32310
    '7|7': [1, 0, 0, 0, 2, 3], // G7: 320001
    '0|maj7': [0, 0, 0, 2, 3, 'x'], // Cmaj7: x32000
    '5|maj7': [0, 1, 2, 3, 3, 'x'], // Fmaj7: x33210
  },
  ukulele: {},
};

const ROOT_COUNT = 12;
const DEFAULT_WINDOW = 5;
const MAX_BASE_FRET = 12;
const PIANO_ROOT_MIDI = 48;

const pc = (value) => ((value % 12) + 12) % 12;

function score(notes) {
  let muted = 0;
  let sounding = 0;
  let maxFret = 0;
  let minPositive = Infinity;
  let openStrings = 0;

  for (let index = 0; index < notes.length; index += 1) {
    const fret = notes[index];
    if (fret === 'x') {
      muted += 1;
      continue;
    }
    sounding += 1;
    if (fret === 0) {
      openStrings += 1;
    } else {
      maxFret = Math.max(maxFret, fret);
      minPositive = Math.min(minPositive, fret);
    }
  }

  const span = Number.isFinite(minPositive) ? maxFret - minPositive : 0;
  return (
    muted * 24 +
    maxFret * 2.5 +
    span * 1.5 +
    openStrings +
    sounding * -0.4
  );
}

function findGuitarOrUkuleleVoicing(instrument, rootPc, quality, omitFifth) {
  const tuning = TUNINGS[instrument];
  const formulaPcs = new Set(QUALITIES[quality].map((interval) => pc(rootPc + interval)));
  const required = new Set(formulaPcs);
  if (omitFifth) {
    required.delete(pc(rootPc + 7));
  }
  const minimumSounding = Math.max(required.size, quality === '5' ? 2 : 1);

  for (let base = 0; base <= MAX_BASE_FRET; base += 1) {
    const optionsByString = tuning.map((openMidi) => {
      const options = [{ fret: 'x', notePc: null }];
      const firstFret = base === 0 ? 0 : base;
      const lastFret = firstFret + DEFAULT_WINDOW - 1;

      for (let fret = firstFret; fret <= lastFret; fret += 1) {
        if (fret > 24) {
          break;
        }
        options.push({ fret, notePc: pc(openMidi + fret) });
      }
      return options;
    });

    const current = Array(tuning.length).fill('x');
    let best = null;
    let bestScore = Infinity;

    const search = (stringIndex) => {
      if (stringIndex === tuning.length) {
        let sounding = 0;
        let lowestMidi = Infinity;
        let lowestPc = null;
        const seen = new Set();

        for (let index = 0; index < current.length; index += 1) {
          const fret = current[index];
          if (fret === 'x') {
            continue;
          }
          sounding += 1;
          const midi = tuning[index] + fret;
          const notePc = pc(midi);
          if (!formulaPcs.has(notePc)) {
            return;
          }
          seen.add(notePc);
          if (midi < lowestMidi) {
            lowestMidi = midi;
            lowestPc = notePc;
          }
        }

        if (sounding < minimumSounding) {
          return;
        }
        for (const requiredPc of required) {
          if (!seen.has(requiredPc)) {
            return;
          }
        }
        if (instrument === 'guitar' && lowestPc !== rootPc) {
          return;
        }

        const candidateScore = score(current);
        if (candidateScore < bestScore) {
          bestScore = candidateScore;
          best = [...current];
        }
        return;
      }

      for (const option of optionsByString[stringIndex]) {
        if (option.fret !== 'x' && !formulaPcs.has(option.notePc)) {
          continue;
        }
        current[stringIndex] = option.fret;
        search(stringIndex + 1);
      }
    };

    search(0);
    if (best) {
      return best;
    }
  }

  return null;
}

function getGuitarPowerChord(rootPc) {
  const eFret = pc(rootPc - 4);
  const aFret = pc(rootPc - 9);
  const eShape = ['x', 'x', 'x', eFret + 2, eFret + 2, eFret];
  const aShape = ['x', 'x', aFret + 2, aFret + 2, aFret, 'x'];
  const eMax = eFret === 0 ? 2 : eFret + 2;
  const aMax = aFret === 0 ? 2 : aFret + 2;
  return eMax <= aMax ? eShape : aShape;
}

function buildData() {
  const guitar = {};
  const ukulele = {};
  const piano = {};
  const failures = [];

  for (let rootPc = 0; rootPc < ROOT_COUNT; rootPc += 1) {
    for (const [quality, intervals] of Object.entries(QUALITIES)) {
      const key = `${rootPc}|${quality}`;
      const ukuleleOmitFifth = quality === '9';

      const guitarShape =
        OVERRIDES.guitar[key] ??
        (quality === '5'
          ? getGuitarPowerChord(rootPc)
          : findGuitarOrUkuleleVoicing('guitar', rootPc, quality, false));
      const ukuleleShape =
        OVERRIDES.ukulele[key] ??
        findGuitarOrUkuleleVoicing('ukulele', rootPc, quality, ukuleleOmitFifth);

      if (!guitarShape) {
        failures.push({ instrument: 'guitar', key });
      } else {
        guitar[key] = guitarShape;
      }

      if (!ukuleleShape) {
        failures.push({ instrument: 'ukulele', key });
      } else {
        ukulele[key] = ukuleleShape;
      }

      piano[key] = intervals.map((interval) => PIANO_ROOT_MIDI + rootPc + interval);
    }
  }

  return { guitar, ukulele, piano, failures };
}

function formatNotes(notes) {
  return `[${notes.map((note) => (note === 'x' ? "'x'" : String(note))).join(', ')}]`;
}

function generateSource(data) {
  const lines = [
    '// Generated by scripts/generate-builtin-voicings.mjs. Do not edit manually.',
    "import type { Fret } from './types';",
    '',
    'export const BUILTIN_CHORDS: {',
    '  guitar: Record<string, Fret[]>;',
    '  ukulele: Record<string, Fret[]>;',
    '  piano: Record<string, number[]>;',
    '} = {',
    '  guitar: {',
  ];

  for (const [key, notes] of Object.entries(data.guitar)) {
    lines.push(`    '${key}': ${formatNotes(notes)},`);
  }
  lines.push('  },', '  ukulele: {');
  for (const [key, notes] of Object.entries(data.ukulele)) {
    lines.push(`    '${key}': ${formatNotes(notes)},`);
  }
  lines.push('  },', '  piano: {');
  for (const [key, notes] of Object.entries(data.piano)) {
    lines.push(`    '${key}': [${notes.join(', ')}],`);
  }
  lines.push('  },', '};', '');
  return lines.join('\n');
}

const data = buildData();
if (data.failures.length > 0) {
  console.error('No voicings found:', JSON.stringify(data.failures, null, 2));
  process.exit(1);
}

const outputPath = fileURLToPath(
  new URL('../src/domain/builtinVoicings.ts', import.meta.url),
);
writeFileSync(outputPath, generateSource(data));
console.log(
  `Generated ${Object.keys(data.guitar).length} guitar, ` +
    `${Object.keys(data.ukulele).length} ukulele and ` +
    `${Object.keys(data.piano).length} piano chords.`,
);
