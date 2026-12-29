import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import type { AppDatabase } from '../data/db';
import { deleteSong, getSong, saveSong } from '../data/songRepository';
import { transposeKey } from '../domain/keys';
import {
  removeCustomVoicing,
  setCustomVoicing,
  type Voicing,
} from '../domain/chordLibrary';
import {
  MAX_FONT_SIZE,
  MAX_TRANSPOSE,
  MIN_FONT_SIZE,
  MIN_TRANSPOSE,
  SECTION_TYPE_LABELS,
} from '../domain/song';
import type { Instrument, Section, Song } from '../domain/types';
import { ChordDialog } from './ChordDialog';
import {
  editSongHref,
  libraryHref,
  navigate,
} from './router';
import { SongSheet } from './SongSheet';

interface SongViewPageProps {
  db: AppDatabase;
  songId: string;
  instrument: Instrument;
  onInstrumentChange: (instrument: Instrument) => Promise<void>;
}

interface SongSectionProps {
  section: Section;
  song: Song;
  disabled: boolean;
  onToggle: (sectionId: string) => void;
  onChordClick: (token: string) => void;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function formatTranspose(value: number): string {
  if (value === 0) {
    return '0';
  }
  return value > 0 ? `+${value}` : `−${Math.abs(value)}`;
}

function songChips(song: Song): string[] {
  const chips: string[] = [];
  const currentKey = transposeKey(song.originalKey, song.settings.transpose);

  if (currentKey) {
    chips.push(`Тональность: ${currentKey}`);
  }
  if (song.tempoBpm !== undefined) {
    chips.push(`${song.tempoBpm} BPM`);
  }
  if (song.timeSignature) {
    chips.push(
      `Размер: ${song.timeSignature.numerator}/${song.timeSignature.denominator}`,
    );
  }

  return chips;
}

function SongSectionBlock({
  section,
  song,
  disabled,
  onToggle,
  onChordClick,
}: SongSectionProps) {
  const collapsed = song.settings.collapsedSectionIds.includes(section.id);
  const customTitle = section.title?.trim();
  const kindLabel = SECTION_TYPE_LABELS[section.type];
  const heading = customTitle || kindLabel;
  const showKind = Boolean(customTitle) && customTitle !== kindLabel;
  const bodyId = `section-body-${section.id}`;

  return (
    <article class="song-section">
      <h2 class="section-heading">
        <button
          class="section-toggle"
          type="button"
          aria-expanded={!collapsed}
          aria-controls={bodyId}
          disabled={disabled}
          onClick={() => onToggle(section.id)}
        >
          <span
            class={`section-chevron${collapsed ? ' is-collapsed' : ''}`}
            aria-hidden="true"
          />
          <span class="section-title">{heading}</span>
          {showKind && <span class="section-kind">{kindLabel}</span>}
        </button>
      </h2>

      <div class="section-body" id={bodyId} hidden={collapsed}>
        {section.note && <p class="section-note">{section.note}</p>}
        {section.body.trim() ? (
          <SongSheet
            body={section.body}
            transpose={song.settings.transpose}
            originalKey={song.originalKey}
            fontSize={song.settings.fontSize}
            label={`Аккорды: ${heading}`}
            onChordClick={onChordClick}
          />
        ) : (
          <p class="muted">Текст секции пока пуст.</p>
        )}
      </div>
    </article>
  );
}

export function SongViewPage({
  db,
  songId,
  instrument,
  onInstrumentChange,
}: SongViewPageProps) {
  const [song, setSong] = useState<Song | null | undefined>(undefined);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [selectedChord, setSelectedChord] = useState<string | null>(null);
  const busyRef = useRef(false);

  const load = useCallback(async () => {
    setLoadError(null);
    setSong(undefined);
    try {
      const loaded = await getSong(db, songId);
      setSong(loaded ?? null);
    } catch {
      setLoadError('Не удалось открыть песню. Попробуйте ещё раз.');
    }
  }, [db, songId]);

  useEffect(() => {
    void load();
  }, [load]);

  const update = async (
    mutate: (current: Song) => Song,
  ): Promise<boolean> => {
    if (!song || busyRef.current) {
      return false;
    }

    const previous = song;
    const next = mutate(previous);
    busyRef.current = true;
    setBusy(true);
    setActionError(null);
    setSong(next);

    try {
      await saveSong(db, next);
      return true;
    } catch {
      setSong(previous);
      setActionError('Не удалось сохранить изменения. Попробуйте ещё раз.');
      return false;
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const saveCustomVoicing = async (
    token: string,
    targetInstrument: Instrument,
    voicing: Voicing,
  ): Promise<boolean> => {
    return update((current) => ({
      ...current,
      customChords: setCustomVoicing(
        current.customChords,
        token,
        targetInstrument,
        voicing,
      ),
    }));
  };

  const deleteCustomVoicing = async (
    token: string,
    targetInstrument: Instrument,
  ): Promise<boolean> => {
    return update((current) => ({
      ...current,
      customChords: removeCustomVoicing(
        current.customChords,
        token,
        targetInstrument,
      ),
    }));
  };

  const changeTranspose = (delta: number) => {
    if (!song) {
      return;
    }
    const nextValue = clamp(
      song.settings.transpose + delta,
      MIN_TRANSPOSE,
      MAX_TRANSPOSE,
    );
    if (nextValue === song.settings.transpose) {
      return;
    }
    void update((current) => ({
      ...current,
      settings: { ...current.settings, transpose: nextValue },
    }));
  };

  const changeFontSize = (delta: number) => {
    if (!song) {
      return;
    }
    const nextValue = clamp(
      song.settings.fontSize + delta,
      MIN_FONT_SIZE,
      MAX_FONT_SIZE,
    );
    if (nextValue === song.settings.fontSize) {
      return;
    }
    void update((current) => ({
      ...current,
      settings: { ...current.settings, fontSize: nextValue },
    }));
  };

  const toggleSection = (sectionId: string) => {
    void update((current) => {
      const collapsed = new Set(current.settings.collapsedSectionIds);
      if (collapsed.has(sectionId)) {
        collapsed.delete(sectionId);
      } else {
        collapsed.add(sectionId);
      }
      return {
        ...current,
        settings: {
          ...current.settings,
          collapsedSectionIds: [...collapsed],
        },
      };
    });
  };

  const remove = async () => {
    if (!song || busyRef.current || deleting) {
      return;
    }
    if (
      !window.confirm(
        `Удалить песню «${song.title}»? Она также исчезнет из плейлистов.`,
      )
    ) {
      return;
    }

    busyRef.current = true;
    setDeleting(true);
    setActionError(null);
    try {
      await deleteSong(db, song.id);
      navigate(libraryHref);
    } catch {
      setActionError('Не удалось удалить песню. Попробуйте ещё раз.');
      busyRef.current = false;
      setDeleting(false);
    }
  };

  if (loadError) {
    return (
      <div class="card page-message" role="alert">
        <h1>Не удалось открыть песню</h1>
        <p>{loadError}</p>
        <div class="message-actions">
          <button
            class="btn btn--primary"
            type="button"
            onClick={() => void load()}
          >
            Повторить
          </button>
          <a class="btn btn--secondary" href={libraryHref}>
            К песням
          </a>
        </div>
      </div>
    );
  }

  if (song === undefined) {
    return (
      <div class="card page-message">
        <p class="muted" role="status">
          Загрузка песни…
        </p>
      </div>
    );
  }

  if (song === null) {
    return (
      <div class="card page-message">
        <h1>Песня не найдена</h1>
        <p>Возможно, она была удалена или ссылка устарела.</p>
        <div class="message-actions">
          <a class="btn btn--primary" href={libraryHref}>
            К песням
          </a>
        </div>
      </div>
    );
  }

  const chips = songChips(song);
  const controlsDisabled = busy || deleting;

  return (
    <div class="song-view-page">
      <div class="page-top">
        <a class="back-link" href={libraryHref}>
          ← Все песни
        </a>
        <div class="view-actions">
          <button
            class="btn btn--primary"
            type="button"
            disabled={controlsDisabled}
            onClick={() => navigate(editSongHref(song.id))}
          >
            Редактировать
          </button>
          <button
            class="btn btn--danger"
            type="button"
            disabled={controlsDisabled}
            onClick={() => void remove()}
          >
            {deleting ? 'Удаляем…' : 'Удалить'}
          </button>
        </div>
      </div>

      <header class="card song-header">
        <p class="eyebrow">Песня</p>
        <h1>{song.title}</h1>
        {song.artist && <p class="song-artist">{song.artist}</p>}
        {song.description && (
          <p class="song-description">{song.description}</p>
        )}
        {chips.length > 0 && (
          <div class="chip-row">
            {chips.map((chip) => (
              <span class="chip" key={chip}>
                {chip}
              </span>
            ))}
          </div>
        )}
      </header>

      <section
        class="card view-toolbar"
        aria-label="Настройки отображения песни"
      >
        <div class="control-group">
          <span class="control-label">Транспонирование</span>
          <div class="stepper">
            <button
              class="step-btn"
              type="button"
              aria-label="Уменьшить транспонирование на полутон"
              disabled={
                controlsDisabled ||
                song.settings.transpose <= MIN_TRANSPOSE
              }
              onClick={() => changeTranspose(-1)}
            >
              −
            </button>
            <output class="step-value" aria-live="polite">
              {formatTranspose(song.settings.transpose)}
            </output>
            <button
              class="step-btn"
              type="button"
              aria-label="Увеличить транспонирование на полутон"
              disabled={
                controlsDisabled ||
                song.settings.transpose >= MAX_TRANSPOSE
              }
              onClick={() => changeTranspose(1)}
            >
              +
            </button>
            <button
              class="btn btn--secondary"
              type="button"
              disabled={controlsDisabled || song.settings.transpose === 0}
              onClick={() =>
                void update((current) => ({
                  ...current,
                  settings: { ...current.settings, transpose: 0 },
                }))
              }
            >
              Сбросить
            </button>
          </div>
        </div>

        <div class="control-group">
          <span class="control-label">Размер шрифта</span>
          <div class="stepper">
            <button
              class="step-btn"
              type="button"
              aria-label="Уменьшить размер шрифта"
              disabled={
                controlsDisabled ||
                song.settings.fontSize <= MIN_FONT_SIZE
              }
              onClick={() => changeFontSize(-1)}
            >
              −
            </button>
            <output class="step-value step-value--wide" aria-live="polite">
              {song.settings.fontSize} px
            </output>
            <button
              class="step-btn"
              type="button"
              aria-label="Увеличить размер шрифта"
              disabled={
                controlsDisabled ||
                song.settings.fontSize >= MAX_FONT_SIZE
              }
              onClick={() => changeFontSize(1)}
            >
              +
            </button>
          </div>
        </div>
      </section>

      {actionError && (
        <p class="inline-error" role="alert">
          {actionError}
        </p>
      )}

      {song.sections.length === 0 ? (
        <div class="card page-message">
          <p>В песне пока нет секций.</p>
          <div class="message-actions">
            <button
              class="btn btn--primary"
              type="button"
              disabled={controlsDisabled}
              onClick={() => navigate(editSongHref(song.id))}
            >
              Редактировать
            </button>
          </div>
        </div>
      ) : (
        <section class="card song-sections-card" aria-label="Секции песни">
          {song.sections.map((section) => (
            <SongSectionBlock
              key={section.id}
              section={section}
              song={song}
              disabled={controlsDisabled}
              onToggle={toggleSection}
              onChordClick={setSelectedChord}
            />
          ))}
        </section>
      )}

      {selectedChord && (
        <ChordDialog
          key={selectedChord}
          sourceToken={selectedChord}
          transpose={song.settings.transpose}
          originalKey={song.originalKey}
          customChords={song.customChords}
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
