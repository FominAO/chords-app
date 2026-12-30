import type { MarkerColor } from '../domain/markup';

export interface MarkupEdit {
  value: string;
  selectionStart: number;
  selectionEnd: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function normalizeSelection(
  value: string,
  start: number,
  end: number,
): [number, number] {
  const min = clamp(Math.min(start, end), 0, value.length);
  const max = clamp(Math.max(start, end), 0, value.length);
  return [min, max];
}

export function wrapSelectionAsChord(
  value: string,
  start: number,
  end: number,
): MarkupEdit {
  const [from, to] = normalizeSelection(value, start, end);
  const selected = value.slice(from, to);

  if (selected.includes('\n')) {
    return { value, selectionStart: from, selectionEnd: to };
  }

  if (
    selected.length > 0 &&
    selected.startsWith('[') &&
    selected.endsWith(']')
  ) {
    return { value, selectionStart: from, selectionEnd: to };
  }

  const inserted = selected.length === 0 ? '[]' : `[${selected}]`;
  const nextValue = `${value.slice(0, from)}${inserted}${value.slice(to)}`;
  const caret =
    selected.length === 0 ? from + 1 : from + inserted.length;

  return {
    value: nextValue,
    selectionStart: caret,
    selectionEnd: caret,
  };
}

export function wrapSelectionWithColor(
  value: string,
  start: number,
  end: number,
  color: MarkerColor,
): MarkupEdit {
  const [from, to] = normalizeSelection(value, start, end);
  const open = `{c:${color}}`;
  const close = '{/c}';

  if (from === to) {
    const nextValue = `${value.slice(0, from)}${open}${close}${value.slice(to)}`;
    const caret = from + open.length;
    return {
      value: nextValue,
      selectionStart: caret,
      selectionEnd: caret,
    };
  }

  const selected = value.slice(from, to);
  const wrapped = selected
    .split('\n')
    .map((line) => (line.length > 0 ? `${open}${line}${close}` : line))
    .join('\n');
  const nextValue = `${value.slice(0, from)}${wrapped}${value.slice(to)}`;

  return {
    value: nextValue,
    selectionStart: from,
    selectionEnd: from + wrapped.length,
  };
}

export function insertChordAtSelection(
  value: string,
  start: number,
  end: number,
  chord: string,
): MarkupEdit {
  const [from, to] = normalizeSelection(value, start, end);
  const token = chord.trim();
  if (!token) {
    return { value, selectionStart: from, selectionEnd: to };
  }

  const inserted = `[${token}]`;
  const nextValue = `${value.slice(0, from)}${inserted}${value.slice(to)}`;
  const caret = from + inserted.length;

  return {
    value: nextValue,
    selectionStart: caret,
    selectionEnd: caret,
  };
}
