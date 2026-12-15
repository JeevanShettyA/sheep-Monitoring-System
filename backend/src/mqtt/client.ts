import mqtt, { MqttClient } from 'mqtt';
import { z } from 'zod';
import { env } from '../config/env.js';
import { getDb, schema } from '../database/index.js';
import { sql } from 'drizzle-orm';
import { wsHub } from '../websocket/index.js';

// Telemetry Zod Validation Schema
const telemetryPayloadSchema = z.object({
  sequenceNumber: z.number().int().nonnegative(),
  timestamp: z.string().datetime().or(z.number()),
  accelX: z.number().optional().default(0),
  accelY: z.number().optional().default(0),
  accelZ: z.number().optional().default(1),
  gyroX: z.number().optional().default(0),
  gyroY: z.number().optional().default(0),
  gyroZ: z.number().optional().default(0),
  magX: z.number().optional(),
  magY: z.number().optional(),
  magZ: z.number().optional(),
  temperatureCelsius: z.number().min(-10).max(65),
  temperatureSensorValid: z.boolean().optional().default(true),
  batteryPercentage: z.number().int().min(0).max(100).optional().default(100),
  batteryVoltage: z.number().min(0).max(6).optional().default(4.2),
  wifiRssi: z.number().int().min(-120).max(0).optional(),
  isBuffered: z.boolean().optional().default(false),
});

const statusPayloadSchema = z.object({
  status: z.enum(['ONLINE', 'OFFLINE', 'LWT_DISCONNECT', 'CONNECTING']),
  firmwareVersion: z.string().optional(),
  ipAddress: z.string().optional(),
  wifiRssi: z.number().optional(),
  timestamp: z.string().datetime().optional(),
});

class MqttService {
  private client: MqttClient | null = null;
  private isConnecting = false;
  private offlineCheckInterval: NodeJS.Timeout | null = null;

  public init() {
    this.connect();
    this.startDeviceOfflineMonitor();
  }

  private connect() {
    if (this.isConnecting || (this.client && this.client.connected)) return;

    this.isConnecting = true;
    console.log(`[MQTT] Connecting to broker at ${env.MQTT_BROKER_URL}...`);

    try {
      this.client = mqtt.connect(env.MQTT_BROKER_URL, {
        clientId: `${env.MQTT_CLIENT_ID}_${Math.random().toString(16).substring(2, 8)}`,
        username: env.MQTT_USERNAME,
        password: env.MQTT_PASSWORD,
        reconnectPeriod: env.MQTT_RECONNECT_PERIOD_MS,
        connectTimeout: 8000,
      });

      this.client.on('connect', () => {
        this.isConnecting = false;
        console.log('[MQTT] Connected to Mosquitto broker successfully.');
        this.subscribeTopics();
      });

      this.client.on('message', async (topic, payload) => {
        try {
          await this.handleIncomingMessage(topic, payload);
        } catch (err: any) {
          console.error(`[MQTT] Error processing message from topic ${topic}:`, err.message);
        }
      });

      this.client.on('error', (err) => {
        this.isConnecting = false;
        console.warn(`[MQTT] Broker connection warning (${env.MQTT_BROKER_URL}): ${err.message}. System continues operating with local database ingestion.`);
      });

      this.client.on('offline', () => {
        console.log('[MQTT] Mosquitto client went offline. Reconnecting in background...');
      });
    } catch (err: any) {
      this.isConnecting = false;
      console.warn(`[MQTT] Connection attempt failed: ${err.message}`);
    }
  }

  private subscribeTopics() {
    if (!this.client) return;

    const topics = [
      'farm/+/sheep/+/telemetry',
      'farm/+/sheep/+/activity',
      'farm/+/devices/+/status',
      'farm/+/devices/+/battery',
      'farm/+/alerts/+',
    ];

    for (const t of topics) {
      this.client.subscribe(t, { qos: 1 }, (err) => {
        if (err) {
          console.error(`[MQTT] Failed to subscribe to ${t}:`, err);
        } else {
          console.log(`[MQTT] Subscribed to topic pattern: ${t}`);
        }
      });
    }
  }

