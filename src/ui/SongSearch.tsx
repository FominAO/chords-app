import { useRef } from 'preact/hooks';
import { normalizeSearchQuery } from '../domain/search';

interface SongSearchProps {
  id: string;
  query: string;
  onQueryChange: (query: string) => void;
  resultCount: number;
  totalCount: number;
}

export function SongSearch({
  id,
  query,
  onQueryChange,
  resultCount,
  totalCount,
}: SongSearchProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const hasActiveQuery = normalizeSearchQuery(query).length > 0;

  const clear = () => {
    onQueryChange('');
    window.requestAnimationFrame(() => {
      inputRef.current?.focus();
    });
  };

  return (
    <form
      class="song-search"
      role="search"
      aria-label="Поиск песен"
      onSubmit={(event) => event.preventDefault()}
    >
      <div class="field">
        <label for={`${id}-input`}>Поиск</label>
        <div class="song-search-row">
          <input
            ref={inputRef}
            id={`${id}-input`}
            type="search"
            name={`${id}-query`}
            placeholder="Название или исполнитель"
            autocomplete="off"
            spellcheck={false}
            value={query}
            onInput={(event) => onQueryChange(event.currentTarget.value)}
          />
          {query.length > 0 && (
            <button
              class="btn btn--secondary song-search-clear"
              type="button"
              aria-label="Очистить поиск"
              onClick={clear}
            >
              Очистить
            </button>
          )}
        </div>
      </div>
      {hasActiveQuery && (
        <p class="song-search-status" role="status">
          {resultCount === 0
            ? 'Ничего не найдено'
            : `Найдено: ${resultCount} из ${totalCount}`}
        </p>
      )}
    </form>
  );
}
