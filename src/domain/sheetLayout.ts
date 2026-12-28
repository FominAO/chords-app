import { parseMarkup } from './markup';
import type { ChordToken, InlineToken, MarkerColor, TextToken } from './markup';

export interface ChordPiece {
  token: string;
  color: MarkerColor | null;
}

export interface TextPiece {
  text: string;
  color: MarkerColor | null;
}

export interface LineCell {
  chord: ChordPiece | null;
  text: TextPiece[];
}

function describeChord(token: ChordToken): ChordPiece {
  return { token: token.token, color: token.color };
}

function describeText(token: TextToken): TextPiece {
  return { text: token.text, color: token.color };
}

export function buildSheetLine(tokens: readonly InlineToken[]): LineCell[] {
  const cells: LineCell[] = [];
  let current: LineCell | null = null;

  for (const token of tokens) {
    if (token.kind === 'text') {
      if (current === null) {
        current = { chord: null, text: [] };
        cells.push(current);
      }
      current.text.push(describeText(token));
      continue;
    }

    current = { chord: describeChord(token), text: [] };
    cells.push(current);
  }

  return cells;
}

export function buildSheetLines(
  lines: readonly (readonly InlineToken[])[],
): LineCell[][] {
  return lines.map(buildSheetLine);
}

export function buildSheetLayout(markup: string): LineCell[][] {
  return buildSheetLines(parseMarkup(markup));
}

