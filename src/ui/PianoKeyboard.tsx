import { keyboardRange, midiNoteName } from '../domain/chordLibrary';
import { mod12 } from '../domain/keys';

interface PianoKeyboardProps {
  notes: readonly number[];
  interactive?: boolean;
  preferFlats?: boolean;
  label?: string;
  onToggleNote?: (midi: number) => void;
}
interface PianoKeyInteraction {
  tabIndex?: number;
  role?: 'button';
  'aria-pressed'?: boolean;
  'aria-label'?: string;
  onClick?: () => void;
  onKeyDown?: (event: KeyboardEvent) => void;
}

const WHITE_PITCH_CLASSES = new Set([0, 2, 4, 5, 7, 9, 11]);
const BLACK_AFTER_WHITE = new Set([0, 2, 5, 7, 9]);
const KEY_WIDTH = 34;
const KEY_HEIGHT = 160;
const BLACK_WIDTH = 22;
const BLACK_HEIGHT = 100;

export function PianoKeyboard({
  notes,
  interactive = false,
  preferFlats = false,
  label = 'Клавиатура аккорда',
  onToggleNote,
}: PianoKeyboardProps) {
  const uniqueNotes = [...new Set(notes)].sort((left, right) => left - right);
  const active = new Set(uniqueNotes);
  const range = keyboardRange(uniqueNotes);
  const canInteract = interactive && typeof onToggleNote === 'function';

  const whiteKeys: Array<{ midi: number; index: number; pitchClass: number }> = [];
  for (let midi = range.startMidi; midi <= range.endMidi; midi += 1) {
    const pitchClass = mod12(midi);
    if (WHITE_PITCH_CLASSES.has(pitchClass)) {
      whiteKeys.push({ midi, index: whiteKeys.length, pitchClass });
    }
  }

  const blackKeys: Array<{ midi: number; left: number }> = [];
  for (const key of whiteKeys) {
    if (
      BLACK_AFTER_WHITE.has(key.pitchClass) &&
      key.midi + 1 <= range.endMidi
    ) {
      blackKeys.push({
        midi: key.midi + 1,
        left: (key.index + 1) * KEY_WIDTH - BLACK_WIDTH / 2,
      });
    }
  }

  const width = whiteKeys.length * KEY_WIDTH;
  const labelText =
    uniqueNotes.length > 0
      ? uniqueNotes.map((midi) => midiNoteName(midi, preferFlats)).join(', ')
      : 'ноты не выбраны';

  const interactionFor = (midi: number): PianoKeyInteraction => {
    if (!canInteract) {
      return {};
    }
    return {
      tabIndex: 0,
      role: 'button',
      'aria-pressed': active.has(midi),
      'aria-label': midiNoteName(midi, preferFlats),
      onClick: () => onToggleNote?.(midi),
      onKeyDown: (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onToggleNote?.(midi);
        }
      },
    };
  };

  return (
    <div class="piano-scroll">
      <svg
        class={`piano-keyboard${canInteract ? ' piano-keyboard--interactive' : ''}`}
        style={{
          minWidth: `${Math.max(20, whiteKeys.length * 1.7)}rem`,
        }}
        viewBox={`0 0 ${width} ${KEY_HEIGHT}`}
        role={canInteract ? 'group' : 'img'}
        aria-label={label}
      >
        <title>
          {label}: {labelText}
        </title>

        {whiteKeys.map((key) => {
          const isActive = active.has(key.midi);
          const x = key.index * KEY_WIDTH;
          return (
            <g
              key={`white-${key.midi}`}
              class="piano-key"
              {...interactionFor(key.midi)}
            >
              <rect
                class={`piano-key-main${isActive ? ' is-active' : ''}`}
                x={x}
                y={0}
                width={KEY_WIDTH}
                height={KEY_HEIGHT}
                rx={3}
              />
              {isActive && (
                <text
                  class="piano-note-label"
                  x={x + KEY_WIDTH / 2}
                  y={KEY_HEIGHT - 12}
                  textAnchor="middle"
                >
                  {midiNoteName(key.midi, preferFlats)}
                </text>
              )}
              {canInteract &&
                !isActive &&
                key.pitchClass === 0 && (
                  <text
                    class="piano-octave-label"
                    x={x + KEY_WIDTH / 2}
                    y={KEY_HEIGHT - 12}
                    textAnchor="middle"
                  >
                    {midiNoteName(key.midi, preferFlats)}
                  </text>
                )}
            </g>
          );
        })}

        {blackKeys.map((key) => {
          const isActive = active.has(key.midi);
          const center = key.left + BLACK_WIDTH / 2;
          return (
            <g
              key={`black-${key.midi}`}
              class="piano-key piano-key--black"
              {...interactionFor(key.midi)}
            >
              <rect
                class={`piano-black-main${isActive ? ' is-active' : ''}`}
                x={key.left}
                y={0}
                width={BLACK_WIDTH}
                height={BLACK_HEIGHT}
                rx={3}
              />
              {isActive && (
                <text
                  class="piano-note-label piano-note-label--black"
                  x={center}
                  y={BLACK_HEIGHT - 10}
                  textAnchor="middle"
                >
                  {midiNoteName(key.midi, preferFlats)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
