import { describe, expect, it } from 'vitest';
import {
  insertChordAtSelection,
  wrapSelectionAsChord,
  wrapSelectionWithColor,
} from './markupTools';

describe('инструменты разметки', () => {
  it('вставляет именованный аккорд в позицию курсора', () => {
    expect(insertChordAtSelection('Я помню', 2, 2, 'Am')).toEqual({
      value: 'Я [Am]помню',
      selectionStart: 6,
      selectionEnd: 6,
    });

    expect(insertChordAtSelection('', 0, 0, 'Am')).toEqual({
      value: '[Am]',
      selectionStart: 4,
      selectionEnd: 4,
    });
  });

  it('заменяет выделенный текст именованным аккордом', () => {
    expect(insertChordAtSelection('Привет мир', 0, 6, 'C/G')).toEqual({
      value: '[C/G] мир',
      selectionStart: 5,
      selectionEnd: 5,
    });
  });

  it('вставляет аккорд с вариантом и оставляет каретку после скобки', () => {
    expect(insertChordAtSelection('Текст', 5, 5, 'Am_1')).toEqual({
      value: 'Текст[Am_1]',
      selectionStart: 11,
      selectionEnd: 11,
    });
  });

  it('не меняет текст для пустого имени аккорда', () => {
    expect(insertChordAtSelection('Текст', 2, 4, '  ')).toEqual({
      value: 'Текст',
      selectionStart: 2,
      selectionEnd: 4,
    });
  });

  it('сохраняет прежнее поведение обёртки выделения', () => {
    expect(wrapSelectionAsChord('Текст', 0, 5).value).toBe('[Текст]');
    expect(wrapSelectionWithColor('Текст', 0, 5, 'yellow').value).toBe(
      '{c:yellow}Текст{/c}',
    );
  });
});
