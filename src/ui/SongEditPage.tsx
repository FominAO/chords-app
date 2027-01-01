import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import type { AppDatabase } from '../data/db';
import { getSong, saveSong } from '../data/songRepository';
import {
  removeCustomVoicing,
  setCustomVoicing,
  type Voicing,
} from '../domain/chordLibrary';
import { collectUniqueChords } from '../domain/chordPanel';
import {
  MARKER_COLORS,
  MARKER_COLOR_LABELS,
  type MarkerColor,
} from '../domain/markup';
import {
  createSection,
  nextSectionTitle,
  SECTION_TYPE_LABELS,
  validateSongMetadata,
  type SongValidationErrors,
} from '../domain/song';
import type {
  Instrument,
  Section,
  SectionType,
  Song,
  TimeSignature,
} from '../domain/types';
import { ChordDialog } from './ChordDialog';
import { EditorChordPanel } from './ChordPanel';
import {
  insertChordAtSelection,
  wrapSelectionAsChord,
  wrapSelectionWithColor,
  type MarkupEdit,
} from './markupTools';
import { navigate, playlistSongHref, songHref } from './router';
import { SongSheet } from './SongSheet';

interface SongEditPageProps {
  db: AppDatabase;
  songId: string;
  playlistId?: string;
  instrument: Instrument;
  onInstrumentChange: (instrument: Instrument) => Promise<void>;
}

type SaveState = 'saved' | 'pending' | 'saving' | 'invalid' | 'error';
type LoadState = 'loading' | 'ready' | 'notFound' | 'error';

const AUTOSAVE_DELAY_MS = 450;
const SECTION_TYPES: SectionType[] = [
  'intro',
  'verse',
  'chorus',
  'bridge',
  'solo',
  'other',
];

interface SectionEditorProps {
  section: Section;
  index: number;
  total: number;
  onChange: (patch: Partial<Section>) => void;
  onMove: (direction: -1 | 1) => void;
  onRemove: () => void;
}

function hasValidationErrors(song: Song): boolean {
  return Object.keys(validateSongMetadata(song)).length > 0;
}

function statusText(state: SaveState): string {
  switch (state) {
    case 'saved':
      return 'Сохранено';
    case 'pending':
      return 'Есть изменения — сохранение на подходе…';
    case 'saving':
      return 'Сохранение…';
    case 'invalid':
      return 'Проверьте выделенные поля — сохранение приостановлено';
    case 'error':
      return 'Ошибка сохранения';
  }
}

