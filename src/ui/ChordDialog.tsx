import { useEffect, useRef, useState } from 'preact/hooks';
import { chordLabel, parseChord, transposeChordToken } from '../domain/chords';
import {
  getBuiltinVoicing,
  getVoicingNoteNames,
  INSTRUMENTS,
  INSTRUMENT_LABELS,
  makeVariantToken,
  nextVariantNumber,
  resolveChordVoicing,
  type Voicing,
} from '../domain/chordLibrary';
import { shouldUseFlats } from '../domain/keys';
import type {
  FrettedVoicing,
  Instrument,
  PianoVoicing,
  Song,
} from '../domain/types';
import { ChordVoicingEditor } from './ChordVoicingEditor';
import { FretDiagram } from './FretDiagram';
import { PianoKeyboard } from './PianoKeyboard';

interface ChordDialogProps {
  sourceToken: string;
  transpose: number;
  originalKey?: string;
  customChords: Song['customChords'];
  instrument: Instrument;
  onInstrumentChange: (instrument: Instrument) => Promise<void>;
  onClose: () => void;
  onSaveVoicing: (
    token: string,
    instrument: Instrument,
    voicing: Voicing,
  ) => Promise<boolean> | boolean;
  onDeleteVoicing: (
    token: string,
    instrument: Instrument,
  ) => Promise<boolean> | boolean;
}

interface EditState {
  token: string;
  label: string;
  initialVoicing: Voicing | null;
  afterSaveMessage: string | null;
}

type SourceTone = 'ok' | 'fallback' | 'missing';

function displayTokenLabel(token: string): string {
  return token.replace(/_(\d+)$/, '($1)');
}

