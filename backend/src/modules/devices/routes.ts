import { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import argon2 from 'argon2';
import { getDb, schema } from '../../database/index.js';
import { sql } from 'drizzle-orm';

const deviceCreateSchema = z.object({
  farmId: z.string().uuid(),
  deviceSerial: z.string().min(3),
  model: z.string().default('ESP32-C3-ICM20948-TMP117'),
  firmwareVersion: z.string().default('v1.2.0'),
  mqttUsername: z.string().min(3),
  mqttPassword: z.string().min(6),
});

export const deviceRoutes: FastifyPluginAsync = async (fastify) => {
  // GET /api/devices - List devices with current assignment and battery status
  fastify.get('/', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    const query = request.query as {
      farmId?: string;
      status?: string;
      search?: string;
      lowBattery?: string;
    };

    const db = getDb();
    const farmId = query.farmId || request.user.farmId;

    const conditions = [];
    if (farmId) conditions.push(sql`d.farm_id = ${farmId}`);
    if (query.status) conditions.push(sql`d.connectivity_status = ${query.status}`);
    if (query.lowBattery === 'true') conditions.push(sql`d.battery_percentage <= 20`);
    if (query.search) {
      const term = `%${query.search.toLowerCase()}%`;
      conditions.push(sql`(LOWER(d.device_serial) LIKE ${term} OR LOWER(d.model) LIKE ${term})`);
    }

    const whereClause = conditions.length > 0 ? sql.join(conditions, sql` AND `) : sql`1=1`;

    const rawDevices = await db.execute(sql`
      SELECT 
        d.id,
        d.farm_id as "farmId",
        d.device_serial as "deviceSerial",
        d.model,
        d.firmware_version as "firmwareVersion",
        d.battery_percentage as "batteryPercentage",
        d.battery_voltage as "batteryVoltage",
        d.is_charging as "isCharging",
        d.connectivity_status as "connectivityStatus",
        d.last_seen_at as "lastSeenAt",
        d.last_ip_address as "lastIpAddress",
        d.wifi_rssi as "wifiRssi",
        d.created_at as "createdAt",
        s.id as "assignedSheepId",
        s.tag_number as "assignedSheepTag",
        s.display_name as "assignedSheepName"
      FROM devices d
      LEFT JOIN device_assignments da ON d.id = da.device_id AND da.is_active = true
      LEFT JOIN sheep s ON da.sheep_id = s.id
      WHERE ${whereClause}
      ORDER BY d.device_serial ASC
    `);

    const rows = (rawDevices as any).rows || rawDevices;
    return reply.send(rows);
  });

  // GET /api/devices/:id
  fastify.get('/:id', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const db = getDb();

    const [device] = await db.select().from(schema.devices).where(sql`id = ${id}`).limit(1);
    if (!device) return reply.status(404).send({ error: 'Device not found' });

    // Current assignment
    const [assignment] = await db.select().from(schema.deviceAssignments)
      .where(sql`device_id = ${id} AND is_active = true`)
      .limit(1);

    let assignedSheep = null;
    if (assignment) {
      const [s] = await db.select().from(schema.sheep).where(sql`id = ${assignment.sheepId}`).limit(1);
      assignedSheep = s;
    }

    // Status transition history
    const statusHistory = await db.select().from(schema.deviceStatusHistory)
      .where(sql`device_id = ${id}`)
      .orderBy(sql`timestamp DESC`)
      .limit(20);

    // Battery history
    const battHistory = await db.select().from(schema.batteryHistory)
      .where(sql`device_id = ${id}`)
      .orderBy(sql`timestamp DESC`)
      .limit(30);

    return reply.send({
      ...device,
      assignedSheep,
      statusHistory,
      batteryHistory: (battHistory || []).reverse(),
    });
  });

  // POST /api/devices - Register new wearable device
  fastify.post('/', { preHandler: [fastify.authorize(['SUPER_ADMIN', 'FARM_ADMIN', 'FARM_MANAGER'])] }, async (request, reply) => {
    const body = deviceCreateSchema.parse(request.body);
    const db = getDb();

    const [existing] = await db.select().from(schema.devices)
      .where(sql`device_serial = ${body.deviceSerial}`)
      .limit(1);

    if (existing) {
      return reply.status(409).send({ error: 'Conflict', message: `Device serial ${body.deviceSerial} already registered` });
    }

    const mqttPasswordHash = await argon2.hash(body.mqttPassword);

    const [newDevice] = await db.insert(schema.devices).values({
      farmId: body.farmId,
      deviceSerial: body.deviceSerial,
      model: body.model,
      firmwareVersion: body.firmwareVersion,
      mqttUsername: body.mqttUsername,
      mqttPasswordHash,
      batteryPercentage: 100,
      batteryVoltage: 4.2,
      connectivityStatus: 'OFFLINE',
    }).returning();

    return reply.status(201).send(newDevice);
  });
};