function SectionEditor({
  section,
  index,
  total,
  onChange,
  onMove,
  onRemove,
}: SectionEditorProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [markerColor, setMarkerColor] = useState<MarkerColor>('yellow');
  const bodyId = `section-${section.id}-body`;

  const applyMarkupEdit = (edit: MarkupEdit) => {
    onChange({ body: edit.value });
    requestAnimationFrame(() => {
      const textarea = textareaRef.current;
      if (!textarea) {
        return;
      }
      textarea.focus();
      textarea.setSelectionRange(edit.selectionStart, edit.selectionEnd);
    });
  };

  const insertChord = () => {
    const textarea = textareaRef.current;
    if (!textarea) {
      return;
    }
    applyMarkupEdit(
      wrapSelectionAsChord(
        textarea.value,
        textarea.selectionStart,
        textarea.selectionEnd,
      ),
    );
  };

  const applyColor = () => {
    const textarea = textareaRef.current;
    if (!textarea) {
      return;
    }
    applyMarkupEdit(
      wrapSelectionWithColor(
        textarea.value,
        textarea.selectionStart,
        textarea.selectionEnd,
        markerColor,
      ),
    );
  };

  return (
    <div
      class="section-editor"
      role="group"
      aria-label={`Секция ${index + 1}`}
      data-section-id={section.id}
    >
      <div class="section-editor-head">
        <span class="section-editor-title">Секция {index + 1}</span>
        <div class="section-editor-actions">
          <button
            class="icon-btn"
            type="button"
            aria-label="Переместить секцию выше"
            title="Выше"
            disabled={index === 0}
            onClick={() => onMove(-1)}
          >
            ↑
          </button>
          <button
            class="icon-btn"
            type="button"
            aria-label="Переместить секцию ниже"
            title="Ниже"
            disabled={index === total - 1}
            onClick={() => onMove(1)}
          >
            ↓
          </button>
          <button
            class="icon-btn icon-btn--danger"
            type="button"
            aria-label="Удалить секцию"
            title="Удалить секцию"
            onClick={onRemove}
          >
            ×
          </button>
        </div>
      </div>

      <div class="form-grid form-grid--compact">
        <div class="field">
          <label for={`section-${section.id}-type`}>Тип</label>
          <select
            id={`section-${section.id}-type`}
            value={section.type}
            onChange={(event) =>
              onChange({ type: event.currentTarget.value as SectionType })
            }
          >
            {SECTION_TYPES.map((type) => (
              <option value={type} key={type}>
                {SECTION_TYPE_LABELS[type]}
              </option>
            ))}
          </select>
        </div>

        <div class="field">
          <label for={`section-${section.id}-title`}>Заголовок</label>
          <input
            id={`section-${section.id}-title`}
            type="text"
            autocomplete="off"
            placeholder={SECTION_TYPE_LABELS[section.type]}
            value={section.title ?? ''}
            onInput={(event) => onChange({ title: event.currentTarget.value })}
          />
        </div>

        <div class="field field--wide">
          <label for={`section-${section.id}-note`}>Заметка к секции</label>
          <textarea
            id={`section-${section.id}-note`}
            rows={2}
            placeholder="Например: тихо, два раза"
            value={section.note ?? ''}
            onInput={(event) => onChange({ note: event.currentTarget.value })}
          />
        </div>

        <div class="field field--wide">
          <div class="field-label-row">
            <label for={bodyId}>Текст и аккорды</label>
            <span class="field-hint">Аккорд — в квадратных скобках</span>
          </div>

          <div
            class="markup-toolbar"
            role="group"
            aria-label="Вставка разметки в текст секции"
          >
            <button
              class="btn btn--secondary"
              type="button"
              title="Выделите название аккорда или поставьте курсор в текст"
              onClick={insertChord}
            >
              Аккорд
            </button>
            <select
              class="inline-select"
              aria-label="Цвет маркера"
              value={markerColor}
              onChange={(event) =>
                setMarkerColor(event.currentTarget.value as MarkerColor)
              }
            >
              {MARKER_COLORS.map((color) => (
                <option value={color} key={color}>
                  {MARKER_COLOR_LABELS[color]}
                </option>
              ))}
            </select>
            <button
              class="btn btn--secondary"
              type="button"
              title="Выделите текст или аккорды, затем нажмите кнопку"
              onClick={applyColor}
            >
              Цветом
            </button>
          </div>

          <textarea
            ref={textareaRef}
            id={bodyId}
            class="section-body-input"
            rows={6}
            spellcheck={false}
            placeholder="[Am]Я помню [C]чудное мгновенье"
            value={section.body}
            onInput={(event) => onChange({ body: event.currentTarget.value })}
          />
        </div>
      </div>
    </div>
  );
}

