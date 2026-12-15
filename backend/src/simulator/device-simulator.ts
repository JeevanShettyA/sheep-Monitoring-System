import mqtt from 'mqtt';
import { env } from '../config/env.js';
import { initDatabase, getDb, schema, closeDatabase } from '../database/index.js';
import { sql } from 'drizzle-orm';

interface SimulatedCollar {
  deviceSerial: string;
  sheepTag: string;
  farmId: string;
  batteryPercentage: number;
  batteryVoltage: number;
  sequenceNumber: number;
  baseTemp: number;
  isOnline: boolean;
  offlineBuffer: any[];
}

async function runSimulator() {
  console.log('[Simulator] Starting ESP32-C3 Wearable Collar Simulator...');
  await initDatabase();
  const db = getDb();

  const [farm] = await db.select().from(schema.farms).limit(1);
  if (!farm) {
    console.error('[Simulator] No farm found in database. Run db:seed first.');
    process.exit(1);
  }

  // Load registered sheep & devices
  const allSheep = await db.select().from(schema.sheep).where(sql`farm_id = ${farm.id} AND is_archived = false`);
  console.log(`[Simulator] Found ${allSheep.length} sheep on farm "${farm.name}".`);

  // Connect simulator MQTT client
  const client = mqtt.connect(env.MQTT_BROKER_URL, {
    clientId: 'esp32_device_simulator_fleet',
    username: 'backend_service',
    password: 'backend_secure_mqtt_pass',
    reconnectPeriod: 5000,
  });

  const collars: SimulatedCollar[] = allSheep.map((s: any, idx: number) => ({
    deviceSerial: `ESP32-C3-${(idx + 1).toString().padStart(3, '0')}`,
    sheepTag: s.tagNumber,
    farmId: farm.id,
    batteryPercentage: 95 - (idx * 3),
    batteryVoltage: 4.15 - (idx * 0.03),
    sequenceNumber: 1000 + idx * 50,
    baseTemp: 38.5 + (idx % 4) * 0.2,
    isOnline: true,
    offlineBuffer: [],
  }));

  client.on('connect', () => {
    console.log(`[Simulator] Connected to MQTT broker at ${env.MQTT_BROKER_URL}. Emitting collar telemetry every 4 seconds...`);
  });

  client.on('error', (err) => {
    console.warn(`[Simulator Warning] MQTT broker not currently reachable (${err.message}). Simulator will retry...`);
  });

  const activities = ['GRAZING', 'WALKING', 'RESTING', 'STANDING', 'LYING', 'RUNNING'];

  setInterval(() => {
    if (!client.connected) return;

    for (const collar of collars) {
      collar.sequenceNumber += 1;
      const activityChoice = activities[Math.floor(Math.random() * activities.length)];

      let accelX = (Math.random() - 0.5) * 0.2;
      let accelY = (Math.random() - 0.5) * 0.2;
      let accelZ = 0.98 + (Math.random() - 0.5) * 0.1;

      if (activityChoice === 'RUNNING') {
        accelZ += 1.8;
      } else if (activityChoice === 'WALKING') {
        accelZ += 0.8;
      } else if (activityChoice === 'GRAZING') {
        accelY -= 0.6; // head down pitch
      }

      const tempVariation = (Math.random() - 0.5) * 0.3;
      const readingTemp = collar.sheepTag === 'SHP-103' ? 40.5 : collar.baseTemp + tempVariation;

      const payload = {
        sequenceNumber: collar.sequenceNumber,
        timestamp: new Date().toISOString(),
        accelX: parseFloat(accelX.toFixed(3)),
        accelY: parseFloat(accelY.toFixed(3)),
        accelZ: parseFloat(accelZ.toFixed(3)),
        gyroX: 0.05,
        gyroY: -0.02,
        gyroZ: 0.03,
        temperatureCelsius: parseFloat(readingTemp.toFixed(2)),
        temperatureSensorValid: true,
        batteryPercentage: collar.batteryPercentage,
        batteryVoltage: parseFloat(collar.batteryVoltage.toFixed(2)),
        wifiRssi: -55 - Math.floor(Math.random() * 20),
        isBuffered: false,
      };

      const topic = `farm/${collar.farmId}/sheep/${collar.sheepTag}/telemetry`;
      client.publish(topic, JSON.stringify(payload), { qos: 1 });
    }
  }, 4000);
}

runSimulator();
