import { useMigrations } from 'drizzle-orm/expo-sqlite/migrator';
import { db } from '../db/client';
// @ts-ignore
import migrations from '../../drizzle/migrations.js';

export function useDatabase() {
  const { success, error } = useMigrations(db, migrations);

  return {
    isReady: success,
    error: error ? error.message : null,
  };
}
