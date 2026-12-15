import { drizzle as drizzlePg } from 'drizzle-orm/node-postgres';
import { drizzle as drizzlePglite } from 'drizzle-orm/pglite';
import { PGlite } from '@electric-sql/pglite';
import pg from 'pg';
import path from 'path';
import fs from 'fs';
import { env } from '../config/env.js';
import * as schema from './schema.js';

let dbInstance: any = null;
let pgPool: pg.Pool | null = null;
let pgliteInstance: PGlite | null = null;

export async function initDatabase() {
  if (dbInstance) return dbInstance;

  const isPgDriver = env.DATABASE_DRIVER === 'pg' && env.DATABASE_URL.startsWith('postgres');

  if (isPgDriver) {
    console.log(`[Database] Connecting to PostgreSQL at ${env.DATABASE_URL.replace(/:[^:@]+@/, ':***@')}`);
    pgPool = new pg.Pool({
      connectionString: env.DATABASE_URL,
      max: 10,
      idleTimeoutMillis: 30000,
    });
    dbInstance = drizzlePg(pgPool, { schema });
    console.log('[Database] PostgreSQL connection pool initialized.');
  } else if (env.NODE_ENV === 'test') {
    // Pure in-memory PGlite for isolated, deterministic, fast unit/integration tests
    pgliteInstance = new PGlite();
    await pgliteInstance.waitReady;
    dbInstance = drizzlePglite(pgliteInstance, { schema });
  } else {
    // Embedded PGlite mode (zero external database dependency, persistent local dev)
    const dataDir = path.resolve(process.cwd(), 'data', 'pglite');
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }
    // Clear stale PGlite lock files left behind by hard kills/restarts
    for (const lockFile of ['postmaster.pid', '.s.PGSQL.5432.lock.out']) {
      const lockPath = path.join(dataDir, lockFile);
      if (fs.existsSync(lockPath)) {
        try { fs.unlinkSync(lockPath); } catch {}
      }
    }
    console.log(`[Database] Initializing embedded PostgreSQL (PGlite) at ${dataDir}`);
    try {
      pgliteInstance = new PGlite(dataDir);
      await pgliteInstance.waitReady;
    } catch (pgErr) {
      const backupDir = `${dataDir}_backup_${Date.now()}`;
      console.warn(`[Database Warning] PGlite dir corrupted/locked, backing up to ${backupDir} and reinitializing cleanly.`);
      try { fs.renameSync(dataDir, backupDir); } catch {}
      fs.mkdirSync(dataDir, { recursive: true });
      pgliteInstance = new PGlite(dataDir);
      await pgliteInstance.waitReady;
    }
    dbInstance = drizzlePglite(pgliteInstance, { schema });
    console.log('[Database] Embedded PGlite engine ready.');
  }

  return dbInstance;
}

export function getDb() {
  if (!dbInstance) {
    throw new Error('Database not initialized. Call initDatabase() first.');
  }
  return dbInstance;
}

export async function closeDatabase() {
  if (pgPool) {
    await pgPool.end();
    pgPool = null;
  }
  if (pgliteInstance) {
    await pgliteInstance.close();
    pgliteInstance = null;
  }
  dbInstance = null;
  console.log('[Database] Connection closed.');
}

export { schema };

