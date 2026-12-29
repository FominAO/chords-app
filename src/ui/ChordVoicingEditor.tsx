import { useState } from 'preact/hooks';
import {
  INSTRUMENT_LABELS,
  midiNoteName,
  STRING_LABELS,
  validateVoicing,
  type Voicing,
} from '../domain/chordLibrary';
import type {
  FrettedVoicing,
  Instrument,
  PianoVoicing,
} from '../domain/types';
import { FretDiagram } from './FretDiagram';
import { PianoKeyboard } from './PianoKeyboard';

interface ChordVoicingEditorProps {
  instrument: Instrument;
  title: string;
  initialVoicing: Voicing | null;
  preferFlats?: boolean;
  busy: boolean;
  onSubmit: (voicing: Voicing) => void;
  onCancel: () => void;
}

interface FrettedEditorProps {
  instrument: 'guitar' | 'ukulele';
  initialVoicing: FrettedVoicing | null;
  busy: boolean;
  onSubmit: (voicing: Voicing) => void;
  onCancel: () => void;
}

interface PianoEditorProps {
  initialVoicing: PianoVoicing | null;
  preferFlats: boolean;
  busy: boolean;
  onSubmit: (voicing: Voicing) => void;
  onCancel: () => void;
}

function parseFretValues(values: readonly string[]): {
  notes: (number | 'x')[] | null;
  error: string | null;
} {
  const notes: (number | 'x')[] = [];

  for (const rawValue of values) {
    const value = rawValue.trim().toLowerCase();
    if (value === 'x' || value === 'х') {
      notes.push('x');
    } else if (/^\d+$/.test(value)) {
      notes.push(Number(value));
    } else {
      return {
        notes: null,
        error: 'Введите x (струна не звучит), 0 (открытая) или номер лада.',
      };
    }
  }

  return { notes, error: null };
}

function EditorActions({
  busy,
  onCancel,
}: {
  busy: boolean;
  onCancel: () => void;
}) {
  return (
    <div class="chord-editor-actions">
      <button class="btn btn--primary" type="submit" disabled={busy}>
        {busy ? 'Сохраняем…' : 'Сохранить'}
      </button>
      <button
        class="btn btn--secondary"
        type="button"
        disabled={busy}
        onClick={onCancel}
      >
        Отмена
      </button>
    </div>
  );
}

function FrettedChordEditor({
  instrument,
  initialVoicing,
  busy,
  onSubmit,
  onCancel,
}: FrettedEditorProps) {
  const labels = STRING_LABELS[instrument];
  const stringCount = instrument === 'guitar' ? 6 : 4;
  const [values, setValues] = useState<string[]>(() => {
    if (initialVoicing && initialVoicing.notes.length === stringCount) {
      return initialVoicing.notes.map(String);
    }
    return Array.from({ length: stringCount }, () => 'x');
  });
  const [error, setError] = useState<string | null>(null);

  const parsed = parseFretValues(values);
  const previewVoicing =
    parsed.notes && validateVoicing(instrument, { notes: parsed.notes }) === null
      ? { notes: parsed.notes }
      : null;

  return (
    <form
      class="chord-editor"
      onSubmit={(event) => {
        event.preventDefault();
        if (busy) {
          return;
        }
        if (parsed.error || !parsed.notes) {
          setError(parsed.error ?? 'Проверьте значения струн.');
          return;
        }
        const validationError = validateVoicing(instrument, {
          notes: parsed.notes,
        });
        if (validationError) {
          setError(validationError);
          return;
        }
        setError(null);
        onSubmit({ notes: parsed.notes });
      }}
    >
      {previewVoicing && (
        <div class="chord-editor-preview">
          <FretDiagram
            notes={previewVoicing.notes}
            instrument={instrument}
            label="Предпросмотр"
          />
        </div>
      )}

      <div
        class="fret-inputs"
        role="group"
        aria-label="Значения струн"
      >
        {values.map((value, index) => (
          <label class="fret-field" key={labels[index]}>
            <span class="fret-field-label">{labels[index]}</span>
            <input
              type="text"
              autocomplete="off"
              spellcheck={false}
              inputMode="text"
              aria-label={`Струна ${labels[index]}`}
              value={value}
              onInput={(event) => {
                const nextValue = event.currentTarget.value;
                setValues((current) =>
                  current.map((item, itemIndex) =>
                    itemIndex === index ? nextValue : item,
                  ),
                );
                setError(null);
              }}
            />
          </label>
        ))}
      </div>

      <p class="field-hint">
        Порядок струн: {labels.join(' · ')} — от первой к последней. x —
        заглушённая струна, 0 — открытая, число — лад.
      </p>

      {error && (
        <p class="field-error" role="alert">
          {error}
        </p>
      )}

      <EditorActions busy={busy} onCancel={onCancel} />
    </form>
  );
}

function PianoChordEditor({
  initialVoicing,
  preferFlats,
  busy,
  onSubmit,
  onCancel,
}: PianoEditorProps) {
  const [selectedNotes, setSelectedNotes] = useState<number[]>(() =>
    initialVoicing ? [...initialVoicing.notes].sort((a, b) => a - b) : [],
  );
  const [error, setError] = useState<string | null>(null);

  const toggleNote = (midi: number) => {
    setSelectedNotes((current) => {
      if (current.includes(midi)) {
        return current.filter((note) => note !== midi);
      }
      return [...current, midi].sort((a, b) => a - b);
    });
    setError(null);
  };

  return (
    <form
      class="chord-editor"
      onSubmit={(event) => {
        event.preventDefault();
        if (busy) {
          return;
        }
        const voicing: Voicing = { notes: [...selectedNotes] };
        const validationError = validateVoicing('piano', voicing);
        if (validationError) {
          setError(validationError);
          return;
        }
        setError(null);
        onSubmit(voicing);
      }}
    >
      <PianoKeyboard
        notes={selectedNotes}
        interactive
        preferFlats={preferFlats}
        label="Клавиатура для выбора нот"
        onToggleNote={toggleNote}
      />

      <p class="field-hint">
        Нажимайте на клавиши, чтобы добавить или убрать ноты.
      </p>

      <p class="chord-selected-notes">
        {selectedNotes.length > 0
          ? `Выбрано: ${selectedNotes
              .map((midi) => midiNoteName(midi, preferFlats))
              .join(', ')}`
          : 'Ноты пока не выбраны.'}
      </p>

      {error && (
        <p class="field-error" role="alert">
          {error}
        </p>
      )}

      <EditorActions busy={busy} onCancel={onCancel} />
    </form>
  );
}

export function ChordVoicingEditor({
  instrument,
  title,
  initialVoicing,
  preferFlats = false,
  busy,
  onSubmit,
  onCancel,
}: ChordVoicingEditorProps) {
  return (
    <div class="chord-editor-wrap">
      <div class="chord-editor-heading">
        <p class="eyebrow">Аппликатура</p>
        <h3>{title}</h3>
        <p class="page-note">{INSTRUMENT_LABELS[instrument]}</p>
      </div>

      {instrument === 'piano' ? (
        <PianoChordEditor
          key="piano"
          initialVoicing={initialVoicing as PianoVoicing | null}
          preferFlats={preferFlats}
          busy={busy}
          onSubmit={onSubmit}
          onCancel={onCancel}
        />
      ) : (
        <FrettedChordEditor
          key={instrument}
          instrument={instrument}
          initialVoicing={initialVoicing as FrettedVoicing | null}
          busy={busy}
          onSubmit={onSubmit}
          onCancel={onCancel}
        />
      )}
    </div>
  );
}
