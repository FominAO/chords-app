import { useCallback, useEffect, useRef, useState } from 'preact/hooks';
import type { AppDatabase } from '../data/db';
import {
  deletePlaylist,
  getPlaylist,
  savePlaylist,
} from '../data/playlistRepository';
import { listSongs } from '../data/songRepository';
import {
  addSongToPlaylist,
  getPlaylistCurrentSongId,
  movePlaylistSong,
  normalizePlaylist,
  removeSongFromPlaylist,
  renamePlaylist,
  validatePlaylistName,
} from '../domain/playlist';
import { filterSongsBySearch } from '../domain/search';
import type { Playlist, Song } from '../domain/types';
import {
  libraryHref,
  navigate,
  playlistSongHref,
  playlistsHref,
} from './router';
import { SongSearch } from './SongSearch';

interface PlaylistPageProps {
  db: AppDatabase;
  playlistId: string;
}

function sortSongs(songs: readonly Song[]): Song[] {
  return [...songs].sort(
    (left, right) =>
      left.title.localeCompare(right.title, 'ru') ||
      (left.artist ?? '').localeCompare(right.artist ?? '', 'ru'),
  );
}

export function PlaylistPage({ db, playlistId }: PlaylistPageProps) {
  const [playlist, setPlaylist] = useState<Playlist | null | undefined>(
    undefined,
  );
  const [songs, setSongs] = useState<Song[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [renameError, setRenameError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const busyRef = useRef(false);

  const load = useCallback(async () => {
    setLoadError(null);
    setPlaylist(undefined);
    setActionError(null);
    try {
      const [loadedPlaylist, loadedSongs] = await Promise.all([
        getPlaylist(db, playlistId),
        listSongs(db),
      ]);
      setSongs(sortSongs(loadedSongs));
      if (loadedPlaylist) {
        const normalized = normalizePlaylist(loadedPlaylist);
        setPlaylist(normalized);
        setNameDraft(normalized.name);
      } else {
        setPlaylist(null);
      }
    } catch {
      setLoadError('Не удалось открыть плейлист. Попробуйте ещё раз.');
    }
  }, [db, playlistId]);

  useEffect(() => {
    void load();
  }, [load]);

  const apply = async (
    mutate: (current: Playlist) => Playlist,
    errorMessage: string,
  ): Promise<boolean> => {
    if (!playlist || busyRef.current) {
      return false;
    }

    const next = mutate(playlist);
    if (next === playlist) {
      return true;
    }

    busyRef.current = true;
    setBusy(true);
    setActionError(null);
    try {
      await savePlaylist(db, next);
      setPlaylist(next);
      return true;
    } catch {
      setActionError(errorMessage);
      return false;
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const addSong = async (songId: string) => {
    await apply(
      (current) => addSongToPlaylist(current, songId),
      'Не удалось добавить песню в плейлист. Попробуйте ещё раз.',
    );
  };

  const moveSong = async (index: number, direction: -1 | 1) => {
    await apply(
      (current) => movePlaylistSong(current, index, index + direction),
      'Не удалось изменить порядок песен. Попробуйте ещё раз.',
    );
  };

  const removeSong = async (songId: string, title: string) => {
    if (busyRef.current) {
      return;
    }
    if (!window.confirm(`Убрать песню «${title}» из плейлиста?`)) {
      return;
    }
    await apply(
      (current) => removeSongFromPlaylist(current, songId),
      'Не удалось убрать песню из плейлиста. Попробуйте ещё раз.',
    );
  };

  const beginRename = () => {
    if (!playlist || busyRef.current) {
      return;
    }
    setNameDraft(playlist.name);
    setRenameError(null);
    setActionError(null);
    setRenaming(true);
  };

  const cancelRename = () => {
    setRenaming(false);
    setRenameError(null);
    if (playlist) {
      setNameDraft(playlist.name);
    }
  };

  const submitRename = async () => {
    const error = validatePlaylistName(nameDraft);
    if (error) {
      setRenameError(error);
      return;
    }

    const saved = await apply(
      (current) => renamePlaylist(current, nameDraft),
      'Не удалось переименовать плейлист. Попробуйте ещё раз.',
    );
    if (saved) {
      setRenaming(false);
      setRenameError(null);
    }
  };

  const removePlaylist = async () => {
    if (!playlist || busyRef.current) {
      return;
    }
    if (
      !window.confirm(
        `Удалить плейлист «${playlist.name}»? Песни останутся в библиотеке.`,
      )
    ) {
      return;
    }

    busyRef.current = true;
    setBusy(true);
    setActionError(null);
    try {
      await deletePlaylist(db, playlist.id);
      navigate(playlistsHref);
    } catch {
      setActionError('Не удалось удалить плейлист. Попробуйте ещё раз.');
      busyRef.current = false;
      setBusy(false);
    }
  };

  if (loadError) {
    return (
      <div class="card page-message" role="alert">
        <h1>Не удалось открыть плейлист</h1>
        <p>{loadError}</p>
        <div class="message-actions">
          <button
            class="btn btn--primary"
            type="button"
            onClick={() => void load()}
          >
            Повторить
          </button>
          <a class="btn btn--secondary" href={playlistsHref}>
            К плейлистам
          </a>
        </div>
      </div>
    );
  }

  if (playlist === undefined) {
    return (
      <div class="card page-message">
        <p class="muted" role="status">
          Загрузка плейлиста…
        </p>
      </div>
    );
  }

  if (playlist === null) {
    return (
      <div class="card page-message">
        <h1>Плейлист не найден</h1>
        <p>Возможно, он был удалён или ссылка устарела.</p>
        <div class="message-actions">
          <a class="btn btn--primary" href={playlistsHref}>
            К плейлистам
          </a>
        </div>
      </div>
    );
  }

  const songMap = new Map(songs.map((song) => [song.id, song]));
  const currentSongId = getPlaylistCurrentSongId(playlist);
  const currentSong = currentSongId ? songMap.get(currentSongId) : undefined;
  const availableSongs = songs.filter(
    (song) => !playlist.songIds.includes(song.id),
  );
  const filteredAvailableSongs = filterSongsBySearch(
    availableSongs,
    searchQuery,
  );

  return (
    <div class="playlist-page">
      <div class="page-top">
        <a class="back-link" href={playlistsHref}>
          ← Все плейлисты
        </a>
        <div class="view-actions">
          <button
            class="btn btn--secondary"
            type="button"
            disabled={busy || renaming}
            onClick={beginRename}
          >
            Переименовать
          </button>
          <button
            class="btn btn--danger"
            type="button"
            disabled={busy}
            onClick={() => void removePlaylist()}
          >
            Удалить
          </button>
        </div>
      </div>

      <header class="card playlist-header">
        <p class="eyebrow">Плейлист</p>
        <h1>{playlist.name}</h1>
        <p class="playlist-summary">
          Песен: {playlist.songIds.length}
          {currentSong ? ` · Текущая: ${currentSong.title}` : ''}
        </p>
        {currentSong && (
          <div class="playlist-open-current">
            <a
              class="btn btn--primary"
              href={playlistSongHref(playlist.id, currentSong.id)}
            >
              Открыть текущую песню
            </a>
          </div>
        )}

        {renaming && (
          <form
            class="playlist-rename-form"
            aria-label="Переименовать плейлист"
            onSubmit={(event) => {
              event.preventDefault();
              void submitRename();
            }}
          >
            <div class="field">
              <label for="playlist-edit-name">Новое название</label>
              <input
                id="playlist-edit-name"
                type="text"
                autocomplete="off"
                value={nameDraft}
                disabled={busy}
                onInput={(event) => {
                  setNameDraft(event.currentTarget.value);
                  if (renameError) {
                    setRenameError(null);
                  }
                }}
              />
            </div>
            {renameError && (
              <p class="field-error" role="alert">
                {renameError}
              </p>
            )}
            <div class="form-actions">
              <button
                class="btn btn--primary"
                type="submit"
                disabled={busy}
              >
                Сохранить
              </button>
              <button
                class="btn btn--secondary"
                type="button"
                disabled={busy}
                onClick={cancelRename}
              >
                Отмена
              </button>
            </div>
          </form>
        )}
      </header>

      {actionError && (
        <p class="inline-error" role="alert">
          {actionError}
        </p>
      )}

      <section class="card playlist-songs-card" aria-labelledby="playlist-songs-heading">
        <div class="card-head">
          <div>
            <p class="eyebrow">Состав</p>
            <h2 id="playlist-songs-heading">Песни плейлиста</h2>
          </div>
        </div>

        {playlist.songIds.length === 0 ? (
          <p class="muted">В плейлисте пока нет песен.</p>
        ) : (
          <ol class="playlist-song-list">
            {playlist.songIds.map((songId, index) => {
              const song = songMap.get(songId);
              const title = song?.title ?? 'Песня не найдена';
              const isCurrent = index === playlist.currentIndex;
              return (
                <li
                  class={`playlist-song-row${
                    isCurrent ? ' playlist-song-row--current' : ''
                  }`}
                  key={songId}
                >
                  <span class="playlist-song-index" aria-hidden="true">
                    {index + 1}
                  </span>
                  <div class="playlist-song-info">
                    <p class="playlist-song-title">{title}</p>
                    {song?.artist && (
                      <p class="song-artist">{song.artist}</p>
                    )}
                    {isCurrent && <span class="chip">Текущая</span>}
                  </div>
                  <div class="playlist-song-actions">
                    {song && (
                      <a
                        class="btn btn--primary"
                        href={playlistSongHref(playlist.id, song.id)}
                        aria-label={`Открыть песню «${song.title}»`}
                      >
                        Открыть
                      </a>
                    )}
                    <button
                      class="btn btn--secondary playlist-order-button"
                      type="button"
                      aria-label={`Переместить песню «${title}» выше`}
                      title="Выше"
                      disabled={busy || index === 0}
                      onClick={() => void moveSong(index, -1)}
                    >
                      ↑
                    </button>
                    <button
                      class="btn btn--secondary playlist-order-button"
                      type="button"
                      aria-label={`Переместить песню «${title}» ниже`}
                      title="Ниже"
                      disabled={
                        busy || index === playlist.songIds.length - 1
                      }
                      onClick={() => void moveSong(index, 1)}
                    >
                      ↓
                    </button>
                    <button
                      class="btn btn--danger"
                      type="button"
                      aria-label={`Убрать песню «${title}» из плейлиста`}
                      disabled={busy}
                      onClick={() => void removeSong(songId, title)}
                    >
                      Убрать
                    </button>
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </section>

      <section class="card playlist-add-card" aria-labelledby="playlist-add-heading">
        <div class="card-head">
          <div>
            <p class="eyebrow">Библиотека</p>
            <h2 id="playlist-add-heading">Добавить песни</h2>
          </div>
        </div>

        {songs.length === 0 ? (
          <>
            <p class="muted">В библиотеке пока нет песен.</p>
            <div class="message-actions">
              <a class="btn btn--secondary" href={libraryHref}>
                К песням
              </a>
            </div>
          </>
        ) : availableSongs.length === 0 ? (
          <p class="muted">Все песни из библиотеки уже в плейлисте.</p>
        ) : (
          <>
            <SongSearch
              id="playlist-add-search"
              query={searchQuery}
              onQueryChange={setSearchQuery}
              resultCount={filteredAvailableSongs.length}
              totalCount={availableSongs.length}
            />
            {filteredAvailableSongs.length > 0 && (
              <ul class="playlist-add-list">
                {filteredAvailableSongs.map((song) => (
                  <li class="playlist-add-row" key={song.id}>
                    <div class="playlist-song-info">
                      <p class="playlist-song-title">{song.title}</p>
                      {song.artist && (
                        <p class="song-artist">{song.artist}</p>
                      )}
                    </div>
                    <button
                      class="btn btn--secondary"
                      type="button"
                      aria-label={`Добавить песню «${song.title}» в плейлист`}
                      disabled={busy}
                      onClick={() => void addSong(song.id)}
                    >
                      Добавить
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </section>
    </div>
  );
}
