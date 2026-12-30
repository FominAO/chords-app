import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import type { AppDatabase } from '../data/db';
import { getPlaylist, savePlaylist } from '../data/playlistRepository';
import { deleteSong, getSong, saveSong } from '../data/songRepository';
import { transposeKey } from '../domain/keys';
import {
  removeCustomVoicing,
  setCustomVoicing,
  type Voicing,
} from '../domain/chordLibrary';
import {
  getPlaylistNavigation,
  normalizePlaylist,
  setPlaylistCurrentSong,
} from '../domain/playlist';
import {
  MAX_FONT_SIZE,
  MAX_TRANSPOSE,
  MIN_FONT_SIZE,
  MIN_TRANSPOSE,
  SECTION_TYPE_LABELS,
} from '../domain/song';
import { createSongEnvelope } from '../domain/transfer';
import type { Instrument, Playlist, Section, Song } from '../domain/types';
import { collectUniqueChords } from '../domain/chordPanel';
import { ChordDialog } from './ChordDialog';
import { ViewChordPanel } from './ChordPanel';
import {
  editPlaylistSongHref,
  editSongHref,
  libraryHref,
  navigate,
  playlistHref,
  playlistSongHref,
} from './router';
import { SongSheet } from './SongSheet';
import { downloadJsonFile, songExportFileName } from './transferFiles';

interface SongViewPageProps {
  db: AppDatabase;
  songId: string;
  playlistId?: string;
  instrument: Instrument;
  onInstrumentChange: (instrument: Instrument) => Promise<void>;
}

interface SwipeStart {
  pointerId: number;
  startX: number;
  startY: number;
  captureTarget: HTMLElement;
}

