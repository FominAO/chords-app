import { useCallback, useEffect, useState } from 'preact/hooks';
import type { AppDatabase } from '../data/db';
import {
  deletePlaylist,
  listPlaylists,
  savePlaylist,
} from '../data/playlistRepository';
import {
  createPlaylist,
  validatePlaylistName,
} from '../domain/playlist';
import type { Playlist } from '../domain/types';
import { navigate, playlistHref } from './router';

interface PlaylistsPageProps {
  db: AppDatabase;
}

function sortPlaylists(playlists: readonly Playlist[]): Playlist[] {
  return [...playlists].sort(
    (left, right) =>
      left.name.localeCompare(right.name, 'ru') ||
      left.id.localeCompare(right.id),
  );
}

export function PlaylistsPage({ db }: PlaylistsPageProps) {
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [listError, setListError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const loaded = await listPlaylists(db);
      setPlaylists(sortPlaylists(loaded));
    } catch {
      setLoadError('Не удалось загрузить плейлисты. Попробуйте ещё раз.');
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

    const nameError = validatePlaylistName(name);
    if (nameError) {
      setFormError(nameError);
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      const playlist = createPlaylist(name);
      await savePlaylist(db, playlist);
      navigate(playlistHref(playlist.id));
    } catch {
      setFormError('Не удалось создать плейлист. Попробуйте ещё раз.');
      setSaving(false);
    }
  };

  const remove = async (playlist: Playlist) => {
    if (deletingId !== null) {
      return;
    }
    if (
      !window.confirm(
        `Удалить плейлист «${playlist.name}»? Песни останутся в библиотеке.`,
      )
    ) {
      return;
    }

    setDeletingId(playlist.id);
    setListError(null);
    try {
      await deletePlaylist(db, playlist.id);
      setPlaylists((current) =>
        current.filter((item) => item.id !== playlist.id),
      );
    } catch {
      setListError('Не удалось удалить плейлист. Попробуйте ещё раз.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div class="playlists-page">
      <header class="page-head">
        <div>
          <p class="eyebrow">Подборки</p>
          <h1>Плейлисты</h1>
          <p class="page-note">
            Собирайте песни для репетиций и выступлений. Песни остаются в
            библиотеке, а плейлист хранит только порядок и текущую позицию.
          </p>
        </div>
        <button
          class="btn btn--primary"
          type="button"
          aria-expanded={isFormOpen}
          aria-controls="create-playlist"
          onClick={() => setIsFormOpen((open) => !open)}
        >
          {isFormOpen ? 'Скрыть форму' : 'Новый плейлист'}
        </button>
      </header>

      {isFormOpen && (
        <form
          id="create-playlist"
          class="card create-card"
          aria-labelledby="create-playlist-heading"
          onSubmit={(event) => {
            event.preventDefault();
            void create();
          }}
        >
          <div class="card-head">
            <div>
              <p class="eyebrow">Новая запись</p>
              <h2 id="create-playlist-heading">Добавить плейлист</h2>
            </div>
            <button
              class="btn btn--ghost"
              type="button"
              disabled={saving}
              onClick={() => setIsFormOpen(false)}
            >
              Отмена
            </button>
          </div>

          <div class="field">
            <label for="new-playlist-name">Название</label>
            <input
              id="new-playlist-name"
              name="name"
              type="text"
              autocomplete="off"
              value={name}
              onInput={(event) => {
                setName(event.currentTarget.value);
                if (formError) {
                  setFormError(null);
                }
              }}
            />
          </div>

          {formError && (
            <p class="form-error" role="alert">
              {formError}
            </p>
          )}

          <div class="form-actions">
            <button
              class="btn btn--primary"
              type="submit"
              disabled={saving}
            >
              {saving ? 'Создаём…' : 'Создать и наполнить'}
            </button>
          </div>
        </form>
      )}

      {loadError && (
        <div class="card page-message" role="alert">
          <h2>Не удалось загрузить плейлисты</h2>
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
          Загрузка плейлистов…
        </p>
      )}

      {!loading && !loadError && playlists.length === 0 && (
        <div class="card empty-state">
          <h2>Пока нет плейлистов</h2>
          <p>
            Создайте подборку, добавьте в неё песни из библиотеки и
            перелистывайте их во время игры.
          </p>
          <button
            class="btn btn--primary"
            type="button"
            onClick={() => setIsFormOpen(true)}
          >
            Создать первый плейлист
          </button>
        </div>
      )}

      {listError && (
        <p class="inline-error" role="alert">
          {listError}
        </p>
      )}

      {!loading && !loadError && playlists.length > 0 && (
        <ul class="song-grid playlist-grid" aria-label="Список плейлистов">
          {playlists.map((playlist) => {
            const deleting = deletingId === playlist.id;
            return (
              <li class="card song-card playlist-card" key={playlist.id}>
                <div class="song-card-head">
                  <h2 class="song-title">
                    <a href={playlistHref(playlist.id)}>{playlist.name}</a>
                  </h2>
                </div>
                <p class="playlist-count muted">
                  Песен: {playlist.songIds.length}
                </p>
                <div class="song-actions">
                  <a
                    class="btn btn--primary"
                    href={playlistHref(playlist.id)}
                  >
                    Открыть
                  </a>
                  <button
                    class="btn btn--danger"
                    type="button"
                    disabled={deletingId !== null}
                    onClick={() => void remove(playlist)}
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
