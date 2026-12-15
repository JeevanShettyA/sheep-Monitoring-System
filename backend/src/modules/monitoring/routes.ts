import { FastifyPluginAsync } from 'fastify';
import { getDb, schema } from '../../database/index.js';
import { sql } from 'drizzle-orm';
import { wsHub } from '../../websocket/index.js';
import fs from 'fs';
import path from 'path';

const DATASET_CSV_PATH = path.resolve(process.cwd(), 'data', 'raw_telemetry_dataset.csv');
let datasetHeaderEnsured = false;

function appendRawDatasetCsv(rowLine: string) {
  try {
    if (!datasetHeaderEnsured) {
      const dir = path.dirname(DATASET_CSV_PATH);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      if (!fs.existsSync(DATASET_CSV_PATH)) {
        const header = 'timestamp_utc,device_serial,sheep_tag,seq,ax,ay,az,gx,gy,gz,accel_mag_g,gyro_mag_rad,dynamic_mov,accel_std,gyro_std,jerk_g_s,pitch_deg,roll_deg,temp_c,wifi_rssi,activity,fall_phase,is_buffered\n';
        fs.writeFileSync(DATASET_CSV_PATH, header, 'utf8');
      }
      datasetHeaderEnsured = true;
    }
    fs.promises.appendFile(DATASET_CSV_PATH, rowLine, 'utf8').catch(() => {});
  } catch {}
}

function calcStd(values: number[]): number {
  if (values.length < 2) return 0;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance = values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / values.length;
  return Math.sqrt(variance);
}

interface DeviceKinematicHistory {
  lastTimestamp: number;
  lastAx: number;
  lastAy: number;
  lastAz: number;
  lastAccelMag: number;
  lastRoll: number;
  lastPitch: number;
  lastDynamic: number;
  accelWindow: number[];
  gyroWindow: number[];
  freeFallDetectedAt?: number;
  impactTimestamp?: number;
  fallAlertTriggeredAt?: number;
}
const deviceKinematicsCache = new Map<string, DeviceKinematicHistory>();

// High-throughput In-Memory Caches for 32Hz-64Hz Ingestion
interface ProvisionedEntityCache {
  farmId: string;
  device: any;
  sheep: any;
  lastUpdated: number;
}
const entityResolutionCache = new Map<string, ProvisionedEntityCache>();
const alertCooldownCache = new Map<string, number>();
const deviceStateUpdateThrottle = new Map<string, number>();
const latestSheepLiveCache = new Map<string, any>();

