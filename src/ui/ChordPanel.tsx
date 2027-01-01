import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import {
  buildViewChordItems,
  type ChordPanelViewItem,
} from '../domain/chordPanel';
import { resolveChordVoicing } from '../domain/chordLibrary';
import { shouldUseFlats } from '../domain/keys';
import type {
  FrettedVoicing,
  Instrument,
  PianoVoicing,
  Song,
} from '../domain/types';
import { FretDiagram } from './FretDiagram';
import { PianoKeyboard } from './PianoKeyboard';

interface ChordPanelFrameProps {
  id: string;
  children: ComponentChildren;
  sticky?: boolean;
}

function ChordPanelFrame({ id, children, sticky = false }: ChordPanelFrameProps) {
  const [open, setOpen] = useState(true);
  const [stuck, setStuck] = useState(false);
  const panelRef = useRef<HTMLElement>(null);
  const headingId = `${id}-heading`;
  const bodyId = `${id}-body`;

  useEffect(() => {
    if (!sticky) {
      return;
    }
    const panel = panelRef.current;
    if (!panel) {
      return;
    }

    let frame: number | null = null;
    const viewport = window.visualViewport;
    const updateStuck = () => {
      frame = null;
      const viewportTop = Math.max(0, viewport?.offsetTop ?? 0);
      panel.style.setProperty(
        '--chord-panel-visual-top',
        `${viewportTop}px`,
      );
      const top = Number.parseFloat(window.getComputedStyle(panel).top);
      setStuck(
        Number.isFinite(top) &&
          panel.getBoundingClientRect().top <= top + 0.5,
      );
    };
    const scheduleUpdate = () => {
      if (frame === null) {
        frame = window.requestAnimationFrame(updateStuck);
      }
    };

    updateStuck();
    window.addEventListener('scroll', scheduleUpdate, { passive: true });
    window.addEventListener('resize', scheduleUpdate);
    viewport?.addEventListener('resize', scheduleUpdate);
    viewport?.addEventListener('scroll', scheduleUpdate);

    return () => {
      if (frame !== null) {
        window.cancelAnimationFrame(frame);
      }
      window.removeEventListener('scroll', scheduleUpdate);
      window.removeEventListener('resize', scheduleUpdate);
      viewport?.removeEventListener('resize', scheduleUpdate);
      viewport?.removeEventListener('scroll', scheduleUpdate);
      panel.style.removeProperty('--chord-panel-visual-top');
    };
  }, [sticky]);

  const className = [
    'card',
    'chord-panel',
    sticky ? 'chord-panel--editor' : 'chord-panel--view',
    stuck ? 'is-stuck' : '',
    open ? '' : 'is-collapsed',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <section
      ref={panelRef}
      class={className}
      aria-labelledby={headingId}
    >
      <h2 class="chord-panel-heading" id={headingId}>
        <button
          class="chord-panel-toggle"
          type="button"
          aria-expanded={open}
          aria-controls={bodyId}
          onClick={() => setOpen((current) => !current)}
        >
          <span
            class={`chord-panel-chevron${open ? '' : ' is-collapsed'}`}
            aria-hidden="true"
          />
          <span>Аккорды</span>
        </button>
      </h2>
      <div class="chord-panel-body" id={bodyId} hidden={!open}>
        {open ? children : null}
      </div>
    </section>
  );
}

interface EditorChordPanelProps {
  chords: readonly string[];
  insertionEnabled: boolean;
  onInsertChord: (token: string) => void;
}

export function EditorChordPanel({
  chords,
  insertionEnabled,
  onInsertChord,
}: EditorChordPanelProps) {
  return (
    <ChordPanelFrame id="editor-chord-panel" sticky>
      {chords.length === 0 ? (
        <p class="chord-panel-empty muted">
          В тексте песни пока нет аккордов.
        </p>
      ) : (
        <>
          <div
            class="chord-panel-chips"
            role="group"
            aria-label="Аккорды песни для вставки"
          >
            {chords.map((token) => (
              <button
                class="btn btn--secondary chord-panel-chip"
                type="button"
                key={token}
                disabled={!insertionEnabled}
                aria-label={`Вставить аккорд ${token}`}
                onPointerDown={(event) => {
                  if (event.isPrimary && event.button === 0) {
                    event.preventDefault();
                  }
                }}
                onMouseDown={(event) => {
                  if (event.button === 0) {
                    event.preventDefault();
                  }
                }}
                onClick={() => onInsertChord(token)}
              >
                {token}
              </button>
            ))}
          </div>
          {!insertionEnabled && (
            <p class="chord-panel-hint">
              Установите курсор в поле «Текст и аккорды», чтобы вставлять
              аккорды.
            </p>
          )}
        </>
      )}
    </ChordPanelFrame>
  );
}

interface ViewChordPanelProps {
  chords: readonly string[];
  transpose: number;
  originalKey?: string;
  customChords: Song['customChords'];
  instrument: Instrument;
  onChordClick: (token: string) => void;
}

function chordPanelCard(
  item: ChordPanelViewItem,
  instrument: Instrument,
  customChords: Song['customChords'],
  preferFlats: boolean,
  onChordClick: (token: string) => void,
) {
  const resolved = resolveChordVoicing(
    customChords,
    item.soundingToken,
    instrument,
  );
  const voicing = resolved.voicing;

  return (
    <article class="chord-panel-card" key={item.sourceToken}>
      <button
        class="chord-panel-card-name"
        type="button"
        aria-label={`Открыть аккорд ${item.label}`}
        onClick={() => onChordClick(item.sourceToken)}
      >
        {item.label}
      </button>
      <div class="chord-panel-card-visual">
        {voicing ? (
          instrument === 'piano' ? (
            <PianoKeyboard
              notes={(voicing as PianoVoicing).notes}
              preferFlats={preferFlats}
              label={`Клавиатура: ${item.label}`}
            />
          ) : (
            <FretDiagram
              notes={(voicing as FrettedVoicing).notes}
              instrument={instrument}
              label={item.label}
            />
          )
        ) : (
          <span class="chord-panel-card-empty">
            Аппликатура не задана
          </span>
        )}
      </div>
      {resolved.isFallback && resolved.requestedVariant !== undefined && (
        <p class="chord-panel-card-status">
          вариант ({resolved.requestedVariant}) не задан
        </p>
      )}
    </article>
  );
}

export function ViewChordPanel({
  chords,
  transpose,
  originalKey,
  customChords,
  instrument,
  onChordClick,
}: ViewChordPanelProps) {
  const items = buildViewChordItems(chords, transpose, originalKey);
  if (items.length === 0) {
    return null;
  }

  const preferFlats = shouldUseFlats(originalKey, transpose);

  return (
    <ChordPanelFrame id="view-chord-panel">
      <div
        class={`chord-panel-grid${
          instrument === 'piano' ? ' chord-panel-grid--piano' : ''
        }`}
      >
        {items.map((item) =>
          chordPanelCard(
            item,
            instrument,
            customChords,
            preferFlats,
            onChordClick,
          ),
        )}
      </div>
    </ChordPanelFrame>
  );
}
