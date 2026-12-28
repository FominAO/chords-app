import type { IDBPDatabase } from 'idb';
import type { GlobalSettings } from '../domain/types';
import type { ChordsDB } from './db';

export const GLOBAL_SETTINGS_KEY = 'global';
export const DEFAULT_GLOBAL_SETTINGS: GlobalSettings = {
  instrument: 'guitar',
};

export async function getGlobalSettings(
  db: IDBPDatabase<ChordsDB>,
): Promise<GlobalSettings> {
  return (
    (await db.get('settings', GLOBAL_SETTINGS_KEY)) ?? DEFAULT_GLOBAL_SETTINGS
  );
}

export async function ensureGlobalSettings(
  db: IDBPDatabase<ChordsDB>,
): Promise<GlobalSettings> {
  const existing = await db.get('settings', GLOBAL_SETTINGS_KEY);
  if (existing) {
    return existing;
  }

  const defaults = { ...DEFAULT_GLOBAL_SETTINGS };
  await db.put('settings', defaults, GLOBAL_SETTINGS_KEY);
  return defaults;
}

export async function saveGlobalSettings(
  db: IDBPDatabase<ChordsDB>,
  settings: GlobalSettings,
): Promise<void> {
  await db.put('settings', settings, GLOBAL_SETTINGS_KEY);
}

