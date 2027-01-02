import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import type { AppDatabase } from '../data/db';
import { deleteSong, listSongs, saveSong } from '../data/songRepository';
import {
  importTransferText,
  readLibrarySnapshot,
} from '../data/transferRepository';
import { transposeKey } from '../domain/keys';
import { createSong } from '../domain/song';
import {
  createLibraryEnvelope,
  type TransferImportResult,
} from '../domain/transfer';
import { filterSongsBySearch } from '../domain/search';
import type { Song } from '../domain/types';
import { editSongHref, navigate, songHref } from './router';
import { SongSearch } from './SongSearch';
import {
  downloadJsonFile,
  libraryExportFileName,
} from './transferFiles';

interface LibraryPageProps {
  db: AppDatabase;
}

function sortSongs(songs: Song[]): Song[] {
  return [...songs].sort(
    (left, right) =>
      left.title.localeCompare(right.title, 'ru') ||
      (left.artist ?? '').localeCompare(right.artist ?? '', 'ru'),
  );
}

function songSummary(song: Song): string[] {
  const chips: string[] = [];
  const key = transposeKey(song.originalKey, song.settings.transpose);

  if (key) {
    chips.push(key);
  }
  if (song.tempoBpm !== undefined) {
    chips.push(`${song.tempoBpm} BPM`);
  }
  if (song.timeSignature) {
    chips.push(
      `${song.timeSignature.numerator}/${song.timeSignature.denominator}`,
    );
  }

  return chips;
}

function formatImportMessage(result: TransferImportResult): string {
  const parts = [
    `добавлено песен: ${result.songCount}`,
    `плейлистов: ${result.playlistCount}`,
  ];
  if (result.copyCount > 0) {
    parts.push(
      `создано копий по названию и исполнителю: ${result.copyCount}`,
    );
  }
  return `Импорт завершён: ${parts.join(', ')}.`;
}

