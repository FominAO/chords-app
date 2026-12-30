import { chordLabel, transposeChordToken } from './chords';
import { parseMarkup } from './markup';

export interface ChordPanelViewItem {
  sourceToken: string;
  label: string;
  soundingToken: string;
}

export function collectUniqueChords(bodies: readonly string[]): string[] {
  const seen = new Set<string>();
  const chords: string[] = [];

  for (const body of bodies) {
    for (const line of parseMarkup(body)) {
      for (const token of line) {
        if (token.kind !== 'chord' || seen.has(token.token)) {
          continue;
        }
        seen.add(token.token);
        chords.push(token.token);
      }
    }
  }

  return chords;
}

export function buildViewChordItems(
  tokens: readonly string[],
  transpose: number,
  originalKey?: string,
): ChordPanelViewItem[] {
  const seenLabels = new Set<string>();
  const items: ChordPanelViewItem[] = [];

  for (const sourceToken of tokens) {
    const label = chordLabel(sourceToken, transpose, originalKey);
    if (seenLabels.has(label)) {
      continue;
    }
    seenLabels.add(label);
    items.push({
      sourceToken,
      label,
      soundingToken: transposeChordToken(
        sourceToken,
        transpose,
        originalKey,
      ),
    });
  }

  return items;
}
