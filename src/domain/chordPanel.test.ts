import { describe, expect, it } from 'vitest';
import { buildViewChordItems, collectUniqueChords } from './chordPanel';

describe('панель аккордов песни', () => {
  it('собирает уникальные аккорды из всех секций в порядке первого появления', () => {
    const bodies = [
      '{c:yellow}[Am]Первый{/c} [C]второй [H]',
      '[Am][F#m7_1][C/G][Am]',
      '[H] и снова [Am]',
    ];

    expect(collectUniqueChords(bodies)).toEqual([
      'Am',
      'C',
      'F#m7_1',
      'C/G',
    ]);
  });

  it('возвращает пустой список, если аккордов в тексте нет', () => {
    expect(collectUniqueChords([''])).toEqual([]);
    expect(collectUniqueChords(['Текст без аккордов', '[H] [текст]'])).toEqual(
      [],
    );
  });

  it('различает варианты и обращения аккорда', () => {
    expect(
      collectUniqueChords(['[Am][Am_1][Am][C/G][C][C/G_2]']),
    ).toEqual(['Am', 'Am_1', 'C/G', 'C', 'C/G_2']);
  });

  it('строит подписи просмотра с транспонированием и схлопывает дубли', () => {
    expect(buildViewChordItems(['C#', 'Db', 'Am_1', 'Am'], 1)).toEqual([
      {
        sourceToken: 'C#',
        label: 'D',
        soundingToken: 'D',
      },
      {
        sourceToken: 'Am_1',
        label: 'A#m(1)',
        soundingToken: 'A#m_1',
      },
      {
        sourceToken: 'Am',
        label: 'A#m',
        soundingToken: 'A#m',
      },
    ]);
  });

  it('показывает вариант с номером в скобках и сохраняет исходный токен', () => {
    expect(buildViewChordItems(['Am_1', 'Am_1', 'Am'], 0, 'Am')).toEqual([
      {
        sourceToken: 'Am_1',
        label: 'Am(1)',
        soundingToken: 'Am_1',
      },
      {
        sourceToken: 'Am',
        label: 'Am',
        soundingToken: 'Am',
      },
    ]);
  });
});