  public async handleIncomingMessage(topic: string, rawPayload: Buffer) {
    const parts = topic.split('/');
    // Pattern 1: farm/{farmId}/sheep/{sheepId}/telemetry
    // Pattern 2: farm/{farmId}/devices/{deviceId}/status
    // Pattern 3: farm/{farmId}/devices/{deviceId}/battery

    let payloadJson: any;
    try {
      payloadJson = JSON.parse(rawPayload.toString());
    } catch (err) {
      console.warn(`[MQTT] Malformed JSON received on topic ${topic}`);
      return;
    }

    if (parts.length >= 5 && parts[2] === 'sheep' && parts[4] === 'telemetry') {
      const farmId = parts[1];
      const sheepId = parts[3];
      await this.processTelemetry(farmId, sheepId, payloadJson);
    } else if (parts.length >= 5 && parts[2] === 'devices' && parts[4] === 'status') {
      const farmId = parts[1];
      const deviceId = parts[3];
      await this.processDeviceStatus(farmId, deviceId, payloadJson);
    } else if (parts.length >= 5 && parts[2] === 'devices' && parts[4] === 'battery') {
      const farmId = parts[1];
      const deviceId = parts[3];
      await this.processDeviceBattery(farmId, deviceId, payloadJson);
    }
  }

