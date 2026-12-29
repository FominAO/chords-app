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
  onChordClick?: (token: string) => void;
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
  onChordClick,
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
                {line.map((cell, cellIndex) => {
                  const chord = cell.chord;
                  const chordClass = chord
                    ? `sheet-chord ${markerClass(chord.color) ?? ''}`.trim()
                    : 'sheet-chord';
                  const chordText = chord
                    ? chordLabel(chord.token, transpose, originalKey)
                    : '\u00a0';

                  return (
                    <span
                      class={
                        cell.text.length === 0
                          ? 'sheet-cell sheet-cell--chord-only'
                          : 'sheet-cell'
                      }
                      key={cellIndex}
                    >
                      {chord && onChordClick ? (
                        <button
                          class={`${chordClass} sheet-chord-button`}
                          type="button"
                          aria-label={`Открыть аккорд ${chordText}`}
                          onClick={() => onChordClick(chord.token)}
                        >
                          {chordText}
                        </button>
                      ) : (
                        <span class={chordClass}>{chordText}</span>
                      )}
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
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