export function LibraryPage({ db }: LibraryPageProps) {
  const [songs, setSongs] = useState<Song[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [transferBusy, setTransferBusy] = useState(false);
  const [transferMessage, setTransferMessage] = useState<string | null>(null);
  const [transferError, setTransferError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const loaded = await listSongs(db);
      setSongs(sortSongs(loaded));
    } catch {
      setLoadError('Не удалось загрузить песни. Попробуйте ещё раз.');
    } finally {
      setLoading(false);
    }
  }, [db]);

  useEffect(() => {
    void load();
  }, [load]);

  const create = async () => {
    if (saving) {
      return;
    }

    if (!title.trim()) {
      setFormError('Укажите название песни.');
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      const song = createSong(title, artist);
      await saveSong(db, song);
      navigate(editSongHref(song.id));
    } catch {
      setFormError('Не удалось создать песню. Попробуйте ещё раз.');
      setSaving(false);
    }
  };

  const remove = async (song: Song) => {
    if (deletingId !== null) {
      return;
    }
    if (
      !window.confirm(
        `Удалить песню «${song.title}»? Она также исчезнет из плейлистов.`,
      )
    ) {
      return;
    }

    setDeletingId(song.id);
    setListError(null);
    try {
      await deleteSong(db, song.id);
      setSongs((current) => current.filter((item) => item.id !== song.id));
    } catch {
      setListError('Не удалось удалить песню. Попробуйте ещё раз.');
    } finally {
      setDeletingId(null);
    }
  };

  const exportLibrary = async () => {
    if (transferBusy) {
      return;
    }

    setTransferBusy(true);
    setTransferError(null);
    setTransferMessage(null);
    try {
      const snapshot = await readLibrarySnapshot(db);
      downloadJsonFile(
        libraryExportFileName(),
        createLibraryEnvelope(snapshot.songs, snapshot.playlists),
      );
      setTransferMessage(
        `Библиотека экспортирована: песен — ${snapshot.songs.length}, плейлистов — ${snapshot.playlists.length}.`,
      );
    } catch {
      setTransferError(
        'Не удалось экспортировать библиотеку. Попробуйте ещё раз.',
      );
    } finally {
      setTransferBusy(false);
    }
  };

  const importFile = async (file: File) => {
    if (transferBusy) {
      return;
    }

    setTransferBusy(true);
    setTransferError(null);
    setTransferMessage(null);
    try {
      const text = await file.text();
      const result = await importTransferText(db, text);
      await load();
      setTransferMessage(formatImportMessage(result));
    } catch (error) {
      setTransferError(
        error instanceof Error
          ? `Не удалось импортировать файл: ${error.message}`
          : 'Не удалось импортировать файл. Проверьте его содержимое.',
      );
    } finally {
      setTransferBusy(false);
    }
  };

  const filteredSongs = filterSongsBySearch(songs, searchQuery);

  return (
    <div class="library-page">
      <header class="page-head">
        <div>
          <p class="eyebrow">Библиотека</p>
          <h1>Песни</h1>
          <p class="page-note">
            Текст, аккорды и настройки хранятся только на этом устройстве.
          </p>
        </div>
        <button
          class="btn btn--primary"
          type="button"
          aria-expanded={isFormOpen}
          aria-controls="create-song"
          onClick={() => setIsFormOpen((open) => !open)}
        >
          {isFormOpen ? 'Скрыть форму' : 'Новая песня'}
        </button>
      </header>

      <section class="card transfer-card" aria-labelledby="transfer-heading">
        <div class="card-head">
          <div>
            <p class="eyebrow">Данные</p>
            <h2 id="transfer-heading">Экспорт и импорт</h2>
          </div>
        </div>
        <p class="page-note">
          Только JSON-файлы. Импорт добавляет новые песни и плейлисты и не
          перезаписывает текущие. Настройки отображения и выбранный инструмент
          не переносятся.
        </p>
        <div class="transfer-actions">
          <button
            class="btn btn--secondary"
            type="button"
            disabled={transferBusy}
            onClick={() => void exportLibrary()}
          >
            Экспортировать библиотеку
          </button>
          <button
            class="btn btn--secondary"
            type="button"
            disabled={transferBusy}
            onClick={() => fileInputRef.current?.click()}
          >
            Импортировать JSON
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            hidden
            disabled={transferBusy}
            onChange={(event) => {
              const input = event.currentTarget;
              const file = input.files?.[0];
              input.value = '';
              if (file) {
                void importFile(file);
              }
            }}
          />
        </div>
        {transferMessage && (
          <p class="transfer-message" role="status">
            {transferMessage}
          </p>
        )}
        {transferError && (
          <p class="inline-error transfer-error" role="alert">
            {transferError}
          </p>
        )}
      </section>

      {isFormOpen && (
        <form
          id="create-song"
          class="card create-card"
          aria-labelledby="create-song-heading"
          onSubmit={(event) => {
            event.preventDefault();
            void create();
          }}
        >
          <div class="card-head">
            <div>
              <p class="eyebrow">Новая запись</p>
              <h2 id="create-song-heading">Добавить песню</h2>
            </div>
            <button
              class="btn btn--ghost"
              type="button"
              onClick={() => setIsFormOpen(false)}
            >
              Отмена
            </button>
          </div>

          <div class="form-grid">
            <div class="field field--wide">
              <label for="new-song-title">Название</label>
              <input
                id="new-song-title"
                name="title"
                type="text"
                autocomplete="off"
                value={title}
                onInput={(event) => {
                  setTitle(event.currentTarget.value);
                  if (formError) {
                    setFormError(null);
                  }
                }}
              />
            </div>
            <div class="field field--wide">
              <label for="new-song-artist">Исполнитель</label>
              <input
                id="new-song-artist"
                name="artist"
                type="text"
                autocomplete="off"
                value={artist}
                onInput={(event) => setArtist(event.currentTarget.value)}
              />
            </div>
          </div>

          {formError && (
            <p class="form-error" role="alert">
              {formError}
            </p>
          )}

          <div class="form-actions">
            <button class="btn btn--primary" type="submit" disabled={saving}>
              {saving ? 'Создаём…' : 'Создать и редактировать'}
            </button>
          </div>
        </form>
      )}

      {loadError && (
        <div class="card page-message" role="alert">
          <h2>Не удалось загрузить библиотеку</h2>
          <p>{loadError}</p>
          <div class="message-actions">
            <button
              class="btn btn--primary"
              type="button"
              onClick={() => void load()}
            >
              Повторить
            </button>
          </div>
        </div>
      )}

      {loading && (
        <p class="muted loading-line" role="status">
          Загрузка песен…
        </p>
      )}

      {!loading && !loadError && songs.length > 0 && (
        <div class="card library-search">
          <SongSearch
            id="library-search"
            query={searchQuery}
            onQueryChange={setSearchQuery}
            resultCount={filteredSongs.length}
            totalCount={songs.length}
          />
        </div>
      )}

      {!loading && !loadError && songs.length === 0 && (
        <div class="card empty-state">
          <h2>Пока нет песен</h2>
          <p>
            Начните с одной песни: добавьте текст, расставьте аккорды и
            настройте отображение.
          </p>
          <button
            class="btn btn--primary"
            type="button"
            onClick={() => setIsFormOpen(true)}
          >
            Добавить первую песню
          </button>
        </div>
      )}

      {listError && (
        <p class="inline-error" role="alert">
          {listError}
        </p>
      )}

      {!loading && !loadError && filteredSongs.length > 0 && (
        <ul class="song-grid" aria-label="Список песен">
          {filteredSongs.map((song) => {
            const chips = songSummary(song);
            const deleting = deletingId === song.id;

            return (
              <li class="card song-card" key={song.id}>
                <div class="song-card-head">
                  <h2 class="song-title">
                    <a href={songHref(song.id)}>{song.title}</a>
                  </h2>
                  {song.artist && (
                    <p class="song-artist">{song.artist}</p>
                  )}
                </div>

                {chips.length > 0 && (
                  <div class="chip-row">
                    {chips.map((chip) => (
                      <span class="chip" key={chip}>
                        {chip}
                      </span>
                    ))}
                  </div>
                )}

                <div class="song-actions">
                  <a class="btn btn--primary" href={songHref(song.id)}>
                    Открыть
                  </a>
                  <a class="btn btn--secondary" href={editSongHref(song.id)}>
                    Редактировать
                  </a>
                  <button
                    class="btn btn--danger"
                    type="button"
                    disabled={deletingId !== null}
                    onClick={() => void remove(song)}
                  >
                    {deleting ? 'Удаляем…' : 'Удалить'}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