  public async processTelemetry(farmId: string, sheepIdOrTag: string, raw: any) {
    const parsed = telemetryPayloadSchema.safeParse(raw);
    if (!parsed.success) {
      console.warn('[MQTT Ingestion] Invalid telemetry structure:', parsed.error.issues);
      return;
    }

    const db = getDb();
    const data = parsed.data;

    // Resolve or Auto-Provision farm
    let resolvedFarmId = farmId;
    if (farmId === 'default' || farmId === 'demo') {
      const [defaultFarm] = await db.select().from(schema.farms).limit(1);
      if (defaultFarm) resolvedFarmId = defaultFarm.id;
    }

    // Resolve or Auto-Provision sheep
    let [targetSheep] = await db.select().from(schema.sheep)
      .where(sql`farm_id = ${resolvedFarmId} AND (id = ${sheepIdOrTag} OR tag_number = ${sheepIdOrTag})`)
      .limit(1);

    if (!targetSheep) {
      console.log(`[MQTT Ingestion] Auto-provisioning sheep ${sheepIdOrTag} on farm ${resolvedFarmId}`);
      const [newSheep] = await db.insert(schema.sheep).values({
        farmId: resolvedFarmId,
        tagNumber: sheepIdOrTag.startsWith('KUR-') ? sheepIdOrTag : `KUR-${sheepIdOrTag}`,
        displayName: `Kuristra Sheep ${sheepIdOrTag}`,
        breed: 'Nilgiri Fine Wool',
        monitoringStatus: 'ACTIVE',
      }).returning();
      targetSheep = newSheep;
    }

    // Resolve or Auto-Provision assigned active device
    let [assignment] = await db.select().from(schema.deviceAssignments)
      .where(sql`sheep_id = ${targetSheep.id} AND is_active = true`)
      .limit(1);

    let deviceId: string;
    if (!assignment) {
      // Find or create device for this collar
      const deviceSerial = `COLLAR-${sheepIdOrTag}`;
      let [dev] = await db.select().from(schema.devices).where(sql`device_serial = ${deviceSerial}`).limit(1);
      if (!dev) {
        const [newDev] = await db.insert(schema.devices).values({
          farmId: resolvedFarmId,
          deviceSerial,
          model: 'ESP32-C3-ICM20948',
          batteryPercentage: data.batteryPercentage || 100,
          batteryVoltage: data.batteryVoltage || 4.18,
          connectivityStatus: 'ONLINE',
          lastSeenAt: new Date(),
        }).returning();
        dev = newDev;
      }
      const [newAssign] = await db.insert(schema.deviceAssignments).values({
        farmId: resolvedFarmId,
        deviceId: dev.id,
        sheepId: targetSheep.id,
        assignedAt: new Date(),
        isActive: true,
      }).returning();
      assignment = newAssign;
      deviceId = dev.id;
    } else {
      deviceId = assignment.deviceId;
    }
    const dateObj = typeof data.timestamp === 'number' ? new Date(data.timestamp) : new Date(data.timestamp);

    // Compute derived kinematic features
    const accelMag = Math.sqrt(data.accelX ** 2 + data.accelY ** 2 + data.accelZ ** 2);
    const gyroMag = Math.sqrt(data.gyroX ** 2 + data.gyroY ** 2 + data.gyroZ ** 2);
    const dynamicMovement = Math.abs(accelMag - 1.0) + gyroMag * 0.3;
    const pitch = Math.atan2(data.accelY, Math.sqrt(data.accelX ** 2 + data.accelZ ** 2)) * (180 / Math.PI);
    const roll = Math.atan2(-data.accelX, data.accelZ) * (180 / Math.PI);

    // Activity classification (Rule-based heuristics foundation)
    let classifiedActivity: 'WALKING' | 'RUNNING' | 'STANDING' | 'LYING' | 'RESTING' | 'GRAZING' | 'UNKNOWN' = 'RESTING';
    let confidence = 0.85;

    if (dynamicMovement > 2.5) {
      classifiedActivity = 'RUNNING';
      confidence = 0.92;
    } else if (dynamicMovement > 1.2) {
      classifiedActivity = 'WALKING';
      confidence = 0.89;
    } else if (dynamicMovement > 0.4 && pitch < -15) {
      // Head tilted downwards while exhibiting slight movement -> Grazing estimate
      classifiedActivity = 'GRAZING';
      confidence = 0.80;
    } else if (dynamicMovement > 0.3) {
      classifiedActivity = 'STANDING';
      confidence = 0.86;
    } else if (Math.abs(roll) > 30 || Math.abs(pitch) > 30) {
      classifiedActivity = 'LYING';
      confidence = 0.88;
    } else {
      classifiedActivity = 'RESTING';
      confidence = 0.84;
    }

    // 1. Insert Telemetry
    const [newTelemetry] = await db.insert(schema.telemetry).values({
      farmId,
      sheepId: targetSheep.id,
      deviceId,
      timestamp: dateObj,
      sequenceNumber: data.sequenceNumber,
      accelX: data.accelX,
      accelY: data.accelY,
      accelZ: data.accelZ,
      gyroX: data.gyroX,
      gyroY: data.gyroY,
      gyroZ: data.gyroZ,
      magX: data.magX,
      magY: data.magY,
      magZ: data.magZ,
      accelMagnitude: parseFloat(accelMag.toFixed(3)),
      gyroMagnitude: parseFloat(gyroMag.toFixed(3)),
      movementIntensity: parseFloat(dynamicMovement.toFixed(3)),
      pitch: parseFloat(pitch.toFixed(1)),
      roll: parseFloat(roll.toFixed(1)),
      temperatureCelsius: parseFloat(data.temperatureCelsius.toFixed(2)),
      temperatureSensorValid: data.temperatureSensorValid,
      batteryPercentage: data.batteryPercentage,
      batteryVoltage: data.batteryVoltage,
      wifiRssi: data.wifiRssi,
      isBuffered: data.isBuffered,
    }).returning();

    // 2. Insert Activity Record
    await db.insert(schema.activityRecords).values({
      farmId,
      sheepId: targetSheep.id,
      deviceId,
      timestamp: dateObj,
      activity: classifiedActivity,
      confidence,
      windowDurationSeconds: 10,
      movementIntensity: dynamicMovement,
      stepCount: classifiedActivity === 'WALKING' ? 12 : classifiedActivity === 'RUNNING' ? 30 : 0,
      classificationSource: 'RULE_ENGINE',
      modelVersion: 'v1.0-rules',
    });

    // 3. Insert Temperature Record
    await db.insert(schema.temperatureRecords).values({
      farmId,
      sheepId: targetSheep.id,
      deviceId,
      timestamp: dateObj,
      temperatureCelsius: data.temperatureCelsius,
      isValid: data.temperatureSensorValid,
      observationFlag: data.temperatureCelsius > 40.0 ? 'ELEVATED_OBSERVATION' : 'NORMAL',
    });

    // 4. Update Device connectivity and battery status
    await db.update(schema.devices)
      .set({
        batteryPercentage: data.batteryPercentage,
        batteryVoltage: data.batteryVoltage,
        connectivityStatus: 'ONLINE',
        lastSeenAt: new Date(),
        wifiRssi: data.wifiRssi,
        lastSequenceNumber: data.sequenceNumber,
        updatedAt: new Date(),
      })
      .where(sql`id = ${deviceId}`);

    // 5. Check Alert Conditions
    await this.evaluateThresholdAlerts(farmId, targetSheep, deviceId, data);

    // 6. Broadcast via WebSocket
    wsHub.broadcast('telemetry.updated', {
      sheepId: targetSheep.id,
      tagNumber: targetSheep.tagNumber,
      displayName: targetSheep.displayName,
      activity: classifiedActivity,
      temperatureCelsius: data.temperatureCelsius,
      batteryPercentage: data.batteryPercentage,
      timestamp: dateObj.toISOString(),
      movementIntensity: dynamicMovement,
      connectivityStatus: 'ONLINE',
    }, farmId);
  }

