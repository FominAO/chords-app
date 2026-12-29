import {
  createFretboardLayout,
  INSTRUMENT_LABELS,
} from '../domain/chordLibrary';
import type { Fret } from '../domain/types';

interface FretDiagramProps {
  notes: readonly Fret[];
  instrument: 'guitar' | 'ukulele';
  label: string;
}
export function FretDiagram({
  notes,
  instrument,
  label,
}: FretDiagramProps) {
  const layout = createFretboardLayout(notes);
  const stringCount = layout.strings.length;
  if (stringCount === 0) {
    return null;
  }

  const width = stringCount === 6 ? 224 : 196;
  const left = 32;
  const right = 16;
  const top = 46;
  const fretHeight = 30;
  const bottom = top + layout.fretCount * fretHeight;
  const height = bottom + 20;
  const stringGap = (width - left - right) / Math.max(stringCount - 1, 1);
  const stringX = (index: number) => left + index * stringGap;
  const markerY = top - 20;
  const fretLines = Array.from(
    { length: layout.fretCount + 1 },
    (_, index) => top + index * fretHeight,
  );
  const stringDescription = notes.map((note) => String(note)).join(' ');
  const title =
    `${label}: ${INSTRUMENT_LABELS[instrument]}, струны ${stringDescription}. ` +
    `Позиция: лады ${layout.startFret}–${layout.startFret + layout.fretCount - 1}.`;

  return (
    <svg
      class="fret-diagram"
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={title}
    >
      <title>{title}</title>

      {fretLines.map((y, index) => (
        <line
          key={`fret-${index}`}
          class={
            index === 0 && layout.startFret === 1
              ? 'diagram-fret diagram-nut'
              : 'diagram-fret'
          }
          x1={stringX(0)}
          x2={stringX(stringCount - 1)}
          y1={y}
          y2={y}
        />
      ))}

      {layout.strings.map((string, index) => {
        const x = stringX(index);
        return (
          <g key={`string-${index}`}>
            <line
              class="diagram-string"
              x1={x}
              x2={x}
              y1={top}
              y2={bottom}
            />

            {string.state === 'open' && (
              <circle class="diagram-open" cx={x} cy={markerY} r={6} />
            )}

            {string.state === 'muted' && (
              <path
                class="diagram-muted-mark"
                d={`M ${x - 5} ${markerY - 5} L ${x + 5} ${markerY + 5} ` +
                  `M ${x + 5} ${markerY - 5} L ${x - 5} ${markerY + 5}`}
              />
            )}

            {string.state === 'fretted' && string.fret !== undefined && (
              <circle
                class="diagram-dot"
                cx={x}
                cy={
                  top +
                  (string.fret - layout.startFret + 0.5) * fretHeight
                }
                r={8}
              />
            )}
          </g>
        );
      })}

      {layout.startFret > 1 && (
        <text
          class="diagram-caption"
          x={width / 2}
          y={height - 2}
          textAnchor="middle"
        >
          лады {layout.startFret}–{layout.startFret + layout.fretCount - 1}
        </text>
      )}
    </svg>
  );
}
