import { describe, expect, it } from 'vitest';
import { parseMarkup } from './markup';

describe('разметка песни', () => {
  it('привязывает аккорды к тексту и поддерживает аккордовые строки', () => {
    expect(parseMarkup('[Am]Я помню [C]чудное')[0]).toEqual([
      { kind: 'chord', token: 'Am', color: null },
      { kind: 'text', text: 'Я помню ', color: null },
      { kind: 'chord', token: 'C', color: null },
      { kind: 'text', text: 'чудное', color: null },
    ]);

    expect(parseMarkup('[Am][F][C][G]')[0]).toEqual([
      { kind: 'chord', token: 'Am', color: null },
      { kind: 'chord', token: 'F', color: null },
      { kind: 'chord', token: 'C', color: null },
      { kind: 'chord', token: 'G', color: null },
    ]);
  });

  it('поддерживает цвет вокруг текста и аккорда', () => {
    expect(parseMarkup('{c:yellow}Припев: [Am]это{/c} [C]важно')[0]).toEqual([
      { kind: 'text', text: 'Припев: ', color: 'yellow' },
      { kind: 'chord', token: 'Am', color: 'yellow' },
      { kind: 'text', text: 'это', color: 'yellow' },
      { kind: 'text', text: ' ', color: null },
      { kind: 'chord', token: 'C', color: null },
      { kind: 'text', text: 'важно', color: null },
    ]);
  });

  it('не ломается на неизвестных и некорректных конструкциях', () => {
    expect(parseMarkup('[H] x [Am]')[0]).toEqual([
      { kind: 'text', text: '[H] x ', color: null },
      { kind: 'chord', token: 'Am', color: null },
    ]);
    expect(parseMarkup('{c:neon}x{/c} [Am]y')[0]).toEqual([
      { kind: 'text', text: '{c:neon}x{/c} ', color: null },
      { kind: 'chord', token: 'Am', color: null },
      { kind: 'text', text: 'y', color: null },
    ]);
    expect(parseMarkup('[Am')[0]).toEqual([
      { kind: 'text', text: '[Am', color: null },
    ]);
    expect(parseMarkup('{c:blue}текст')[0]).toEqual([
      { kind: 'text', text: 'текст', color: 'blue' },
    ]);
  });
});