  public async processDeviceStatus(farmId: string, deviceSerialOrId: string, raw: any) {
    const parsed = statusPayloadSchema.safeParse(raw);
    if (!parsed.success) return;

    const db = getDb();
    const data = parsed.data;

    const [device] = await db.select().from(schema.devices)
      .where(sql`farm_id = ${farmId} AND (id = ${deviceSerialOrId} OR device_serial = ${deviceSerialOrId})`)
      .limit(1);

    if (!device) return;

    await db.update(schema.devices)
      .set({
        connectivityStatus: data.status === 'LWT_DISCONNECT' ? 'OFFLINE' : data.status,
        lastSeenAt: new Date(),
        lastIpAddress: data.ipAddress || device.lastIpAddress,
        firmwareVersion: data.firmwareVersion || device.firmwareVersion,
        wifiRssi: data.wifiRssi || device.wifiRssi,
        updatedAt: new Date(),
      })
      .where(sql`id = ${device.id}`);

    await db.insert(schema.deviceStatusHistory).values({
      deviceId: device.id,
      status: data.status,
      timestamp: new Date(),
      details: data.status === 'LWT_DISCONNECT' ? 'MQTT Last Will & Testament received from broker' : 'Status heartbeat',
    });

    wsHub.broadcast('device.status.updated', {
      deviceId: device.id,
      deviceSerial: device.deviceSerial,
      status: data.status === 'LWT_DISCONNECT' ? 'OFFLINE' : data.status,
    }, farmId);
  }

  public async processDeviceBattery(farmId: string, deviceSerialOrId: string, raw: any) {
    const db = getDb();
    const batteryPct = typeof raw.batteryPercentage === 'number' ? raw.batteryPercentage : 100;
    const batteryVolt = typeof raw.batteryVoltage === 'number' ? raw.batteryVoltage : 4.0;

    const [device] = await db.select().from(schema.devices)
      .where(sql`farm_id = ${farmId} AND (id = ${deviceSerialOrId} OR device_serial = ${deviceSerialOrId})`)
      .limit(1);

    if (!device) return;

    await db.update(schema.devices)
      .set({
        batteryPercentage: batteryPct,
        batteryVoltage: batteryVolt,
        updatedAt: new Date(),
      })
      .where(sql`id = ${device.id}`);

    await db.insert(schema.batteryHistory).values({
      deviceId: device.id,
      batteryPercentage: batteryPct,
      batteryVoltage: batteryVolt,
      timestamp: new Date(),
    });
  }

