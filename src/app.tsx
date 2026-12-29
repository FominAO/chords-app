import { useEffect, useState } from 'preact/hooks';
import type { AppDatabase } from './data/db';
import { openAppDb, requestPersistentStorage } from './data/db';
import {
  ensureGlobalSettings,
  saveGlobalSettings,
} from './data/settingsRepository';
import type { GlobalSettings, Instrument } from './domain/types';
import { LibraryPage } from './ui/LibraryPage';
import { PlaylistPage } from './ui/PlaylistPage';
import { PlaylistsPage } from './ui/PlaylistsPage';
import { SongEditPage } from './ui/SongEditPage';
import { SongViewPage } from './ui/SongViewPage';
import {
  libraryHref,
  playlistsHref,
  useHashRoute,
  type AppRoute,
} from './ui/router';

function activeSection(route: AppRoute): 'songs' | 'playlists' | null {
  if (route.name === 'library') {
    return 'songs';
  }
  if (route.name === 'playlists' || route.name === 'playlist') {
    return 'playlists';
  }
  if (route.name === 'song' || route.name === 'edit') {
    return route.playlistId ? 'playlists' : 'songs';
  }
  return null;
}

export function App() {
  const route = useHashRoute();
  const [db, setDb] = useState<AppDatabase | null>(null);
  const [globalSettings, setGlobalSettings] = useState<GlobalSettings | null>(
    null,
  );
  const [bootError, setBootError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let database: AppDatabase | null = null;

    const boot = async () => {
      try {
        database = await openAppDb();
        const settings = await ensureGlobalSettings(database);
        void requestPersistentStorage();
        if (!cancelled) {
          setDb(database);
          setGlobalSettings(settings);
        }
      } catch {
        if (!cancelled) {
          setBootError(
            'Не удалось открыть локальное хранилище. Проверьте, что браузер разрешает IndexedDB.',
          );
        }
      }
    };

    void boot();

    return () => {
      cancelled = true;
      database?.close();
    };
  }, []);

  const changeInstrument = async (nextInstrument: Instrument) => {
    if (!db || !globalSettings) {
      throw new Error('Настройки ещё не загружены.');
    }
    if (globalSettings.instrument === nextInstrument) {
      return;
    }

    const next = { ...globalSettings, instrument: nextInstrument };
    await saveGlobalSettings(db, next);
    setGlobalSettings(next);
  };

  let content;
  const section = activeSection(route);

  if (bootError) {
    content = (
      <div class="card page-message" role="alert">
        <h1>Хранилище недоступно</h1>
        <p>{bootError}</p>
        <div class="message-actions">
          <button
            class="btn btn--primary"
            type="button"
            onClick={() => window.location.reload()}
          >
            Перезагрузить
          </button>
        </div>
      </div>
    );
  } else if (!db || !globalSettings) {
    content = (
      <div class="card page-message">
        <p class="muted" role="status">
          Загрузка приложения…
        </p>
      </div>
    );
  } else {
    switch (route.name) {
      case 'library':
        content = <LibraryPage db={db} />;
        break;
      case 'playlists':
        content = <PlaylistsPage db={db} />;
        break;
      case 'playlist':
        content = (
          <PlaylistPage
            key={route.playlistId}
            db={db}
            playlistId={route.playlistId}
          />
        );
        break;
      case 'song':
        content = (
          <SongViewPage
            key={`${route.playlistId ?? ''}:${route.songId}`}
            db={db}
            songId={route.songId}
            playlistId={route.playlistId}
            instrument={globalSettings.instrument}
            onInstrumentChange={changeInstrument}
          />
        );
        break;
      case 'edit':
        content = (
          <SongEditPage
            key={`${route.playlistId ?? ''}:${route.songId}`}
            db={db}
            songId={route.songId}
            playlistId={route.playlistId}
            instrument={globalSettings.instrument}
            onInstrumentChange={changeInstrument}
          />
        );
        break;
      case 'notFound':
        content = (
          <div class="card page-message">
            <h1>Страница не найдена</h1>
            <p>Проверьте адрес или вернитесь к списку песен.</p>
            <div class="message-actions">
              <a class="btn btn--primary" href={libraryHref}>
                К песням
              </a>
            </div>
          </div>
        );
        break;
    }
  }

  return (
    <div class="app">
      <header class="topbar">
        <div class="topbar-inner">
          <a class="brand" href={libraryHref}>
            <img
              class="brand-mark"
              src="./icons/icon-192.png"
              alt=""
              width="32"
              height="32"
            />
            <span>Аккорды</span>
          </a>
          <nav class="topbar-nav" aria-label="Разделы">
            <a
              class="topbar-link"
              href={libraryHref}
              aria-current={section === 'songs' ? 'page' : undefined}
            >
              Песни
            </a>
            <a
              class="topbar-link"
              href={playlistsHref}
              aria-current={section === 'playlists' ? 'page' : undefined}
            >
              Плейлисты
            </a>
          </nav>
        </div>
      </header>
      <main class="page">{content}</main>
    </div>
  );
}
