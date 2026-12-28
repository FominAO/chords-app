import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openAppDb } from './db';
import {
  DEFAULT_GLOBAL_SETTINGS,
  ensureGlobalSettings,
  getGlobalSettings,
  saveGlobalSettings,
} from './settingsRepository';

type TestDb = Awaited<ReturnType<typeof openAppDb>>;

let db!: TestDb;
let dbName = '';

function deleteDatabase(name: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(name);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
    request.onblocked = () =>
      reject(new Error(`Не удалось удалить тестовую базу ${name}`));
  });
}

beforeEach(async () => {
  dbName = `chords-app-test-${crypto.randomUUID()}`;
  db = await openAppDb(dbName);
});

afterEach(async () => {
  db.close();
  await deleteDatabase(dbName);
});

describe('глобальные настройки', () => {
  it('создаёт настройки по умолчанию и не перезаписывает сохранённые', async () => {
    expect(await getGlobalSettings(db)).toEqual(DEFAULT_GLOBAL_SETTINGS);
    expect(await ensureGlobalSettings(db)).toEqual(DEFAULT_GLOBAL_SETTINGS);

    await saveGlobalSettings(db, { instrument: 'piano' });
    expect(await getGlobalSettings(db)).toEqual({ instrument: 'piano' });
    expect(await ensureGlobalSettings(db)).toEqual({ instrument: 'piano' });
  });
});
