import { initDatabase, getDb, closeDatabase, schema } from './index.js';
import argon2 from 'argon2';
import { sql } from 'drizzle-orm';

export async function seedDatabase() {
  console.log('[Kuristra Seed] Seeding clean baseline configuration...');
  const db = await initDatabase();

  // Check if users already exist
  const existingUsers = await db.select().from(schema.users).limit(1);
  if (existingUsers.length > 0) {
    console.log('[Kuristra Seed] Baseline configuration already present. Skipping.');
    return;
  }

  const defaultPassword = 'Password123!';
  const passwordHash = await argon2.hash(defaultPassword);

  // 1. Initial Kuristra Platform Users (Super Admin, Farm Admin, Manager, Vet, Worker)
  console.log('[Kuristra Seed] Creating initial authorized users...');
  const [superAdmin] = await db.insert(schema.users).values({
    email: 'admin@kuristra.io',
    passwordHash,
    fullName: 'System Administrator (Super Admin)',
    role: 'SUPER_ADMIN',
  }).returning();

  const [farmAdmin] = await db.insert(schema.users).values({
    email: 'farmadmin@kuristra.io',
    passwordHash,
    fullName: 'Kuristra Farm Administrator',
    role: 'FARM_ADMIN',
  }).returning();

  const [farmManager] = await db.insert(schema.users).values({
    email: 'manager@kuristra.io',
    passwordHash,
    fullName: 'Livestock Operations Manager',
    role: 'FARM_MANAGER',
  }).returning();

  const [vetViewer] = await db.insert(schema.users).values({
    email: 'vet@kuristra.io',
    passwordHash,
    fullName: 'Veterinary Clinical Consultant',
    role: 'VETERINARY_VIEWER',
  }).returning();

  const [farmWorker] = await db.insert(schema.users).values({
    email: 'worker@kuristra.io',
    passwordHash,
    fullName: 'Field Pastoral Operator',
    role: 'FARM_WORKER',
  }).returning();

  // 2. Initial Farm Facility
  console.log('[Kuristra Seed] Registering Kuristra facility...');
  const [demoFarm] = await db.insert(schema.farms).values({
    name: 'Kuristra Pastoral Facility',
    code: 'KUR-01',
    location: 'Nilgiris Highlands, Tamil Nadu, India',
    latitude: 11.4102,
    longitude: 76.6950,
    timezone: 'Asia/Kolkata',
    notes: 'Kuristra central pastoral monitoring and grazing facility.',
  }).returning();

  // 3. Add Members to Farm
  await db.insert(schema.farmMembers).values([
    { farmId: demoFarm.id, userId: farmAdmin.id, roleInFarm: 'FARM_ADMIN' },
    { farmId: demoFarm.id, userId: farmManager.id, roleInFarm: 'FARM_MANAGER' },
    { farmId: demoFarm.id, userId: vetViewer.id, roleInFarm: 'VETERINARY_VIEWER' },
    { farmId: demoFarm.id, userId: farmWorker.id, roleInFarm: 'FARM_WORKER' },
  ]);

  // 4. Initial Grazing Enclosures
  console.log('[Kuristra Seed] Setting up paddock boundaries...');
  await db.insert(schema.enclosures).values([
    {
      farmId: demoFarm.id,
      name: 'North Pasture Paddock',
      description: 'Main grazing pasture with perennial rye grass.',
      capacity: 50,
      boundaryCoordinates: [
        { lat: 11.4110, lng: 76.6940 },
        { lat: 11.4130, lng: 76.6955 },
        { lat: 11.4120, lng: 76.6970 },
        { lat: 11.4100, lng: 76.6950 },
      ],
    },
    {
      farmId: demoFarm.id,
      name: 'South Meadow',
      description: 'Sheltered grazing area with water trough access.',
      capacity: 35,
    },
    {
      farmId: demoFarm.id,
      name: 'Covered Barn & Health Pen',
      description: 'Active weather shelter and inspection pen.',
      capacity: 20,
    },
  ]);

  // 5. System Settings
  console.log('[Kuristra Seed] Setting up default telemetry thresholds...');
  await db.insert(schema.systemSettings).values({
    farmId: demoFarm.id,
    tempWarningMinCelsius: 37.8,
    tempWarningMaxCelsius: 40.0,
    tempCriticalMinCelsius: 36.5,
    tempCriticalMaxCelsius: 41.0,
    inactivityThresholdMinutes: 180,
    deviceOfflineThresholdSeconds: 120,
    lowBatteryThresholdPercentage: 20,
    alertCooldownMinutes: 45,
    timezone: 'Asia/Kolkata',
    rawTelemetryRetentionDays: 30,
    summaryRetentionMonths: 36,
  });

  // 6. Registered Firmware
  await db.insert(schema.firmwareVersions).values([
    {
      versionTag: 'v1.0.0',
      description: 'Initial deployment firmware for ESP32-C3 collar units.',
    },
    {
      versionTag: 'v1.2.0',
      description: 'Kuristra low-power firmware with offline ring buffer recovery.',
    },
  ]);

  // NOTE: Zero fake sheep, zero fake devices, zero fake telemetry, zero fake alerts, and zero fake monthly reports!
  console.log('[Kuristra Seed] Initial clean configuration initialized successfully with ZERO fake data.');
}

// Allow direct CLI execution
const isMain = process.argv[1] && process.argv[1].replace(/\\/g, '/').includes('seed');
if (isMain) {
  seedDatabase()
    .then(async () => {
      await closeDatabase();
      process.exit(0);
    })
    .catch((err) => {
      console.error('[Seed Error]', err);
      process.exit(1);
    });
}