  private async evaluateThresholdAlerts(farmId: string, targetSheep: any, deviceId: string, data: any) {
    const db = getDb();

    // Check low battery
    if (data.batteryPercentage < 20) {
      const [existingRecentAlert] = await db.select().from(schema.alerts)
        .where(sql`device_id = ${deviceId} AND alert_type = 'LOW_WEARABLE_BATTERY' AND is_resolved = false`)
        .limit(1);

      if (!existingRecentAlert) {
        const [alert] = await db.insert(schema.alerts).values({
          farmId,
          sheepId: targetSheep.id,
          deviceId,
          alertType: 'LOW_WEARABLE_BATTERY',
          severity: 'HIGH',
          title: `Low Collar Battery (${data.batteryPercentage}%)`,
          description: `Device battery on ${targetSheep.displayName} (${targetSheep.tagNumber}) is at ${data.batteryPercentage}%.`,
          relatedSensorObservations: { batteryPercentage: data.batteryPercentage, batteryVoltage: data.batteryVoltage },
          triggeredAt: new Date(),
        }).returning();

        wsHub.broadcast('alert.created', alert, farmId);
      }
    }

    // Check high temperature observation (> 40.2°C)
    if (data.temperatureCelsius > 40.2) {
      const [existingTempAlert] = await db.select().from(schema.alerts)
        .where(sql`sheep_id = ${targetSheep.id} AND alert_type = 'UNUSUAL_TEMPERATURE_TREND' AND is_resolved = false`)
        .limit(1);

      if (!existingTempAlert) {
        const [alert] = await db.insert(schema.alerts).values({
          farmId,
          sheepId: targetSheep.id,
          deviceId,
          alertType: 'UNUSUAL_TEMPERATURE_TREND',
          severity: 'MEDIUM',
          title: `Elevated Collar Temperature (${data.temperatureCelsius}°C)`,
          description: `TMP117 collar sensor recorded continuous reading above 40.2°C for ${targetSheep.displayName}. Inspection recommended.`,
          relatedSensorObservations: { temperatureCelsius: data.temperatureCelsius },
          triggeredAt: new Date(),
        }).returning();

        wsHub.broadcast('alert.created', alert, farmId);
      }
    }
  }

  private startDeviceOfflineMonitor() {
    this.offlineCheckInterval = setInterval(async () => {
      try {
        const db = getDb();
        const cutoffTime = new Date(Date.now() - env.DEVICE_OFFLINE_THRESHOLD_SECONDS * 1000);

        // Find devices that are marked ONLINE but haven't sent data since cutoffTime
        const staleDevices = await db.select().from(schema.devices)
          .where(sql`connectivity_status = 'ONLINE' AND (last_seen_at < ${cutoffTime} OR last_seen_at IS NULL)`);

        for (const dev of staleDevices) {
          await db.update(schema.devices)
            .set({ connectivityStatus: 'OFFLINE', updatedAt: new Date() })
            .where(sql`id = ${dev.id}`);

          await db.insert(schema.deviceStatusHistory).values({
            deviceId: dev.id,
            status: 'OFFLINE',
            details: `Device marked offline automatically after ${env.DEVICE_OFFLINE_THRESHOLD_SECONDS}s timeout`,
            timestamp: new Date(),
          });

          // Trigger offline alert if not existing
          const [existingAlert] = await db.select().from(schema.alerts)
            .where(sql`device_id = ${dev.id} AND alert_type = 'DEVICE_OFFLINE' AND is_resolved = false`)
            .limit(1);

          if (!existingAlert) {
            const [alert] = await db.insert(schema.alerts).values({
              farmId: dev.farmId,
              deviceId: dev.id,
              alertType: 'DEVICE_OFFLINE',
              severity: 'MEDIUM',
              title: `Wearable Collar Offline (${dev.deviceSerial})`,
              description: `Device ${dev.deviceSerial} has not sent telemetry in over ${env.DEVICE_OFFLINE_THRESHOLD_SECONDS} seconds.`,
              relatedSensorObservations: { lastSeenAt: dev.lastSeenAt },
              triggeredAt: new Date(),
            }).returning();

            wsHub.broadcast('alert.created', alert, dev.farmId);
          }

          wsHub.broadcast('device.status.updated', {
            deviceId: dev.id,
            deviceSerial: dev.deviceSerial,
            status: 'OFFLINE',
          }, dev.farmId);
        }
      } catch (err: any) {
        // Silently continue monitor
      }
    }, 15000);
  }

  public publish(topic: string, message: any) {
    if (this.client && this.client.connected) {
      this.client.publish(topic, JSON.stringify(message), { qos: 1 });
    }
  }

  public close() {
    if (this.offlineCheckInterval) {
      clearInterval(this.offlineCheckInterval);
    }
    if (this.client) {
      this.client.end();
      this.client = null;
    }
  }
}

export const mqttService = new MqttService();