const SWIPE_THRESHOLD = 56;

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
  playlistId,
  instrument,
  onInstrumentChange,
}: SongViewPageProps) {
  const [song, setSong] = useState<Song | null | undefined>(undefined);
  const [playlist, setPlaylist] = useState<Playlist | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [selectedChord, setSelectedChord] = useState<string | null>(null);
  const [swiping, setSwiping] = useState(false);
  const busyRef = useRef(false);
  const swipeRef = useRef<SwipeStart | null>(null);

  const load = useCallback(async () => {
    setLoadError(null);
    setActionError(null);
    setSong(undefined);
    setPlaylist(null);
    try {
      const [loadedSong, loadedPlaylist] = await Promise.all([
        getSong(db, songId),
        playlistId
          ? getPlaylist(db, playlistId)
          : Promise.resolve(undefined),
      ]);
      setSong(loadedSong ?? null);

      if (
        !loadedPlaylist ||
        !loadedPlaylist.songIds.includes(songId)
      ) {
        return;
      }

      const normalized = normalizePlaylist(loadedPlaylist);
      const current = setPlaylistCurrentSong(normalized, songId);
      setPlaylist(current);
      if (current !== loadedPlaylist) {
        try {
          await savePlaylist(db, current);
        } catch {
          setActionError(
            'Не удалось сохранить текущую песню в плейлисте.',
          );
        }
      }
    } catch {
      setLoadError('Не удалось открыть песню. Попробуйте ещё раз.');
    }
  }, [db, songId, playlistId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (playlistId) {
      window.scrollTo(0, 0);
    }
  }, [playlistId, songId]);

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

  const navigatePlaylist = async (direction: -1 | 1): Promise<void> => {
    if (!playlist || busyRef.current) {
      return;
    }

    const navigation = getPlaylistNavigation(playlist);
    const targetSongId =
      direction < 0
        ? navigation.previousSongId
        : navigation.nextSongId;
    if (!targetSongId) {
      return;
    }

    const current = setPlaylistCurrentSong(playlist, targetSongId);
    busyRef.current = true;
    setBusy(true);
    setActionError(null);
    try {
      await savePlaylist(db, current);
      setPlaylist(current);
      navigate(playlistSongHref(playlist.id, targetSongId));
    } catch {
      setActionError(
        'Не удалось сохранить текущую песню в плейлисте. Попробуйте ещё раз.',
      );
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const finishSwipe = (
    pointerId: number,
    clientX: number,
    clientY: number,
    cancelled: boolean,
  ) => {
    const start = swipeRef.current;
    if (!start || start.pointerId !== pointerId) {
      return;
    }

    swipeRef.current = null;
    setSwiping(false);
    if (start.captureTarget.hasPointerCapture(pointerId)) {
      start.captureTarget.releasePointerCapture(pointerId);
    }
    if (cancelled) {
      return;
    }

    const deltaX = clientX - start.startX;
    const deltaY = clientY - start.startY;
    if (
      Math.abs(deltaX) < SWIPE_THRESHOLD ||
      Math.abs(deltaX) <= Math.abs(deltaY)
    ) {
      return;
    }
    void navigatePlaylist(deltaX < 0 ? 1 : -1);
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

  const exportSong = () => {
    if (!song) {
      return;
    }
    try {
      downloadJsonFile(songExportFileName(song.title), createSongEnvelope(song));
    } catch {
      setActionError('Не удалось экспортировать песню. Попробуйте ещё раз.');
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
  const playlistNavigation = playlist
    ? getPlaylistNavigation(playlist)
    : null;
  const editHref = playlist
    ? editPlaylistSongHref(playlist.id, song.id)
    : editSongHref(song.id);
  const chordNames = collectUniqueChords(
    song.sections.map((section) => section.body),
  );

  return (
    <div class="song-view-page">
      <div class="page-top">
        <a
          class="back-link"
          href={playlist ? playlistHref(playlist.id) : libraryHref}
        >
          {playlist ? '← К плейлисту' : '← Все песни'}
        </a>
        <div class="view-actions">
          <button
            class="btn btn--secondary"
            type="button"
            disabled={controlsDisabled}
            onClick={exportSong}
          >
            Экспортировать JSON
          </button>
          <button
            class="btn btn--primary"
            type="button"
            disabled={controlsDisabled}
            onClick={() => navigate(editHref)}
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

      <header
        class={`card song-header${
          playlist ? ' song-header--playlist' : ''
        }${swiping ? ' is-swiping' : ''}`}
        onPointerDown={(event) => {
          if (
            !playlist ||
            busyRef.current ||
            (event.pointerType === 'mouse' && event.button !== 0)
          ) {
            return;
          }
          const target = event.target;
          if (
            target instanceof Element &&
            target.closest('a, button, input, textarea, select')
          ) {
            return;
          }

          swipeRef.current = {
            pointerId: event.pointerId,
            startX: event.clientX,
            startY: event.clientY,
            captureTarget: event.currentTarget,
          };
          event.currentTarget.setPointerCapture(event.pointerId);
          setSwiping(true);
        }}
        onPointerUp={(event) =>
          finishSwipe(event.pointerId, event.clientX, event.clientY, false)
        }
        onPointerCancel={(event) =>
          finishSwipe(event.pointerId, event.clientX, event.clientY, true)
        }
        onDragStart={(event) => {
          if (playlist) {
            event.preventDefault();
          }
        }}
      >
        <p class="eyebrow">
          {playlist ? 'Песня из плейлиста' : 'Песня'}
        </p>
        <h1>{song.title}</h1>
        {song.artist && <p class="song-artist">{song.artist}</p>}
        {playlist && playlistNavigation && (
          <p class="playlist-context">
            Плейлист «{playlist.name}» · {playlistNavigation.position} из{' '}
            {playlistNavigation.total}
          </p>
        )}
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

      <ViewChordPanel
        chords={chordNames}
        transpose={song.settings.transpose}
        originalKey={song.originalKey}
        customChords={song.customChords}
        instrument={instrument}
        onChordClick={setSelectedChord}
      />

      {song.sections.length === 0 ? (
        <div class="card page-message">
          <p>В песне пока нет секций.</p>
          <div class="message-actions">
            <button
              class="btn btn--primary"
              type="button"
              disabled={controlsDisabled}
              onClick={() => navigate(editHref)}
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

      {playlist && playlistNavigation && (
        <nav
          class="card playlist-nav"
          aria-label="Переходы по плейлисту"
        >
          <div class="playlist-nav-head">
            <div>
              <p class="eyebrow">Плейлист</p>
              <p class="playlist-nav-name">{playlist.name}</p>
            </div>
            <span class="chip">
              Песня {playlistNavigation.position} из{' '}
              {playlistNavigation.total}
            </span>
          </div>

          <div class="playlist-nav-actions">
            <button
              class="btn btn--secondary"
              type="button"
              disabled={
                controlsDisabled ||
                !playlistNavigation.previousSongId
              }
              onClick={() => void navigatePlaylist(-1)}
            >
              ← Предыдущая песня
            </button>
            <button
              class="btn btn--primary"
              type="button"
              disabled={controlsDisabled || !playlistNavigation.nextSongId}
              onClick={() => void navigatePlaylist(1)}
            >
              Следующая песня →
            </button>
          </div>

          {playlistNavigation.total > 1 && (
            <p class="field-hint">
              Потяните заголовок песни влево или вправо, чтобы перейти к
              соседней песне.
            </p>
          )}
        </nav>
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