export const monitoringRoutes: FastifyPluginAsync = async (fastify) => {
  // GET /api/dashboard/overview - Complete dashboard metrics with real DB aggregation + safe fallback
  fastify.get('/overview', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    try {
      const farmId = (request.query as { farmId?: string }).farmId || request.user?.farmId;
      const db = getDb();
      const farmFilter = farmId ? sql`farm_id = ${farmId}` : sql`1=1`;

      // 1. Sheep Counts
      const sheepStats: any = await db.execute(sql`
        SELECT 
          COUNT(*)::int as total,
          COUNT(CASE WHEN monitoring_status = 'ACTIVE' THEN 1 END)::int as active,
          COUNT(CASE WHEN monitoring_status != 'ACTIVE' THEN 1 END)::int as inactive
        FROM sheep
        WHERE ${farmFilter} AND is_archived = false
      `);
      const sheepCount = (sheepStats as any).rows?.[0] || sheepStats[0] || { total: 0, active: 0, inactive: 0 };

      // 2. Devices Counts
      const deviceStats: any = await db.execute(sql`
        SELECT 
          COUNT(*)::int as total,
          COUNT(CASE WHEN connectivity_status = 'ONLINE' THEN 1 END)::int as online,
          COUNT(CASE WHEN connectivity_status != 'ONLINE' THEN 1 END)::int as offline,
          COUNT(CASE WHEN battery_percentage <= 20 THEN 1 END)::int as low_battery
        FROM devices
        WHERE ${farmFilter}
      `);
      const devCount = (deviceStats as any).rows?.[0] || deviceStats[0] || { total: 0, online: 0, offline: 0, low_battery: 0 };

      // 3. Alerts Count & Active Alerts
      const alertsStats: any = await db.execute(sql`
        SELECT 
          COUNT(CASE WHEN is_resolved = false THEN 1 END)::int as unresolved,
          COUNT(CASE WHEN is_resolved = false AND severity = 'CRITICAL' THEN 1 END)::int as critical,
          COUNT(CASE WHEN is_resolved = false AND severity = 'HIGH' THEN 1 END)::int as high
        FROM alerts
        WHERE ${farmFilter}
      `);
      const alertCount = (alertsStats as any).rows?.[0] || alertsStats[0] || { unresolved: 0, critical: 0, high: 0 };

      // 4. Latest Unresolved Alerts
      const latestAlerts = await db.select().from(schema.alerts)
        .where(farmId ? sql`farm_id = ${farmId} AND is_resolved = false` : sql`is_resolved = false`)
        .orderBy(sql`triggered_at DESC`)
        .limit(5);

      // 5. Real Activity Distribution (latest activity per sheep or recent records)
      let activityDistribution: any[] = [];
      try {
        const actDistRes: any = await db.execute(sql`
          SELECT activity, COUNT(*)::int as count, ROUND(AVG(movement_intensity)::numeric, 2)::float as avg_intensity
          FROM activity_records
          WHERE ${farmFilter}
          GROUP BY activity
          ORDER BY count DESC
          LIMIT 8
        `);
        activityDistribution = (actDistRes as any).rows || actDistRes || [];
      } catch {
        activityDistribution = [];
      }

      // 6. Real Temperature Trends (recent readings)
      let temperatureTrends: any[] = [];
      try {
        const tempTrendRes: any = await db.execute(sql`
          SELECT 
            to_char(timestamp, 'HH24:MI') as time,
            ROUND(AVG(temperature_celsius)::numeric, 2)::float as "avgTemp",
            ROUND(MIN(temperature_celsius)::numeric, 2)::float as "minTemp",
            ROUND(MAX(temperature_celsius)::numeric, 2)::float as "maxTemp"
          FROM temperature_records
          WHERE ${farmFilter} AND is_valid = true
          GROUP BY to_char(timestamp, 'HH24:MI')
          ORDER BY time DESC
          LIMIT 12
        `);
        temperatureTrends = ((tempTrendRes as any).rows || tempTrendRes || []).reverse();
      } catch {
        temperatureTrends = [];
      }

      return reply.send({
        summary: {
          totalSheep: sheepCount.total ?? 0,
          activeSheep: sheepCount.active ?? 0,
          inactiveSheep: sheepCount.inactive ?? 0,
          onlineDevices: devCount.online ?? 0,
          offlineDevices: devCount.offline ?? 0,
          lowBatteryDevices: devCount.low_battery ?? 0,
          unresolvedAlerts: alertCount.unresolved ?? 0,
          criticalAlerts: alertCount.critical ?? 0,
          highAlerts: alertCount.high ?? 0,
        },
        activityDistribution,
        temperatureTrends,
        latestAlerts: latestAlerts || [],
        latestTelemetryReadings: [],
      });
    } catch (err: any) {
      console.warn('[Overview Safe Fallback]', err?.message);
      return reply.send({
        summary: {
          totalSheep: 0,
          activeSheep: 0,
          inactiveSheep: 0,
          onlineDevices: 0,
          offlineDevices: 0,
          lowBatteryDevices: 0,
          unresolvedAlerts: 0,
          criticalAlerts: 0,
          highAlerts: 0,
        },
        activityDistribution: [],
        temperatureTrends: [],
        latestAlerts: [],
        latestTelemetryReadings: [],
      });
    }
  });

  // GET /api/monitoring/live - Fast real-time state of every sheep in the herd
  fastify.get('/live', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    try {
      const farmId = (request.query as { farmId?: string }).farmId || request.user?.farmId;
      const db = getDb();
      const farmFilter = farmId ? sql`s.farm_id = ${farmId}` : sql`1=1`;

      const liveData = await db.execute(sql`
        WITH latest_activity AS (
          SELECT DISTINCT ON (sheep_id) sheep_id, activity, movement_intensity, timestamp
          FROM activity_records
          ORDER BY sheep_id, timestamp DESC
        ),
        latest_temp AS (
          SELECT DISTINCT ON (sheep_id) sheep_id, temperature_celsius, is_valid
          FROM temperature_records
          ORDER BY sheep_id, timestamp DESC
        ),
        latest_alert AS (
          SELECT DISTINCT ON (sheep_id) sheep_id, severity, title
          FROM alerts
          WHERE is_resolved = false
          ORDER BY sheep_id, triggered_at DESC
        )
        SELECT 
          s.id as "sheepId",
          s.tag_number as "tagNumber",
          s.display_name as "displayName",
          s.breed,
          s.monitoring_status as "monitoringStatus",
          e.name as "enclosureName",
          d.device_serial as "deviceSerial",
          d.battery_percentage as "batteryPercentage",
          d.battery_voltage as "batteryVoltage",
          COALESCE(d.connectivity_status, 'OFFLINE') as "connectivityStatus",
          d.last_seen_at as "lastCommunicationTime",
          d.wifi_rssi as "wifiRssi",
          la.activity as "currentActivity",
          la.movement_intensity as "movementIntensity",
          lt.temperature_celsius as "lastTemperature",
          lt.is_valid as "temperatureSensorValid",
          al.severity as "latestAlertSeverity",
          al.title as "latestAlertTitle"
        FROM sheep s
        LEFT JOIN enclosures e ON s.enclosure_id = e.id
        LEFT JOIN device_assignments da ON s.id = da.sheep_id AND da.is_active = true
        LEFT JOIN devices d ON da.device_id = d.id
        LEFT JOIN latest_activity la ON s.id = la.sheep_id
        LEFT JOIN latest_temp lt ON s.id = lt.sheep_id
        LEFT JOIN latest_alert al ON s.id = al.sheep_id
        WHERE ${farmFilter} AND s.is_archived = false
        ORDER BY s.tag_number ASC, s.display_name ASC
      `);

      const rows: any[] = (liveData as any).rows || liveData || [];
      // Merge ultra-fresh in-memory telemetry cache (< 0.05ms)
      const enriched = rows.map((row) => {
        const cached = latestSheepLiveCache.get(row.sheepId);
        if (!cached) return row;
        return {
          ...row,
          connectivityStatus: cached.connectivityStatus ?? row.connectivityStatus,
          lastCommunicationTime: cached.timestamp ?? row.lastCommunicationTime,
          currentActivity: cached.activity ?? row.currentActivity,
          movementIntensity: cached.movementIntensity ?? row.movementIntensity,
          lastTemperature: cached.temperatureCelsius ?? row.lastTemperature,
          batteryPercentage: cached.batteryPercentage ?? row.batteryPercentage,
          wifiRssi: cached.wifiRssi ?? row.wifiRssi,
          accelMagnitude: cached.accelMagnitude ?? 1.0,
          motionState: cached.motionState ?? null,
          isFallDetected: cached.isFallDetected ?? false,
        };
      });

      return reply.send(enriched);
    } catch (err: any) {
      console.warn('[Live Monitoring Error]', err?.message);
      return reply.send([]);
    }
  });

  // GET /api/monitoring/stream/latest - Detailed telemetry log for live monitoring ledger
  fastify.get('/stream/latest', async (request, reply) => {
    const db = getDb();
    const rows: any = await db.execute(sql`
      SELECT 
        t.id,
        t.timestamp,
        t.sequence_number as "sequenceNumber",
        s.tag_number as "sheepTag",
        s.display_name as "sheepName",
        d.device_serial as "deviceSerial",
        t.accel_x as "accelX",
        t.accel_y as "accelY",
        t.accel_z as "accelZ",
        t.gyro_x as "gyroX",
        t.gyro_y as "gyroY",
        t.gyro_z as "gyroZ",
        t.accel_magnitude as "accelMagnitude",
        t.gyro_magnitude as "gyroMagnitude",
        t.movement_intensity as "movementIntensity",
        t.pitch,
        t.roll,
        t.temperature_celsius as "temperatureCelsius",
        t.battery_percentage as "batteryPercentage",
        t.battery_voltage as "batteryVoltage",
        t.wifi_rssi as "wifiRssi",
        COALESCE(
          (SELECT activity FROM activity_records WHERE sheep_id = t.sheep_id AND timestamp = t.timestamp LIMIT 1),
          'RESTING'
        ) as "detectedActivity"
      FROM telemetry t
      JOIN sheep s ON t.sheep_id = s.id
      JOIN devices d ON t.device_id = d.id
      ORDER BY t.timestamp DESC
      LIMIT 15
    `);
    const records = (rows as any).rows || rows;
    return reply.send(records);
  });

  // POST /api/telemetry/push & /api/monitoring/telemetry/push - Real-time push endpoint
  const handleTelemetryPush = async (request: any, reply: any) => {
    try {
      const db = getDb();
      const body = request.body as any;

      if (!body) {
        return reply.status(400).send({ error: 'Missing telemetry payload' });
      }

      // 1. Resolve Farm, Device, and Sheep from In-Memory Fast-Path Cache (< 0.05ms)
      const deviceSerial = body.deviceSerial || body.deviceId || 'ESP32-COLLAR-01';
      const sheepTag = body.sheepTag || body.tagNumber || `KUR-${deviceSerial.replace(/[^0-9]/g, '').slice(-3) || '001'}`;
      const cacheKey = `${body.farmId || 'default'}::${deviceSerial}::${sheepTag}`;
      const nowMs = Date.now();

      let resolved = entityResolutionCache.get(cacheKey);
      let farmId = resolved?.farmId;
      let device = resolved?.device;
      let targetSheep = resolved?.sheep;

      if (!resolved || (nowMs - resolved.lastUpdated > 120000)) {
        // Slow path: Database lookup on startup or every 2 minutes
        if (!farmId) {
          if (body.farmId) {
            farmId = body.farmId;
          } else {
            const [defaultFarm] = await db.select().from(schema.farms).limit(1);
            if (!defaultFarm) {
              return reply.status(500).send({ error: 'No farm registered in system.' });
            }
            farmId = defaultFarm.id;
          }
        }

        let [dbDevice] = await db.select().from(schema.devices)
          .where(sql`device_serial = ${deviceSerial}`)
          .limit(1);

        if (!dbDevice) {
          console.log(`[Auto-Provision] Registering new hardware device: ${deviceSerial}`);
          const [createdDevice] = await db.insert(schema.devices).values({
            farmId,
            deviceSerial,
            model: body.model || 'ESP32-C3-ICM20948',
            firmwareVersion: body.firmwareVersion || 'v1.2.0',
            mqttUsername: `collar_${deviceSerial.toLowerCase().replace(/[^a-z0-9_]/g, '_')}`,
            mqttPasswordHash: 'auto_provisioned_wifi_node',
            batteryPercentage: body.batteryPercentage !== undefined ? body.batteryPercentage : 100,
            batteryVoltage: body.batteryVoltage !== undefined ? body.batteryVoltage : 4.18,
            connectivityStatus: 'ONLINE',
            lastSeenAt: new Date(),
            wifiRssi: body.wifiRssi || -55,
          }).returning();
          dbDevice = createdDevice;
        }
        device = dbDevice;

        let [dbSheep] = await db.select().from(schema.sheep)
          .where(sql`farm_id = ${farmId} AND tag_number = ${sheepTag}`)
          .limit(1);

        if (!dbSheep) {
          console.log(`[Auto-Provision] Registering new sheep for device: ${sheepTag}`);
          const [createdSheep] = await db.insert(schema.sheep).values({
            farmId,
            tagNumber: sheepTag,
            displayName: body.sheepName || sheepTag,
            breed: body.breed || 'Nilgiri Fine Wool',
            gender: 'EWE',
            birthDate: new Date('2024-03-15'),
            monitoringStatus: 'ACTIVE',
          }).returning();
          dbSheep = createdSheep;
        }
        targetSheep = dbSheep;

        // Ensure Device Assignment exists and is active
        const [existingAssignment] = await db.select().from(schema.deviceAssignments)
          .where(sql`sheep_id = ${targetSheep.id} AND device_id = ${device.id} AND is_active = true`)
          .limit(1);

        if (!existingAssignment) {
          await db.update(schema.deviceAssignments)
            .set({ isActive: false, unassignedAt: new Date() })
            .where(sql`device_id = ${device.id} OR sheep_id = ${targetSheep.id}`);

          await db.insert(schema.deviceAssignments).values({
            farmId,
            deviceId: device.id,
            sheepId: targetSheep.id,
            assignedAt: new Date(),
            isActive: true,
          });
        }

        // Cache the resolved entities
        const resolvedFarmId: string = farmId!;
        farmId = resolvedFarmId;
        entityResolutionCache.set(cacheKey, {
          farmId: resolvedFarmId,
          device,
          sheep: targetSheep,
          lastUpdated: nowMs,
        });
      }

      // 5. Parse Kinematic Accelerometer & Gyroscope Values
      let rawAx = Number(body.accelX ?? 0);
      let rawAy = Number(body.accelY ?? 0);
      let rawAz = Number(body.accelZ ?? 1);

      let rawGx = Number(body.gyroX ?? 0);
      let rawGy = Number(body.gyroY ?? 0);
      let rawGz = Number(body.gyroZ ?? 0);

      let rawMagX = body.magX !== undefined ? Number(body.magX) : undefined;
      let rawMagY = body.magY !== undefined ? Number(body.magY) : undefined;
      let rawMagZ = body.magZ !== undefined ? Number(body.magZ) : undefined;

      // Normalize if in m/s² (Earth gravity = 9.80665 m/s²) vs g units (Earth gravity = 1.0g)
      const rawAccNorm = Math.sqrt(rawAx ** 2 + rawAy ** 2 + rawAz ** 2);
      let normAx = rawAx;
      let normAy = rawAy;
      let normAz = rawAz;

      if (rawAccNorm > 4.5) {
        // Readings are in m/s² (e.g. ~9.8 m/s² static gravity) -> convert to g units for thresholding
        normAx = rawAx / 9.80665;
        normAy = rawAy / 9.80665;
        normAz = rawAz / 9.80665;
      }

      const accelMagG = Math.sqrt(normAx ** 2 + normAy ** 2 + normAz ** 2);
      const gyroMagRad = Math.sqrt(rawGx ** 2 + rawGy ** 2 + rawGz ** 2);

      // Dynamic Movement Intensity (deviation from static 1.0g gravity + rotational component)
      const dynamicMovement = Math.abs(accelMagG - 1.0) + (gyroMagRad * 0.25);

      // Orientation Angles (Degrees)
      const pitch = Math.atan2(normAy, Math.sqrt(normAx ** 2 + normAz ** 2)) * (180 / Math.PI);
      const roll = Math.atan2(-normAx, normAz) * (180 / Math.PI);

      // 7. Temperature & Battery Parsing
      const tempC = Number(body.temperatureCelsius ?? body.temp ?? 24.5);
      const battPct = Math.min(100, Math.max(0, Number(body.batteryPercentage ?? 100)));
      const battV = Number(body.batteryVoltage ?? 4.15);
      const seqNum = Number(body.sequenceNumber ?? Math.floor(Date.now() / 1000));
      const recordDate = body.timestamp ? new Date(body.timestamp) : new Date();

      // 6. Sliding-Window Kinematic Features & Acute Fall / Drop Detection Engine
      const prevKinematics = deviceKinematicsCache.get(device.deviceSerial);
      const dtSec = prevKinematics ? Math.max(0.01, (nowMs - prevKinematics.lastTimestamp) / 1000) : 0.5;
      const jerkGPerSec = prevKinematics ? Math.abs(accelMagG - prevKinematics.lastAccelMag) / dtSec : 0;

      const accelWindow = [...(prevKinematics?.accelWindow || []), accelMagG].slice(-10);
      const gyroWindow = [...(prevKinematics?.gyroWindow || []), gyroMagRad].slice(-10);
      const accelStd = calcStd(accelWindow);
      const gyroStd = calcStd(gyroWindow);

      let isFallDetected = false;
      let isFreeFall = false;
      let fallPhase: 'NONE' | 'FREE_FALL' | 'IMPACT' | 'FALLEN_IMMOBILE' = 'NONE';

      // Phase 1: Free-fall drop (acceleration drops sharply below 0.40g)
      if (accelMagG < 0.40 || body.freeFall === true) {
        isFreeFall = true;
        fallPhase = 'FREE_FALL';
      }

      // Phase 2: Deceleration impact spike or high jerk shock
      const hadRecentFreeFall = prevKinematics?.freeFallDetectedAt && (nowMs - prevKinematics.freeFallDetectedAt < 3000);
      const isHighImpact = (accelMagG > 2.80) || (hadRecentFreeFall && accelMagG > 2.10) || (dynamicMovement > 2.20 && gyroMagRad > 2.5) || (jerkGPerSec > 8.0 && accelMagG > 2.0) || body.isFallEvent === true || body.scenario === 'fall';

      if (isHighImpact) {
        isFallDetected = true;
        fallPhase = 'IMPACT';
      }

      // Phase 3: Post-impact floor immobility
      const hadRecentImpact = prevKinematics?.impactTimestamp && (nowMs - prevKinematics.impactTimestamp < 30000);
      if (hadRecentImpact && dynamicMovement < 0.12) {
        isFallDetected = true;
        fallPhase = 'FALLEN_IMMOBILE';
      }

      // Update kinematics cache with sliding window
      deviceKinematicsCache.set(device.deviceSerial, {
        lastTimestamp: nowMs,
        lastAx: normAx,
        lastAy: normAy,
        lastAz: normAz,
        lastAccelMag: accelMagG,
        lastRoll: roll,
        lastPitch: pitch,
        lastDynamic: dynamicMovement,
        accelWindow,
        gyroWindow,
        freeFallDetectedAt: isFreeFall ? nowMs : prevKinematics?.freeFallDetectedAt,
        impactTimestamp: isHighImpact ? nowMs : prevKinematics?.impactTimestamp,
        fallAlertTriggeredAt: isFallDetected ? nowMs : prevKinematics?.fallAlertTriggeredAt,
      });

      // 7. Refined Precision Multi-Tier Behaviour & Collar State Engine
      let classifiedActivity: string = 'RESTING';
      let motionStateDescription = '';
      let isCollarLostOrOnTable = false;
      let confidence = 0.90;

      const isColdAmbient = tempC < 28.0;
      const isFlatlineTable =
        (isColdAmbient && dynamicMovement < 0.05 && gyroMagRad < 0.12) ||
        (accelWindow.length >= 4 && accelStd < 0.015 && gyroStd < 0.03 && tempC < 36.5);

      if (isFallDetected) {
        // Condition 0: SUDDEN DEVICE FALL / FLOOR IMPACT / ANIMAL COLLAPSE
        if (isColdAmbient) {
          classifiedActivity = 'RESTING';
          motionStateDescription = fallPhase === 'IMPACT'
            ? `🚨 SUDDEN DEVICE DROP / IMPACT DETECTED (High-g impact ${accelMagG.toFixed(2)}g at ambient ${tempC.toFixed(1)}°C: collar dropped on floor)`
            : `🚨 DEVICE FALLEN / DROPPED ON FLOOR (Collar detached, post-fall immobility on floor at ${tempC.toFixed(1)}°C)`;
        } else {
          classifiedActivity = 'LYING';
          motionStateDescription = fallPhase === 'IMPACT'
            ? `🚨 CRITICAL: ACUTE ANIMAL COLLAPSE DETECTED (Sudden drop & violent impact shock ${accelMagG.toFixed(2)}g with body heat ${tempC.toFixed(1)}°C)`
            : `🚨 CRITICAL: PROSTRATE ANIMAL POST-FALL (Animal down & immobile following sudden fall event at ${tempC.toFixed(1)}°C)`;
        }
        confidence = 0.98;
      } else if (isFreeFall) {
        // Condition 0b: FREE-FALL IN PROGRESS
        classifiedActivity = 'UNKNOWN';
        motionStateDescription = `⚠️ FREE-FALL IN PROGRESS (Near zero-g weightlessness ||a||=${accelMagG.toFixed(2)}g: collar in mid-air drop)`;
        confidence = 0.95;
      } else if (isFlatlineTable) {
        // Condition 1: SENSOR KEPT ON TABLE / LOST IN PADDOCK (Ambient or flatline zero-variance)
        isCollarLostOrOnTable = true;
        classifiedActivity = 'RESTING';
        motionStateDescription = `SENSOR ON TABLE / COLLAR DETACHED (Stationary flatline std=${accelStd.toFixed(4)}g, temp=${tempC.toFixed(1)}°C)`;
        confidence = 0.99;
      } else if (isColdAmbient && dynamicMovement < 0.35) {
        // Condition 2: SENSOR HANDLED ON DESK / LIGHT TABLE MOVEMENT
        classifiedActivity = 'STANDING';
        motionStateDescription = `LIGHT MOVEMENT ON TABLE / DESK (Sensor being handled off-animal at ${tempC.toFixed(1)}°C)`;
        confidence = 0.92;
      } else if (gyroMagRad > 4.5 && Math.abs(rawGy) > 3.0) {
        // Condition 3: HEAD SHAKING (High-velocity bilateral torsional head oscillation)
        classifiedActivity = 'STANDING';
        motionStateDescription = `HEAD SHAKING EVENT (Violent bilateral torsional head shake: w_mag=${gyroMagRad.toFixed(2)} rad/s)`;
        confidence = 0.94;
      } else if (gyroMagRad > 2.5 && Math.abs(rawGx) > 2.0 && dynamicMovement < 2.0) {
        // Condition 4: SCRATCHING (Asymmetrical lateral hoof scratch vibration on X-axis)
        classifiedActivity = 'SCRATCHING';
        motionStateDescription = `SCRATCHING / GROOMING (High-frequency asymmetric lateral tremor: w_x=${rawGx.toFixed(2)} rad/s)`;
        confidence = 0.92;
      } else if (dynamicMovement > 1.20) {
        // Condition 5: RUNNING (High-energy bounding locomotion)
        classifiedActivity = 'RUNNING';
        motionStateDescription = `RUNNING / FLEEING (High-energy bounding locomotion: D=${dynamicMovement.toFixed(2)}g, ||a||=${accelMagG.toFixed(2)}g)`;
        confidence = 0.96;
      } else if (dynamicMovement >= 0.28) {
        // Condition 6: WALKING (Rhythmic 4-beat locomotion gait)
        classifiedActivity = 'WALKING';
        motionStateDescription = `WALKING (Rhythmic 4-beat pasture locomotion: D=${dynamicMovement.toFixed(2)}g)`;
        confidence = 0.94;
      } else if (pitch < -20 && gyroMagRad < 0.08) {
        // Condition 7: DRINKING WATER (Head lowered into water trough with near-zero rotational searching)
        classifiedActivity = 'GRAZING';
        motionStateDescription = `DRINKING WATER (Head lowered pitch ${pitch.toFixed(1)}° with near-zero rotational search movement)`;
        confidence = 0.88;
      } else if (pitch < -16) {
        // Condition 8: PASTURE GRAZING (Head lowered below shoulder with active sweeping search bites)
        classifiedActivity = 'GRAZING';
        motionStateDescription = `GRAZING (Head lowered pitch ${pitch.toFixed(1)}° with active foraging head sweeps)`;
        confidence = 0.93;
      } else if (pitch >= -15 && pitch <= 8 && dynamicMovement >= 0.06 && dynamicMovement <= 0.25) {
        // Condition 9: TROUGH FEEDING (Elevated concentrate / hay feeder with horizontal head pitch)
        classifiedActivity = 'GRAZING';
        motionStateDescription = `TROUGH FEEDING (Mastication at elevated feeder: pitch ${pitch.toFixed(1)}°, D=${dynamicMovement.toFixed(2)}g)`;
        confidence = 0.89;
      } else if (dynamicMovement >= 0.02 && dynamicMovement <= 0.12 && !isColdAmbient && (body.isRumination || Math.abs(pitch) < 15)) {
        // Condition 10: RUMINATING (Rhythmic cud mastication in stationary upright or lying posture with body heat)
        classifiedActivity = 'RESTING';
        motionStateDescription = `RUMINATING CUD (Cyclic jaw mastication tremor with neutral neck pitch ${pitch.toFixed(1)}° and body heat ${tempC.toFixed(1)}°C)`;
        confidence = 0.91;
      } else if (Math.abs(roll) > 32 || Math.abs(pitch) > 32) {
        // Condition 11: LYING (Sternal or lateral recumbency on pasture)
        classifiedActivity = 'LYING';
        motionStateDescription = `LYING RECUMBENT (Lateral body roll tilt ${roll.toFixed(1)}° on pasture & body heat ${tempC.toFixed(1)}°C)`;
        confidence = 0.95;
      } else {
        // Condition 12: STANDING REST (Upright resting posture on all four hooves)
        classifiedActivity = 'STANDING';
        motionStateDescription = `STANDING REST (Upright resting posture & body heat ${tempC.toFixed(1)}°C)`;
        confidence = 0.93;
      }

      // 8, 9, 10. High-Performance Concurrent Batch Ingestion (Parallelized)
      const telemetryInsertPromise = db.insert(schema.telemetry).values({
        farmId,
        sheepId: targetSheep.id,
        deviceId: device.id,
        timestamp: recordDate,
        sequenceNumber: seqNum,
        accelX: rawAx,
        accelY: rawAy,
        accelZ: rawAz,
        gyroX: rawGx,
        gyroY: rawGy,
        gyroZ: rawGz,
        magX: rawMagX,
        magY: rawMagY,
        magZ: rawMagZ,
        accelMagnitude: parseFloat(accelMagG.toFixed(3)),
        gyroMagnitude: parseFloat(gyroMagRad.toFixed(3)),
        movementIntensity: parseFloat(dynamicMovement.toFixed(3)),
        pitch: parseFloat(pitch.toFixed(1)),
        roll: parseFloat(roll.toFixed(1)),
        temperatureCelsius: parseFloat(tempC.toFixed(2)),
        temperatureSensorValid: body.temperatureSensorValid !== false,
        batteryPercentage: battPct,
        batteryVoltage: battV,
        wifiRssi: body.wifiRssi ?? -55,
        isBuffered: Boolean(body.isBuffered),
      }).returning();

      const activityInsertPromise = db.insert(schema.activityRecords).values({
        farmId,
        sheepId: targetSheep.id,
        deviceId: device.id,
        timestamp: recordDate,
        activity: classifiedActivity,
        confidence,
        windowDurationSeconds: 7,
        movementIntensity: dynamicMovement,
        stepCount: classifiedActivity === 'WALKING' ? 10 : classifiedActivity === 'RUNNING' ? 25 : 0,
        classificationSource: 'EDGE_INFERENCE',
        modelVersion: 'kuristra-v1.2-realtime',
      });

      const temperatureInsertPromise = db.insert(schema.temperatureRecords).values({
        farmId,
        sheepId: targetSheep.id,
        deviceId: device.id,
        timestamp: recordDate,
        temperatureCelsius: tempC,
        isValid: body.temperatureSensorValid !== false,
        observationFlag: tempC > 40.0 ? 'ELEVATED_OBSERVATION' : tempC < 36.5 ? 'LOW_OBSERVATION' : 'NORMAL',
      });

      const [[telemetryRecord]] = await Promise.all([
        telemetryInsertPromise,
        activityInsertPromise,
        temperatureInsertPromise,
      ]);

      // Persist raw ML-ready dataset row to CSV asynchronously (zero blocking)
      appendRawDatasetCsv(
        `${recordDate.toISOString()},${device.deviceSerial},${targetSheep.tagNumber},${seqNum},` +
        `${normAx.toFixed(4)},${normAy.toFixed(4)},${normAz.toFixed(4)},` +
        `${rawGx.toFixed(4)},${rawGy.toFixed(4)},${rawGz.toFixed(4)},` +
        `${accelMagG.toFixed(4)},${gyroMagRad.toFixed(4)},${dynamicMovement.toFixed(4)},` +
        `${accelStd.toFixed(4)},${gyroStd.toFixed(4)},${jerkGPerSec.toFixed(3)},` +
        `${pitch.toFixed(2)},${roll.toFixed(2)},${tempC.toFixed(2)},${body.wifiRssi ?? -55},` +
        `${isFallDetected ? 'DEVICE_FALLEN' : isCollarLostOrOnTable ? 'SENSOR_ON_TABLE' : classifiedActivity},${fallPhase},${Boolean(body.isBuffered)}\n`
      );

      // 10b. Check and Trigger Collar Detached / Kept on Table Alert (In-Memory Cooldown Cache)
      if (isCollarLostOrOnTable) {
        const alertKey = `${targetSheep.id}::DEVICE_OFFLINE`;
        const lastAlertAt = alertCooldownCache.get(alertKey) || 0;
        if (nowMs - lastAlertAt > 60000) {
          alertCooldownCache.set(alertKey, nowMs);
          await db.insert(schema.alerts).values({
            farmId,
            sheepId: targetSheep.id,
            deviceId: device.id,
            alertType: 'DEVICE_OFFLINE',
            severity: 'HIGH',
            title: `Collar Detached / Kept on Table (${targetSheep.tagNumber})`,
            description: `Sensor ${device.deviceSerial} has zero dynamic movement and temperature has dropped to ${tempC.toFixed(1)}°C (ambient room/ground temp). The collar appears removed, placed on a table, or lost in the paddock.`,
            relatedSensorObservations: { tempC, dynamicMovement: parseFloat(dynamicMovement.toFixed(3)), accelMagG: parseFloat(accelMagG.toFixed(3)) },
            triggeredAt: new Date(),
          });

          wsHub.broadcast('alert.new', {
            farmId,
            sheepId: targetSheep.id,
            severity: 'HIGH',
            title: `Collar Detached / Kept on Table (${targetSheep.tagNumber})`,
            triggeredAt: new Date().toISOString(),
          }, farmId);
        }
      }

      // 10c. Check and Trigger Sudden Fall / Drop Alert (In-Memory Cooldown Cache)
      if (isFallDetected) {
        const alertKey = `${targetSheep.id}::FALL`;
        const lastAlertAt = alertCooldownCache.get(alertKey) || 0;
        if (nowMs - lastAlertAt > 45000) {
          alertCooldownCache.set(alertKey, nowMs);
          const alertTitle = isColdAmbient
            ? `🚨 Sudden Device Drop / Fallen Collar (${targetSheep.tagNumber})`
            : `🚨 Acute Animal Fall / Collapse (${targetSheep.tagNumber})`;
          const alertDesc = isColdAmbient
            ? `Sensor ${device.deviceSerial} detected an acute free-fall and floor impact shock (${accelMagG.toFixed(2)}g peak, gyro: ${gyroMagRad.toFixed(2)} rad/s) followed by ground immobility at ambient ${tempC.toFixed(1)}°C. Collar has fallen off or dropped on the floor.`
            : `Sensor ${device.deviceSerial} detected an acute sudden fall / animal collapse shock (${accelMagG.toFixed(2)}g peak) followed by recumbent immobility with living body heat ${tempC.toFixed(1)}°C. Immediate veterinary inspection required.`;

          await db.insert(schema.alerts).values({
            farmId,
            sheepId: targetSheep.id,
            deviceId: device.id,
            alertType: 'ABNORMAL_ACTIVITY_PATTERN',
            severity: 'CRITICAL',
            title: alertTitle,
            description: alertDesc,
            relatedSensorObservations: {
              accelMagG: parseFloat(accelMagG.toFixed(3)),
              gyroMagRad: parseFloat(gyroMagRad.toFixed(3)),
              dynamicMovement: parseFloat(dynamicMovement.toFixed(3)),
              pitch: parseFloat(pitch.toFixed(1)),
              roll: parseFloat(roll.toFixed(1)),
              temperatureCelsius: tempC,
              fallPhase,
              isColdAmbient,
            },
            triggeredAt: new Date(),
          });

          wsHub.broadcast('alert.new', {
            farmId,
            sheepId: targetSheep.id,
            severity: 'CRITICAL',
            title: alertTitle,
            description: alertDesc,
            triggeredAt: new Date().toISOString(),
          }, farmId);
        }
      }

      // 11. Update Device State (Throttled to once every 5 seconds to eliminate disk thrashing)
      const lastDeviceDbUpdate = deviceStateUpdateThrottle.get(device.id) || 0;
      if (nowMs - lastDeviceDbUpdate > 5000) {
        deviceStateUpdateThrottle.set(device.id, nowMs);
        await db.update(schema.devices).set({
          batteryPercentage: battPct,
          batteryVoltage: battV,
          connectivityStatus: 'ONLINE',
          lastSeenAt: new Date(),
          wifiRssi: body.wifiRssi ?? -55,
          lastSequenceNumber: seqNum,
          updatedAt: new Date(),
        }).where(sql`id = ${device.id}`);
      }

      // 12. Broadcast to all active browser clients via WebSocket & update fast in-memory live cache
      const livePayload = {
        sheepId: targetSheep.id,
        tagNumber: targetSheep.tagNumber,
        displayName: targetSheep.displayName,
        deviceSerial: device.deviceSerial,
        activity: isFallDetected ? 'DEVICE_FALLEN' : (isFreeFall ? 'FREE_FALL' : (isCollarLostOrOnTable ? 'SENSOR_ON_TABLE' : classifiedActivity)),
        motionState: motionStateDescription,
        temperatureCelsius: tempC,
        batteryPercentage: battPct,
        batteryVoltage: battV,
        wifiRssi: body.wifiRssi ?? -55,
        sequenceNumber: seqNum,
        isBuffered: Boolean(body.isBuffered),
        isCollarLostOrOnTable,
        timestamp: recordDate.toISOString(),
        movementIntensity: parseFloat(dynamicMovement.toFixed(3)),
        accelMagnitude: parseFloat(accelMagG.toFixed(3)),
        gyroMagnitude: parseFloat(gyroMagRad.toFixed(3)),
        pitch: parseFloat(pitch.toFixed(1)),
        roll: parseFloat(roll.toFixed(1)),
        connectivityStatus: 'ONLINE',
        isFallDetected: isFallDetected,
        isFreeFall: isFreeFall,
        fallPhase: fallPhase,
      };

      latestSheepLiveCache.set(targetSheep.id, livePayload);

      wsHub.broadcast('telemetry.updated', livePayload, farmId);
      wsHub.broadcast('device.status_changed', {
        deviceId: device.id,
        deviceSerial: device.deviceSerial,
        status: 'ONLINE',
        batteryPercentage: battPct,
        timestamp: new Date().toISOString(),
      }, farmId);

      return reply.status(201).send({
        success: true,
        detectedActivity: isFallDetected ? 'DEVICE_FALLEN' : (isFreeFall ? 'FREE_FALL' : classifiedActivity),
        motionState: motionStateDescription,
        isFallDetected,
        isFreeFall,
        fallPhase,
        metrics: {
          accelMagnitudeG: parseFloat(accelMagG.toFixed(3)),
          gyroMagnitudeRad: parseFloat(gyroMagRad.toFixed(3)),
          dynamicMovement: parseFloat(dynamicMovement.toFixed(3)),
          pitch: parseFloat(pitch.toFixed(1)),
          roll: parseFloat(roll.toFixed(1)),
          temperatureCelsius: tempC,
        },
        sheep: {
          id: targetSheep.id,
          tagNumber: targetSheep.tagNumber,
          displayName: targetSheep.displayName,
        },
        device: {
          id: device.id,
          deviceSerial: device.deviceSerial,
          status: 'ONLINE',
        },
        telemetryId: telemetryRecord.id,
      });
    } catch (err: any) {
      console.error('[Telemetry Push Error]', err);
      return reply.status(500).send({ error: 'Failed to ingest telemetry', message: err.message });
    }
  };

  fastify.post('/telemetry/push', handleTelemetryPush);
  fastify.post('/push', handleTelemetryPush);

  // GET /api/monitoring/dataset - View saved raw dataset rows (CSV or DB fallback)
  fastify.get('/dataset', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    try {
      const query = request.query as { limit?: string; activity?: string; search?: string };
      const limit = Math.min(1000, Math.max(10, Number(query.limit || 200)));
      const activityFilter = (query.activity || '').trim().toUpperCase();
      const searchFilter = (query.search || '').trim().toLowerCase();

      if (fs.existsSync(DATASET_CSV_PATH)) {
        const content = await fs.promises.readFile(DATASET_CSV_PATH, 'utf8');
        const lines = content.trim().split(/\r?\n/);
        if (lines.length <= 1) {
          return reply.send({ totalRows: 0, filePath: 'backend/data/raw_telemetry_dataset.csv', rows: [] });
        }
        const headers = lines[0].split(',');
        const dataLines = lines.slice(1).reverse(); // newest first

        const parsed: any[] = [];
        for (const line of dataLines) {
          if (!line.trim()) continue;
          const cols = line.split(',');
          const row: Record<string, string> = {};
          headers.forEach((h, i) => { row[h] = cols[i] ?? ''; });

          if (activityFilter && row.activity !== activityFilter) continue;
          if (searchFilter) {
            const hay = `${row.device_serial} ${row.sheep_tag} ${row.activity} ${row.timestamp_utc}`.toLowerCase();
            if (!hay.includes(searchFilter)) continue;
          }
          parsed.push(row);
          if (parsed.length >= limit) break;
        }

        return reply.send({
          totalRows: lines.length - 1,
          filePath: 'backend/data/raw_telemetry_dataset.csv',
          rows: parsed,
        });
      }

      // Fallback to PGlite DB if CSV not yet created
      const db = getDb();
      const dbRes: any = await db.execute(sql`
        SELECT 
          t.timestamp as timestamp_utc,
          d.device_serial,
          s.tag_number as sheep_tag,
          t.sequence_number as seq,
          t.accel_x as ax, t.accel_y as ay, t.accel_z as az,
          t.gyro_x as gx, t.gyro_y as gy, t.gyro_z as gz,
          t.accel_magnitude as accel_mag_g,
          t.gyro_magnitude as gyro_mag_rad,
          t.movement_intensity as dynamic_mov,
          t.pitch as pitch_deg,
          t.roll as roll_deg,
          t.temperature_celsius as temp_c,
          t.wifi_rssi as wifi_rssi,
          COALESCE((SELECT activity FROM activity_records WHERE sheep_id = t.sheep_id AND timestamp = t.timestamp LIMIT 1), 'RESTING') as activity,
          'NONE' as fall_phase,
          t.is_buffered as is_buffered
        FROM telemetry t
        LEFT JOIN devices d ON t.device_id = d.id
        LEFT JOIN sheep s ON t.sheep_id = s.id
        ORDER BY t.timestamp DESC
        LIMIT ${limit}
      `);
      const rows = (dbRes as any).rows || dbRes || [];
      return reply.send({
        totalRows: rows.length,
        filePath: 'backend/data/pglite (telemetry table)',
        rows,
      });
    } catch (err: any) {
      console.error('[Dataset Read Error]', err);
      return reply.send({ totalRows: 0, filePath: 'backend/data/raw_telemetry_dataset.csv', rows: [] });
    }
  });

  // GET /api/monitoring/dataset/download - Download full raw CSV dataset
  fastify.get('/dataset/download', async (_request, reply) => {
    if (!fs.existsSync(DATASET_CSV_PATH)) {
      const header = 'timestamp_utc,device_serial,sheep_tag,seq,ax,ay,az,gx,gy,gz,accel_mag_g,gyro_mag_rad,dynamic_mov,accel_std,gyro_std,jerk_g_s,pitch_deg,roll_deg,temp_c,wifi_rssi,activity,fall_phase,is_buffered\n';
      return reply
        .header('Content-Type', 'text/csv')
        .header('Content-Disposition', 'attachment; filename="kuristra_telemetry_dataset.csv"')
        .send(header);
    }
    const csv = await fs.promises.readFile(DATASET_CSV_PATH, 'utf8');
    return reply
      .header('Content-Type', 'text/csv')
      .header('Content-Disposition', 'attachment; filename="kuristra_telemetry_dataset.csv"')
      .send(csv);
  });
};

