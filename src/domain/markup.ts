import { parseChord } from './chords';

export const MARKER_COLORS = [
  'yellow',
  'green',
  'blue',
  'pink',
  'purple',
  'gray',
] as const;

export type MarkerColor = (typeof MARKER_COLORS)[number];

export const MARKER_COLOR_LABELS: Record<MarkerColor, string> = {
  yellow: 'Жёлтый',
  green: 'Зелёный',
  blue: 'Голубой',
  pink: 'Розовый',
  purple: 'Сиреневый',
  gray: 'Серый',
};

export interface TextToken {
  kind: 'text';
  text: string;
  color: MarkerColor | null;
}

export interface ChordToken {
  kind: 'chord';
  token: string;
  color: MarkerColor | null;
}

export type InlineToken = TextToken | ChordToken;

export function isMarkerColor(value: string): value is MarkerColor {
  return (MARKER_COLORS as readonly string[]).includes(value);
}

function parseLine(line: string): InlineToken[] {
  const tokens: InlineToken[] = [];
  let text = '';
  let color: MarkerColor | null = null;
  let index = 0;

  const flushText = () => {
    if (text) {
      tokens.push({ kind: 'text', text, color });
      text = '';
    }
  };

  while (index < line.length) {
    const char = line[index];

    if (char === '[') {
      const close = line.indexOf(']', index + 1);
      if (close === -1) {
        text += char;
        index += 1;
        continue;
      }

      const chordSource = line.slice(index + 1, close).trim();
      if (parseChord(chordSource)) {
        flushText();
        tokens.push({ kind: 'chord', token: chordSource, color });
      } else {
        text += line.slice(index, close + 1);
      }
      index = close + 1;
      continue;
    }

    if (char === '{') {
      const close = line.indexOf('}', index + 1);
      if (close === -1) {
        text += char;
        index += 1;
        continue;
      }

      const content = line.slice(index + 1, close);
      if (content === '/c' && color !== null) {
        flushText();
        color = null;
        index = close + 1;
        continue;
      }

      if (content.startsWith('c:') && color === null) {
        const colorName = content.slice(2).trim();
        if (isMarkerColor(colorName)) {
          flushText();
          color = colorName;
          index = close + 1;
          continue;
        }
      }

      text += line.slice(index, close + 1);
      index = close + 1;
      continue;
    }

    text += char;
    index += 1;
  }

  flushText();
  return tokens;
}

export function parseMarkup(markup: string): InlineToken[][] {
  return markup
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map(parseLine);
}

