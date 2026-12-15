import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { buildApp } from '../app.js';
import { initDatabase, closeDatabase } from '../database/index.js';
import { runMigrations } from '../database/migrate.js';
import { seedDatabase } from '../database/seed.js';
import { FastifyInstance } from 'fastify';

describe('Kuristra - Smart Sheep Monitoring Platform Test Suite', () => {
  let app: FastifyInstance;
  let authToken: string;
  let farmId: string;
  let testSheepId: string;
  let testDeviceId: string;

  beforeAll(async () => {
    await initDatabase();
    await runMigrations();
    await seedDatabase();
    app = await buildApp();
  });

  afterAll(async () => {
    await app.close();
    await closeDatabase();
  });

  it('1. GET /api/health returns healthy status and uptime', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/health',
    });
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.status).toBe('healthy');
    expect(body.version).toBe('1.0.0');
  });

  it('2. POST /api/auth/login succeeds with Kuristra admin credentials', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: {
        email: 'admin@kuristra.io',
        password: 'Password123!',
      },
    });
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.accessToken).toBeDefined();
    expect(body.user.role).toBe('SUPER_ADMIN');
    authToken = body.accessToken;
  });

  it('3. POST /api/auth/login fails on invalid password', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: {
        email: 'admin@kuristra.io',
        password: 'WrongPassword!',
      },
    });
    expect(res.statusCode).toBe(401);
  });

  it('4. GET /api/farms returns Kuristra Pastoral Facility', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/farms',
      headers: { authorization: `Bearer ${authToken}` },
    });
    expect(res.statusCode).toBe(200);
    const farms = JSON.parse(res.body);
    expect(farms.length).toBeGreaterThan(0);
    expect(farms[0].name).toContain('Kuristra');
    farmId = farms[0].id;
  });

  it('5. POST /api/devices registers an authentic ESP32-C3 collar', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/devices',
      headers: { authorization: `Bearer ${authToken}` },
      payload: {
        farmId,
        deviceSerial: 'ESP32-C3-KUR-001',
        model: 'ESP32-C3-ICM20948-TMP117',
        firmwareVersion: 'v1.2.0',
        mqttUsername: 'device_kur_001',
        mqttPassword: 'device_secure_token_123',
      },
    });
    expect(res.statusCode).toBe(201);
    const device = JSON.parse(res.body);
    expect(device.id).toBeDefined();
    expect(device.deviceSerial).toBe('ESP32-C3-KUR-001');
    testDeviceId = device.id;
  });

  it('6. POST /api/sheep registers an authentic sheep and pairs collar', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/sheep',
      headers: { authorization: `Bearer ${authToken}` },
      payload: {
        farmId,
        tagNumber: 'KUR-SHP-101',
        displayName: 'Aria',
        breed: 'Merino',
        gender: 'FEMALE',
        estimatedAgeMonths: 24,
        weightKg: 62.0,
        assignedDeviceId: testDeviceId,
        notes: 'Initial registered ewe for Kuristra facility',
      },
    });
    expect(res.statusCode).toBe(201);
    const newSheep = JSON.parse(res.body);
    expect(newSheep.id).toBeDefined();
    expect(newSheep.tagNumber).toBe('KUR-SHP-101');
    testSheepId = newSheep.id;
  });

  it('7. GET /api/sheep retrieves registered sheep with paired collar', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/sheep?farmId=${farmId}`,
      headers: { authorization: `Bearer ${authToken}` },
    });
    expect(res.statusCode).toBe(200);
    const data = JSON.parse(res.body);
    expect(data.data.length).toBe(1);
    expect(data.data[0].tagNumber).toBe('KUR-SHP-101');
    expect(data.data[0].deviceSerial).toBe('ESP32-C3-KUR-001');
  });

  it('8. GET /api/sheep/:id retrieves individual sheep profile', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/sheep/${testSheepId}`,
      headers: { authorization: `Bearer ${authToken}` },
    });
    expect(res.statusCode).toBe(200);
    const sheepProfile = JSON.parse(res.body);
    expect(sheepProfile.id).toBe(testSheepId);
    expect(sheepProfile.displayName).toBe('Aria');
    expect(sheepProfile.assignedDevice).toBeDefined();
  });

  it('9. GET /api/dashboard/overview returns real-time metrics for registered herd', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/dashboard/overview?farmId=${farmId}`,
      headers: { authorization: `Bearer ${authToken}` },
    });
    expect(res.statusCode).toBe(200);
    const overview = JSON.parse(res.body);
    expect(overview.summary.totalSheep).toBe(1);
    expect(overview.summary.activeSheep).toBe(1);
  });

  it('10. GET /api/history/months returns clean state when no historical months exist yet', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/history/months?farmId=${farmId}`,
      headers: { authorization: `Bearer ${authToken}` },
    });
    expect(res.statusCode).toBe(200);
    const months = JSON.parse(res.body);
    expect(Array.isArray(months)).toBe(true);
  });

  it('11. POST /api/reports/generate compiles a pristine monthly report', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/reports/generate',
      headers: { authorization: `Bearer ${authToken}` },
      payload: {
        farmId,
        reportingMonth: 11,
        reportingYear: 2026,
      },
    });
    expect(res.statusCode).toBe(201);
    const report = JSON.parse(res.body);
    expect(report.id).toBeDefined();
    expect(report.reportingMonth).toBe(11);

    // Test CSV export
    const csvRes = await app.inject({
      method: 'GET',
      url: `/api/reports/${report.id}/csv`,
      headers: { authorization: `Bearer ${authToken}` },
    });
    expect(csvRes.statusCode).toBe(200);
    expect(csvRes.headers['content-type']).toContain('text/csv');
  });

  it('12. GET /api/alerts retrieves alert list cleanly', async () => {
    const res = await app.inject({
      method: 'GET',
      url: `/api/alerts?farmId=${farmId}`,
      headers: { authorization: `Bearer ${authToken}` },
    });
    expect(res.statusCode).toBe(200);
    const alertsData = JSON.parse(res.body);
    expect(Array.isArray(alertsData.data)).toBe(true);
  });

  it('13. POST /api/telemetry/push detects stationary device kept in single place', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/telemetry/push',
      payload: {
        deviceSerial: 'LIVE-WATCH-01',
        sheepTag: 'KUR-LIVE-01',
        accelX: 0.01,
        accelY: -0.01,
        accelZ: 1.00, // 1.0g static gravity
        gyroX: 0.00,
        gyroY: 0.00,
        gyroZ: 0.00,
        temperatureCelsius: 24.5,
        batteryPercentage: 98,
      },
    });
    expect(res.statusCode).toBe(201);
    const data = JSON.parse(res.body);
    expect(data.success).toBe(true);
    expect(data.detectedActivity).toBe('RESTING');
    expect(data.motionState).toContain('Stationary');
    expect(data.device.status).toBe('ONLINE');
  });

  it('14. POST /api/telemetry/push detects simple and light movements', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/telemetry/push',
      payload: {
        deviceSerial: 'LIVE-WATCH-01',
        sheepTag: 'KUR-LIVE-01',
        accelX: 0.12, // light movement deviation
        accelY: 0.08,
        accelZ: 0.98,
        gyroX: 0.15, // subtle rotational nudge
        gyroY: 0.10,
        gyroZ: 0.05,
        temperatureCelsius: 25.2,
      },
    });
    expect(res.statusCode).toBe(201);
    const data = JSON.parse(res.body);
    expect(data.success).toBe(true);
    expect(['STANDING', 'GRAZING']).toContain(data.detectedActivity);
    expect(data.motionState).toContain('LIGHT MOVEMENT');
  });

  it('15. POST /api/telemetry/push detects sensor kept on table / collar lost (ambient temp & zero motion)', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/telemetry/push',
      payload: {
        deviceSerial: 'LOST-COLLAR-TEST',
        sheepTag: 'KUR-LOST-01',
        accelX: 0.002,
        accelY: -0.003,
        accelZ: 0.999, // Flat table rest
        gyroX: 0.000,
        gyroY: 0.000,
        gyroZ: 0.000,
        temperatureCelsius: 22.4, // Ambient room temperature
      },
    });
    expect(res.statusCode).toBe(201);
    const data = JSON.parse(res.body);
    expect(data.success).toBe(true);
    expect(data.motionState).toContain('SENSOR ON TABLE / COLLAR DETACHED');
  });

  it('16. GET /api/monitoring/stream/latest retrieves live telemetry stream', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/monitoring/stream/latest',
    });
    expect(res.statusCode).toBe(200);
    const records = JSON.parse(res.body);
    expect(Array.isArray(records)).toBe(true);
  });

  it('17. POST /api/telemetry/push detects sudden device fall & floor impact event', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/telemetry/push',
      payload: {
        deviceSerial: 'FALL-TEST-COLLAR',
        sheepTag: 'KUR-FALL-01',
        accelX: 1.95,
        accelY: 1.15,
        accelZ: 3.85, // High deceleration floor impact shock
        gyroX: 4.25,
        gyroY: 5.15,
        gyroZ: 3.10,
        temperatureCelsius: 22.8,
        isFallEvent: true,
      },
    });
    expect(res.statusCode).toBe(201);
    const data = JSON.parse(res.body);
    expect(data.success).toBe(true);
    expect(data.isFallDetected).toBe(true);
    expect(data.detectedActivity).toBe('DEVICE_FALLEN');
    expect(data.motionState).toContain('DROP');
  });
});