export function ChordDialog({
  sourceToken,
  transpose,
  originalKey,
  customChords,
  instrument,
  onInstrumentChange,
  onClose,
  onSaveVoicing,
  onDeleteVoicing,
}: ChordDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const onCloseRef = useRef(onClose);
  const [instrumentBusy, setInstrumentBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<EditState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState<string | null>(null);
  const busy = saving || instrumentBusy;

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }

    const handleClose = () => onCloseRef.current();
    dialog.addEventListener('close', handleClose);
    if (!dialog.open) {
      dialog.showModal();
    }

    return () => {
      dialog.removeEventListener('close', handleClose);
      if (dialog.open) {
        dialog.close();
      }
    };
  }, []);

  const label = chordLabel(sourceToken, transpose, originalKey);
  const preferFlats = shouldUseFlats(originalKey, transpose);
  const soundingToken = transposeChordToken(sourceToken, transpose, originalKey);
  const soundingChord = parseChord(soundingToken);
  const resolved = resolveChordVoicing(customChords, soundingToken, instrument);
  const voicing = resolved.voicing;
  const rootPc = soundingChord?.rootPc ?? 0;
  const noteNames = voicing
    ? getVoicingNoteNames(voicing, instrument, rootPc, preferFlats)
    : [];
  const hasBuiltinBase = soundingChord
    ? getBuiltinVoicing(soundingChord, instrument) !== undefined
    : false;

  let sourceText = 'Встроенная аппликатура.';
  let sourceTone: SourceTone = 'ok';

  if (!voicing) {
    sourceText = 'Аппликатура не задана.';
    sourceTone = 'missing';
  } else if (resolved.isFallback) {
    sourceText =
      `Показана базовая аппликатура — вариант (${resolved.requestedVariant}) не задан.`;
    sourceTone = 'fallback';
  } else if (resolved.origin === 'custom') {
    sourceText =
      resolved.requestedVariant !== undefined
        ? `Ваша аппликатура — вариант (${resolved.requestedVariant}).`
        : 'Ваша базовая аппликатура.';
  }

  const openEditor = (
    token: string,
    initialVoicing: Voicing | null,
    afterSaveMessage: string | null = null,
  ) => {
    setError(null);
    setAnnouncement(null);
    setEditing({
      token,
      label: displayTokenLabel(token),
      initialVoicing,
      afterSaveMessage,
    });
  };

  const changeInstrument = async (nextInstrument: Instrument) => {
    if (nextInstrument === instrument || busy || editing) {
      return;
    }
    setInstrumentBusy(true);
    setError(null);
    setAnnouncement(null);
    try {
      await onInstrumentChange(nextInstrument);
    } catch {
      setError('Не удалось сохранить выбор инструмента. Попробуйте ещё раз.');
    } finally {
      setInstrumentBusy(false);
    }
  };

  const saveVoicing = async (nextVoicing: Voicing) => {
    if (!editing || busy) {
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const saved = await Promise.resolve(
        onSaveVoicing(editing.token, instrument, nextVoicing),
      );
      if (!saved) {
        setError('Не удалось сохранить аппликатуру. Попробуйте ещё раз.');
        return;
      }
      setAnnouncement(editing.afterSaveMessage);
      setEditing(null);
    } catch {
      setError('Не удалось сохранить аппликатуру. Попробуйте ещё раз.');
    } finally {
      setSaving(false);
    }
  };

  const deleteVoicing = async () => {
    if (
      !voicing ||
      busy ||
      resolved.origin !== 'custom' ||
      resolved.isFallback
    ) {
      return;
    }

    const isBase = resolved.requestedVariant === undefined;
    const question = isBase
      ? `Удалить пользовательскую базовую аппликатуру для «${label}»?`
      : `Удалить пользовательский вариант «${label}»?`;
    if (!window.confirm(question)) {
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const removed = await Promise.resolve(
        onDeleteVoicing(soundingToken, instrument),
      );
      if (!removed) {
        setError('Не удалось удалить аппликатуру. Попробуйте ещё раз.');
        return;
      }
      setAnnouncement(null);
    } catch {
      setError('Не удалось удалить аппликатуру. Попробуйте ещё раз.');
    } finally {
      setSaving(false);
    }
  };

  const addVariantFromBase = () => {
    if (!voicing || resolved.requestedVariant !== undefined) {
      return;
    }

    const nextNumber = nextVariantNumber(customChords, soundingToken);
    const targetToken = makeVariantToken(soundingToken, nextNumber);
    const markupToken = makeVariantToken(sourceToken, nextNumber);
    const message =
      `Вариант ${displayTokenLabel(targetToken)} сохранён. ` +
      `В исходной разметке укажите [${markupToken}].`;
    openEditor(targetToken, voicing, message);
  };

  const isVariant = resolved.requestedVariant !== undefined;
  const actionsDisabled = busy;
  let actions;

  if (!voicing) {
    actions = (
      <button
        class="btn btn--primary"
        type="button"
        disabled={actionsDisabled}
        onClick={() => openEditor(soundingToken, null)}
      >
        {isVariant
          ? `Добавить вариант (${resolved.requestedVariant})`
          : 'Добавить аппликатуру'}
      </button>
    );
  } else if (resolved.isFallback) {
    actions = (
      <button
        class="btn btn--primary"
        type="button"
        disabled={actionsDisabled}
        onClick={() => openEditor(soundingToken, voicing)}
      >
        Задать вариант ({resolved.requestedVariant})
      </button>
    );
  } else if (isVariant) {
    actions = (
      <>
        <button
          class="btn btn--primary"
          type="button"
          disabled={actionsDisabled}
          onClick={() => openEditor(soundingToken, voicing)}
        >
          Изменить вариант
        </button>
        <button
          class="btn btn--danger"
          type="button"
          disabled={actionsDisabled}
          onClick={() => void deleteVoicing()}
        >
          Удалить вариант
        </button>
      </>
    );
  } else if (resolved.origin === 'custom') {
    actions = (
      <>
        <button
          class="btn btn--primary"
          type="button"
          disabled={actionsDisabled}
          onClick={() => openEditor(soundingToken, voicing)}
        >
          Изменить базовую
        </button>
        <button
          class={`btn ${hasBuiltinBase ? 'btn--secondary' : 'btn--danger'}`}
          type="button"
          disabled={actionsDisabled}
          onClick={() => void deleteVoicing()}
        >
          {hasBuiltinBase ? 'Вернуть встроенную' : 'Удалить'}
        </button>
      </>
    );
  } else {
    actions = (
      <>
        <button
          class="btn btn--primary"
          type="button"
          disabled={actionsDisabled}
          onClick={addVariantFromBase}
        >
          Добавить вариант
        </button>
        <button
          class="btn btn--secondary"
          type="button"
          disabled={actionsDisabled}
          onClick={() => openEditor(soundingToken, voicing)}
        >
          Заменить базовую
        </button>
      </>
    );
  }

  return (
    <dialog
      ref={dialogRef}
      class="chord-dialog"
      aria-labelledby="chord-dialog-title"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          dialogRef.current?.close();
        }
      }}
    >
      <div class="chord-dialog-inner">
        <header class="chord-dialog-head">
          <div>
            <p class="eyebrow">Аккорд</p>
            <h2 id="chord-dialog-title">{label}</h2>
          </div>
          <button
            class="icon-btn"
            type="button"
            aria-label="Закрыть окно аккорда"
            title="Закрыть"
            disabled={busy}
            onClick={() => dialogRef.current?.close()}
          >
            ×
          </button>
        </header>

        <div class="chord-dialog-body">
          {error && (
            <p class="inline-error chord-dialog-error" role="alert">
              {error}
            </p>
          )}

          {editing ? (
            <ChordVoicingEditor
              key={`${editing.token}-${instrument}`}
              instrument={instrument}
              title={editing.label}
              initialVoicing={editing.initialVoicing}
              preferFlats={preferFlats}
              busy={busy}
              onSubmit={(nextVoicing) => void saveVoicing(nextVoicing)}
              onCancel={() => {
                if (!busy) {
                  setEditing(null);
                  setError(null);
                }
              }}
            />
          ) : (
            <>
              <div
                class="instrument-tabs"
                role="group"
                aria-label="Инструмент"
              >
                {INSTRUMENTS.map((item) => (
                  <button
                    key={item}
                    class={`btn ${
                      instrument === item
                        ? 'btn--primary'
                        : 'btn--secondary'
                    }`}
                    type="button"
                    aria-pressed={instrument === item}
                    disabled={actionsDisabled}
                    onClick={() => void changeInstrument(item)}
                  >
                    {INSTRUMENT_LABELS[item]}
                  </button>
                ))}
              </div>

              <div class="chord-view-grid">
                <div class="chord-visual">
                  {voicing ? (
                    instrument === 'piano' ? (
                      <PianoKeyboard
                        notes={(voicing as PianoVoicing).notes}
                        preferFlats={preferFlats}
                        label={`Клавиатура: ${label}`}
                      />
                    ) : (
                      <FretDiagram
                        notes={(voicing as FrettedVoicing).notes}
                        instrument={instrument}
                        label={label}
                      />
                    )
                  ) : (
                    <div class="chord-visual-empty">
                      <span aria-hidden="true">∅</span>
                      <p>Нет аппликатуры</p>
                    </div>
                  )}
                </div>

                <div class="chord-info">
                  <p class={`chord-source chord-source--${sourceTone}`}>
                    {sourceText}
                  </p>

                  {announcement && (
                    <p class="chord-announcement" role="status">
                      {announcement}
                    </p>
                  )}

                  {noteNames.length > 0 && (
                    <p class="chord-notes">
                      <span>Ноты:</span> {noteNames.join(' · ')}
                    </p>
                  )}

                  <div class="chord-actions">{actions}</div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </dialog>
  );
}
