import { initDatabase, getDb, closeDatabase } from './index.js';
import { sql } from 'drizzle-orm';
import { seedDatabase } from './seed.js';

export async function resetDatabase() {
  console.log('[Kuristra DB Reset] Wiping all data and resetting to pristine state...');
  const db = await initDatabase();

  const tables = [
    'monthly_reports',
    'alert_events',
    'alerts',
    'health_observations',
    'temperature_records',
    'activity_records',
    'telemetry',
    'battery_history',
    'device_status_history',
    'device_assignments',
    'devices',
    'sheep',
    'enclosures',
    'farm_members',
    'system_settings',
    'audit_logs',
    'notifications',
    'notification_preferences',
    'firmware_versions',
    'farms',
    'users',
  ];

  for (const table of tables) {
    try {
      await db.execute(sql.raw(`TRUNCATE TABLE ${table} CASCADE;`));
    } catch (e: any) {
      console.warn(`[Reset Note] Could not truncate ${table}: ${e.message}`);
    }
  }

  console.log('[Kuristra DB Reset] All tables truncated. Running clean seed...');
  await seedDatabase();
  console.log('[Kuristra DB Reset] Database reset complete!');
}

resetDatabase()
  .then(async () => {
    await closeDatabase();
    process.exit(0);
  })
  .catch((err) => {
    console.error('[Reset Error]', err);
    process.exit(1);
  });