export function SongEditPage({
  db,
  songId,
  playlistId,
  instrument,
  onInstrumentChange,
}: SongEditPageProps) {
  const [draft, setDraft] = useState<Song | null>(null);
  const [loadState, setLoadState] = useState<LoadState>('loading');
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [saveError, setSaveError] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [selectedChord, setSelectedChord] = useState<string | null>(null);
  const [canInsertChord, setCanInsertChord] = useState(false);

  const draftRef = useRef<Song | null>(null);
  const timerRef = useRef<number | null>(null);
  const activeRef = useRef(true);
  const activeBodyRef = useRef<{
    sectionId: string;
    textarea: HTMLTextAreaElement;
  } | null>(null);
  const returnHref = playlistId
    ? playlistSongHref(playlistId, songId)
    : songHref(songId);

  const load = useCallback(async () => {
    setLoadState('loading');
    try {
      const loaded = await getSong(db, songId);
      if (!loaded) {
        setLoadState('notFound');
        return;
      }
      draftRef.current = loaded;
      setDraft(loaded);
      setSaveState('saved');
      setSaveError(null);
      setLoadState('ready');
    } catch {
      setLoadState('error');
    }
  }, [db, songId]);

  useEffect(() => {
    void load();
  }, [load]);

  const clearActiveBody = useCallback(() => {
    activeBodyRef.current = null;
    setCanInsertChord(false);
  }, []);

  useEffect(() => {
    const isBodyTextarea = (
      target: EventTarget | null,
    ): target is HTMLTextAreaElement =>
      target instanceof HTMLTextAreaElement &&
      target.classList.contains('section-body-input');

    const handleFocusIn = (event: FocusEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) {
        return;
      }

      if (isBodyTextarea(target)) {
        const sectionId = target.closest<HTMLElement>('.section-editor')
          ?.dataset.sectionId;
        if (sectionId) {
          activeBodyRef.current = { sectionId, textarea: target };
          setCanInsertChord(true);
          return;
        }
      }

      if (target.closest('.chord-panel--editor')) {
        return;
      }

      clearActiveBody();
    };

    let focusOutTimer: number | null = null;
    const handleFocusOut = (event: FocusEvent) => {
      if (!isBodyTextarea(event.target)) {
        return;
      }
      if (focusOutTimer !== null) {
        window.clearTimeout(focusOutTimer);
      }
      focusOutTimer = window.setTimeout(() => {
        focusOutTimer = null;
        const active = document.activeElement;
        if (isBodyTextarea(active)) {
          return;
        }
        if (
          active instanceof Element &&
          active.closest('.chord-panel--editor')
        ) {
          return;
        }
        clearActiveBody();
      }, 0);
    };

    document.addEventListener('focusin', handleFocusIn);
    document.addEventListener('focusout', handleFocusOut);
    return () => {
      document.removeEventListener('focusin', handleFocusIn);
      document.removeEventListener('focusout', handleFocusOut);
      if (focusOutTimer !== null) {
        window.clearTimeout(focusOutTimer);
      }
    };
  }, [clearActiveBody]);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const persistNow = useCallback(
    async (snapshot: Song): Promise<boolean> => {
      if (hasValidationErrors(snapshot)) {
        if (activeRef.current) {
          setSaveState('invalid');
        }
        return false;
      }

      if (activeRef.current) {
        setSaveError(null);
        if (draftRef.current === snapshot) {
          setSaveState('saving');
        }
      }

      try {
        await saveSong(db, snapshot);
        if (activeRef.current && draftRef.current === snapshot) {
          setSaveState('saved');
        }
        return true;
      } catch {
        if (activeRef.current && draftRef.current === snapshot) {
          setSaveState('error');
          setSaveError(
            'Не удалось сохранить изменения. Проверьте свободное место и попробуйте ещё раз.',
          );
        }
        return false;
      }
    },
    [db],
  );

  const scheduleSave = useCallback(
    (next: Song) => {
      clearTimer();
      if (hasValidationErrors(next)) {
        setSaveState('invalid');
        return;
      }

      setSaveError(null);
      setSaveState('pending');
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        const latest = draftRef.current;
        if (latest) {
          void persistNow(latest);
        }
      }, AUTOSAVE_DELAY_MS);
    },
    [clearTimer, persistNow],
  );

  const updateDraft = (updater: (current: Song) => Song) => {
    const current = draftRef.current;
    if (!current) {
      return;
    }
    const next = updater(current);
    draftRef.current = next;
    setDraft(next);
    scheduleSave(next);
  };

  const saveCustomVoicing = (
    token: string,
    targetInstrument: Instrument,
    voicing: Voicing,
  ): boolean => {
    updateDraft((current) => ({
      ...current,
      customChords: setCustomVoicing(
        current.customChords,
        token,
        targetInstrument,
        voicing,
      ),
    }));
    return true;
  };

  const deleteCustomVoicing = (
    token: string,
    targetInstrument: Instrument,
  ): boolean => {
    updateDraft((current) => ({
      ...current,
      customChords: removeCustomVoicing(
        current.customChords,
        token,
        targetInstrument,
      ),
    }));
    return true;
  };

  const insertChord = (token: string) => {
    const target = activeBodyRef.current;
    const current = draftRef.current;
    if (!target || !current) {
      return;
    }

    const section = current.sections.find(
      (item) => item.id === target.sectionId,
    );
    if (!section || !target.textarea.isConnected) {
      clearActiveBody();
      return;
    }

    const scrollTop = target.textarea.scrollTop;
    const scrollLeft = target.textarea.scrollLeft;
    const edit = insertChordAtSelection(
      section.body,
      target.textarea.selectionStart,
      target.textarea.selectionEnd,
      token,
    );
    if (edit.value === section.body) {
      return;
    }

    updateDraft((latest) => ({
      ...latest,
      sections: latest.sections.map((item) =>
        item.id === section.id ? { ...item, body: edit.value } : item,
      ),
    }));

    window.requestAnimationFrame(() => {
      const textarea = target.textarea;
      if (!textarea.isConnected) {
        return;
      }
      if (document.activeElement !== textarea) {
        textarea.focus({ preventScroll: true });
      }
      textarea.setSelectionRange(edit.selectionStart, edit.selectionEnd);
      textarea.scrollTop = scrollTop;
      textarea.scrollLeft = scrollLeft;
    });
  };

  useEffect(() => {
    return () => {
      activeRef.current = false;
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }

      const latest = draftRef.current;
      if (latest && !hasValidationErrors(latest)) {
        void saveSong(db, latest).catch(() => undefined);
      }
    };
  }, [db]);

  const setField = (patch: Partial<Song>) => {
    updateDraft((current) => ({ ...current, ...patch }));
  };

  const changeSection = (sectionId: string, patch: Partial<Section>) => {
    updateDraft((current) => ({
      ...current,
      sections: current.sections.map((section) =>
        section.id === sectionId ? { ...section, ...patch } : section,
      ),
    }));
  };

  const addSection = () => {
    updateDraft((current) => ({
      ...current,
      sections: [
        ...current.sections,
        createSection({
          type: 'verse',
          title: nextSectionTitle(current.sections, 'verse'),
        }),
      ],
    }));
  };

  const moveSection = (sectionId: string, direction: -1 | 1) => {
    updateDraft((current) => {
      const index = current.sections.findIndex(
        (section) => section.id === sectionId,
      );
      const targetIndex = index + direction;
      if (index < 0 || targetIndex < 0 || targetIndex >= current.sections.length) {
        return current;
      }

      const sections = [...current.sections];
      const moved = sections[index];
      sections[index] = sections[targetIndex];
      sections[targetIndex] = moved;
      return { ...current, sections };
    });
  };

  const removeSection = (sectionId: string) => {
    const section = draftRef.current?.sections.find(
      (item) => item.id === sectionId,
    );
    if (!section) {
      return;
    }
    const label = section.title?.trim() || SECTION_TYPE_LABELS[section.type];
    if (!window.confirm(`Удалить секцию «${label}»?`)) {
      return;
    }

    updateDraft((current) => ({
      ...current,
      sections: current.sections.filter((item) => item.id !== sectionId),
      settings: {
        ...current.settings,
        collapsedSectionIds: current.settings.collapsedSectionIds.filter(
          (id) => id !== sectionId,
        ),
      },
    }));
  };

  const retrySave = () => {
    const latest = draftRef.current;
    if (!latest) {
      return;
    }
    clearTimer();
    void persistNow(latest);
  };

  const leaveEditor = async () => {
    if (leaving) {
      return;
    }
    setLeaving(true);
    clearTimer();

    const latest = draftRef.current;
    const saved = latest ? await persistNow(latest) : true;
    if (activeRef.current) {
      setLeaving(false);
    }
    if (saved) {
      navigate(returnHref);
    }
  };

  if (loadState === 'loading') {
    return (
      <div class="card page-message">
        <p class="muted" role="status">
          Загрузка песни…
        </p>
      </div>
    );
  }

  if (loadState === 'notFound') {
    return (
      <div class="card page-message">
        <h1>Песня не найдена</h1>
        <p>Возможно, она была удалена или ссылка устарела.</p>
        <div class="message-actions">
          <a class="btn btn--primary" href="#/">
            К песням
          </a>
        </div>
      </div>
    );
  }

  if (loadState === 'error') {
    return (
      <div class="card page-message" role="alert">
        <h1>Не удалось открыть песню</h1>
        <p>Проверьте доступ к локальному хранилищу и попробуйте ещё раз.</p>
        <div class="message-actions">
          <button
            class="btn btn--primary"
            type="button"
            onClick={() => void load()}
          >
            Повторить
          </button>
          <a class="btn btn--secondary" href="#/">
            К песням
          </a>
        </div>
      </div>
    );
  }

  if (!draft) {
    return null;
  }

  const errors: SongValidationErrors = validateSongMetadata(draft);
  const chordNames = collectUniqueChords(
    draft.sections.map((section) => section.body),
  );

  return (
    <div class="song-edit-page">
      <div class="page-top">
        <button
          class="back-link back-link--button"
          type="button"
          onClick={() => void leaveEditor()}
          disabled={leaving}
        >
          ← К песне
        </button>
        <button
          class="btn btn--primary"
          type="button"
          disabled={leaving}
          onClick={() => void leaveEditor()}
        >
          {leaving ? 'Сохраняем…' : 'Готово'}
        </button>
      </div>

      <header class="page-head page-head--compact">
        <div>
          <p class="eyebrow">Редактор</p>
          <h1>Редактирование песни</h1>
          <p class="page-note">
            Изменения сохраняются автоматически. Транспонирование и размер
            шрифта настраиваются на экране песни.
          </p>
        </div>
      </header>

      <div class="save-bar">
        <span
          class={`save-status save-status--${saveState}`}
          role="status"
          aria-live="polite"
        >
          {statusText(saveState)}
        </span>
        {saveState === 'error' && saveError && (
          <span class="save-error-text">{saveError}</span>
        )}
        {saveState === 'error' && (
          <button
            class="btn btn--secondary"
            type="button"
            onClick={retrySave}
          >
            Повторить
          </button>
        )}
      </div>

      <div class="editor-layout">
        <div class="editor-main">
          <section class="card editor-panel" aria-labelledby="song-meta-heading">
            <h2 id="song-meta-heading">Песня</h2>
            <div class="form-grid">
              <div class="field field--wide">
                <label for="song-title">
                  Название <span class="required-mark">*</span>
                </label>
                <input
                  id="song-title"
                  type="text"
                  autocomplete="off"
                  value={draft.title}
                  aria-invalid={errors.title ? 'true' : undefined}
                  aria-describedby={errors.title ? 'song-title-error' : undefined}
                  onInput={(event) =>
                    setField({ title: event.currentTarget.value })
                  }
                />
                {errors.title && (
                  <p class="field-error" id="song-title-error">
                    {errors.title}
                  </p>
                )}
              </div>

              <div class="field field--wide">
                <label for="song-artist">Исполнитель</label>
                <input
                  id="song-artist"
                  type="text"
                  autocomplete="off"
                  value={draft.artist ?? ''}
                  onInput={(event) =>
                    setField({ artist: event.currentTarget.value })
                  }
                />
              </div>

              <div class="field field--wide">
                <label for="song-description">Краткое описание</label>
                <textarea
                  id="song-description"
                  rows={2}
                  placeholder="Например, каподастр на 2 ладу"
                  value={draft.description ?? ''}
                  onInput={(event) =>
                    setField({ description: event.currentTarget.value })
                  }
                />
              </div>

              <div class="field">
                <label for="song-key">Исходная тональность</label>
                <input
                  id="song-key"
                  type="text"
                  autocomplete="off"
                  spellcheck={false}
                  placeholder="Например, Am"
                  value={draft.originalKey ?? ''}
                  aria-invalid={errors.originalKey ? 'true' : undefined}
                  aria-describedby={
                    errors.originalKey ? 'song-key-error' : undefined
                  }
                  onInput={(event) =>
                    setField({ originalKey: event.currentTarget.value })
                  }
                />
                {errors.originalKey && (
                  <p class="field-error" id="song-key-error">
                    {errors.originalKey}
                  </p>
                )}
              </div>

              <div class="field">
                <label for="song-tempo">Темп, BPM</label>
                <input
                  id="song-tempo"
                  type="number"
                  inputMode="numeric"
                  min={20}
                  max={300}
                  step={1}
                  placeholder="Например, 120"
                  value={draft.tempoBpm ?? ''}
                  aria-invalid={errors.tempoBpm ? 'true' : undefined}
                  aria-describedby={
                    errors.tempoBpm ? 'song-tempo-error' : undefined
                  }
                  onInput={(event) => {
                    const raw = event.currentTarget.value;
                    setField({
                      tempoBpm: raw === '' ? undefined : Number(raw),
                    });
                  }}
                />
                {errors.tempoBpm && (
                  <p class="field-error" id="song-tempo-error">
                    {errors.tempoBpm}
                  </p>
                )}
              </div>

              <fieldset class="field field--wide meter-field">
                <legend class="field-label">Музыкальный размер</legend>
                <div class="meter-inputs">
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={16}
                    step={1}
                    aria-label="Числитель музыкального размера"
                    placeholder="Числитель"
                    value={draft.timeSignature?.numerator ?? ''}
                    onInput={(event) => {
                      const raw = event.currentTarget.value;
                      updateDraft((current) => {
                        if (raw === '') {
                          return { ...current, timeSignature: undefined };
                        }
                        return {
                          ...current,
                          timeSignature: {
                            numerator: Number(raw),
                            denominator:
                              current.timeSignature?.denominator ?? 4,
                          },
                        };
                      });
                    }}
                  />
                  <span class="meter-separator" aria-hidden="true">
                    /
                  </span>
                  <select
                    aria-label="Знаменатель музыкального размера"
                    value={draft.timeSignature?.denominator ?? 4}
                    disabled={!draft.timeSignature}
                    onChange={(event) => {
                      const denominator = Number(
                        event.currentTarget.value,
                      ) as TimeSignature['denominator'];
                      updateDraft((current) =>
                        current.timeSignature
                          ? {
                              ...current,
                              timeSignature: {
                                ...current.timeSignature,
                                denominator,
                              },
                            }
                          : current,
                      );
                    }}
                  >
                    {[2, 4, 8, 16].map((denominator) => (
                      <option value={denominator} key={denominator}>
                        {denominator}
                      </option>
                    ))}
                  </select>
                </div>
                {errors.timeSignature && (
                  <p class="field-error">{errors.timeSignature}</p>
                )}
                <p class="field-hint">
                  Необязательно. Оставьте числитель пустым, чтобы убрать размер.
                </p>
              </fieldset>
            </div>
          </section>

          <EditorChordPanel
            chords={chordNames}
            insertionEnabled={canInsertChord}
            onInsertChord={insertChord}
          />

          <section class="card editor-panel" aria-labelledby="sections-heading">
            <div class="card-head">
              <div>
                <h2 id="sections-heading">Секции</h2>
                <p class="page-note">
                  Порядок секций и их заголовки можно менять.
                </p>
              </div>
            </div>

            {draft.sections.length === 0 ? (
              <p class="muted empty-inline">
                Секций пока нет. Добавьте первую — например, куплет.
              </p>
            ) : (
              <div class="section-editor-list">
                {draft.sections.map((section, index) => (
                  <SectionEditor
                    key={section.id}
                    section={section}
                    index={index}
                    total={draft.sections.length}
                    onChange={(patch) => changeSection(section.id, patch)}
                    onMove={(direction) => moveSection(section.id, direction)}
                    onRemove={() => removeSection(section.id)}
                  />
                ))}
              </div>
            )}

            <button
              class="btn btn--secondary add-section-button"
              type="button"
              onClick={addSection}
            >
              + Добавить секцию
            </button>
          </section>
        </div>

        <aside
          class="card editor-panel editor-preview"
          aria-labelledby="preview-heading"
        >
          <p class="eyebrow">Предпросмотр</p>
          <h2 id="preview-heading">Как выглядит лист</h2>
          <p class="page-note">
            В исходной тональности, с текущим размером шрифта.
          </p>

          {draft.sections.length === 0 ? (
            <p class="muted">Секций пока нет.</p>
          ) : (
            draft.sections.map((section) => {
              const title =
                section.title?.trim() || SECTION_TYPE_LABELS[section.type];
              return (
                <section class="preview-section" key={section.id}>
                  <h3>{title}</h3>
                  {section.note && (
                    <p class="preview-note">{section.note}</p>
                  )}
                  {section.body.trim() ? (
                    <SongSheet
                      body={section.body}
                      transpose={0}
                      originalKey={draft.originalKey}
                      fontSize={draft.settings.fontSize}
                      label={`Предпросмотр: ${title}`}
                      onChordClick={setSelectedChord}
                    />
                  ) : (
                    <p class="muted">Текст пока пуст.</p>
                  )}
                </section>
              );
            })
          )}
        </aside>
      </div>

      {selectedChord && (
        <ChordDialog
          key={selectedChord}
          sourceToken={selectedChord}
          transpose={0}
          originalKey={draft.originalKey}
          customChords={draft.customChords}
          instrument={instrument}
          onInstrumentChange={onInstrumentChange}
          onClose={() => setSelectedChord(null)}
          onSaveVoicing={saveCustomVoicing}
          onDeleteVoicing={deleteCustomVoicing}
        />
      )}
    </div>
  );
}
