import { describe, expect, it } from 'vitest';
import { buildSheetLayout } from './sheetLayout';

describe('раскладка листа', () => {
  it('группирует текст и следующий аккорд в одну колонку', () => {
    expect(buildSheetLayout('Привет [Am]мир')[0]).toEqual([
      {
        chord: null,
        text: [{ text: 'Привет ', color: null }],
      },
      {
        chord: { token: 'Am', color: null },
        text: [{ text: 'мир', color: null }],
      },
    ]);
  });

  it('разделяет соседние аккорды и сохраняет аккордовые строки', () => {
    expect(buildSheetLayout('[Am][F]Я')[0]).toEqual([
      { chord: { token: 'Am', color: null }, text: [] },
      {
        chord: { token: 'F', color: null },
        text: [{ text: 'Я', color: null }],
      },
    ]);

    expect(buildSheetLayout('[Am][F]')[0]).toEqual([
      { chord: { token: 'Am', color: null }, text: [] },
      { chord: { token: 'F', color: null }, text: [] },
    ]);
  });

  it('сохраняет цветовые фрагменты внутри колонки', () => {
    expect(buildSheetLayout('{c:yellow}[Am]Я{/c} помню')[0]).toEqual([
      {
        chord: { token: 'Am', color: 'yellow' },
        text: [
          { text: 'Я', color: 'yellow' },
          { text: ' помню', color: null },
        ],
      },
    ]);
  });

  it('сохраняет пустые строки и не разделяет широкий аккорд с его текстом', () => {
    const lines = buildSheetLayout('[Am]Я\n\n[C]Ты');
    expect(lines).toHaveLength(3);
    expect(lines[1]).toEqual([]);
    expect(lines[2]).toEqual([
      {
        chord: { token: 'C', color: null },
        text: [{ text: 'Ты', color: null }],
      },
    ]);

    expect(buildSheetLayout('[Cadd9]Я')[0]).toEqual([
      {
        chord: { token: 'Cadd9', color: null },
        text: [{ text: 'Я', color: null }],
      },
    ]);
  });
});

