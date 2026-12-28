import { useMemo } from 'preact/hooks';
import { chordLabel } from '../domain/chords';
import type { MarkerColor } from '../domain/markup';
import { buildSheetLayout } from '../domain/sheetLayout';

interface SongSheetProps {
  body: string;
  transpose: number;
  originalKey?: string;
  fontSize: number;
  label?: string;
}

function markerClass(color: MarkerColor | null): string | undefined {
  return color ? `marker marker-${color}` : undefined;
}

export function SongSheet({
  body,
  transpose,
  originalKey,
  fontSize,
  label = 'Текст песни с аккордами',
}: SongSheetProps) {
  const lines = useMemo(() => buildSheetLayout(body), [body]);

  return (
    <div class="sheet-box" style={{ fontSize: `${fontSize}px` }}>
      <div
        class="sheet-scroll"
        role="region"
        aria-label={label}
        tabIndex={0}
      >
        <div class="sheet-layout">
          {lines.map((line, lineIndex) => {
            if (line.length === 0) {
              return (
                <div
                  class="sheet-line sheet-line--empty"
                  aria-hidden="true"
                  key={lineIndex}
                />
              );
            }

            return (
              <div class="sheet-line" key={lineIndex}>
                {line.map((cell, cellIndex) => (
                  <span
                    class={
                      cell.text.length === 0
                        ? 'sheet-cell sheet-cell--chord-only'
                        : 'sheet-cell'
                    }
                    key={cellIndex}
                  >
                    <span
                      class={
                        cell.chord
                          ? `sheet-chord ${markerClass(cell.chord.color) ?? ''}`.trim()
                          : 'sheet-chord'
                      }
                    >
                      {cell.chord
                        ? chordLabel(cell.chord.token, transpose, originalKey)
                        : '\u00a0'}
                    </span>
                    <span class="sheet-text">
                      {cell.text.length === 0
                        ? '\u00a0'
                        : cell.text.map((piece, pieceIndex) => (
                            <span
                              class={markerClass(piece.color)}
                              key={pieceIndex}
                            >
                              {piece.text}
                            </span>
                          ))}
                    </span>
                  </span>
                ))}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
