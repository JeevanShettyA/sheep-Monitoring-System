import { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { getDb, schema } from '../../database/index.js';
import { sql } from 'drizzle-orm';

const sheepCreateSchema = z.object({
  farmId: z.string().uuid(),
  tagNumber: z.string().min(1),
  displayName: z.string().min(1),
  breed: z.string().min(1),
  gender: z.enum(['MALE', 'FEMALE', 'WETHER']),
  estimatedAgeMonths: z.number().int().nonnegative().optional(),
  weightKg: z.number().positive().optional(),
  enclosureId: z.string().uuid().optional(),
  monitoringStatus: z.enum(['ACTIVE', 'INACTIVE', 'QUARANTINE', 'SOLD', 'DECEASED']).default('ACTIVE'),
  notes: z.string().optional(),
  assignedDeviceId: z.string().uuid().optional(),
});

const sheepUpdateSchema = sheepCreateSchema.partial();

export const sheepRoutes: FastifyPluginAsync = async (fastify) => {
  // GET /api/sheep - Filtered and paginated sheep list with active device & latest sensor metrics
  fastify.get('/', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    const query = request.query as {
      farmId?: string;
      search?: string;
      breed?: string;
      gender?: string;
      status?: string;
      enclosureId?: string;
      page?: string;
      limit?: string;
    };

    const db = getDb();
    const farmId = query.farmId || request.user.farmId;
    const page = Math.max(1, parseInt(query.page || '1', 10));
    const limit = Math.min(100, Math.max(1, parseInt(query.limit || '50', 10)));
    const offset = (page - 1) * limit;

    // Build conditions
    const conditions = [sql`s.is_archived = false`];
    if (farmId) conditions.push(sql`s.farm_id = ${farmId}`);
    if (query.search) {
      const term = `%${query.search.toLowerCase()}%`;
      conditions.push(sql`(LOWER(s.display_name) LIKE ${term} OR LOWER(s.tag_number) LIKE ${term})`);
    }
    if (query.breed) conditions.push(sql`s.breed = ${query.breed}`);
    if (query.gender) conditions.push(sql`s.gender = ${query.gender}`);
    if (query.status) conditions.push(sql`s.monitoring_status = ${query.status}`);
    if (query.enclosureId) conditions.push(sql`s.enclosure_id = ${query.enclosureId}`);

    const whereClause = sql.join(conditions, sql` AND `);

    // Query sheep with current active device assignment, latest activity, and latest temp
    const rawSheep = await db.execute(sql`
      SELECT 
        s.id,
        s.farm_id as "farmId",
        s.tag_number as "tagNumber",
        s.display_name as "displayName",
        s.breed,
        s.gender,
        s.estimated_age_months as "estimatedAgeMonths",
        s.weight_kg as "weightKg",
        s.enclosure_id as "enclosureId",
        e.name as "enclosureName",
        s.monitoring_status as "monitoringStatus",
        s.notes,
        s.created_at as "createdAt",
        d.id as "deviceId",
        d.device_serial as "deviceSerial",
        d.battery_percentage as "batteryPercentage",
        d.battery_voltage as "batteryVoltage",
        d.connectivity_status as "connectivityStatus",
        d.last_seen_at as "lastSeenAt",
        d.wifi_rssi as "wifiRssi",
        -- Latest classified activity
        (SELECT activity FROM activity_records WHERE sheep_id = s.id ORDER BY timestamp DESC LIMIT 1) as "currentActivity",
        (SELECT movement_intensity FROM activity_records WHERE sheep_id = s.id ORDER BY timestamp DESC LIMIT 1) as "movementIntensity",
        -- Latest temperature reading
        (SELECT temperature_celsius FROM temperature_records WHERE sheep_id = s.id ORDER BY timestamp DESC LIMIT 1) as "lastTemperature",
        -- Unresolved alerts count
        (SELECT COUNT(*)::int FROM alerts WHERE sheep_id = s.id AND is_resolved = false) as "unresolvedAlertsCount"
      FROM sheep s
      LEFT JOIN enclosures e ON s.enclosure_id = e.id
      LEFT JOIN device_assignments da ON s.id = da.sheep_id AND da.is_active = true
      LEFT JOIN devices d ON da.device_id = d.id
      WHERE ${whereClause}
      ORDER BY s.display_name ASC
      LIMIT ${limit} OFFSET ${offset}
    `);

    // Total count query
    const countResult: any = await db.execute(sql`
      SELECT COUNT(*)::int as total
      FROM sheep s
      WHERE ${whereClause}
    `);
    const total = countResult[0]?.total || countResult.rows?.[0]?.total || 0;

    const rows = (rawSheep as any).rows || rawSheep;
    return reply.send({
      data: rows,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  });

  // GET /api/sheep/:id - Individual Comprehensive Profile
  fastify.get('/:id', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const db = getDb();

    const [sheepItem] = await db.select().from(schema.sheep).where(sql`id = ${id}`).limit(1);
    if (!sheepItem) {
      return reply.status(404).send({ error: 'Not Found', message: 'Sheep not found' });
    }

    // Active device assignment
    const [assignment] = await db.select().from(schema.deviceAssignments)
      .where(sql`sheep_id = ${id} AND is_active = true`)
      .limit(1);

    let assignedDevice = null;
    if (assignment) {
      const [dev] = await db.select().from(schema.devices).where(sql`id = ${assignment.deviceId}`).limit(1);
      assignedDevice = dev;
    }

    // Recent 24h telemetry trend
    const recentTelemetry = await db.select().from(schema.telemetry)
      .where(sql`sheep_id = ${id}`)
      .orderBy(sql`timestamp DESC`)
      .limit(30);

    // Recent 24h temperature trend
    const recentTemperatures = await db.select().from(schema.temperatureRecords)
      .where(sql`sheep_id = ${id}`)
      .orderBy(sql`timestamp DESC`)
      .limit(30);

    // Activity distribution summary (last 7 days)
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 3600 * 1000);
    const activitySummary: any = await db.execute(sql`
      SELECT 
        activity,
        COUNT(*)::int as count,
        AVG(confidence)::float as "avgConfidence",
        AVG(movement_intensity)::float as "avgIntensity"
      FROM activity_records
      WHERE sheep_id = ${id} AND timestamp >= ${sevenDaysAgo}
      GROUP BY activity
    `);

    // Unresolved and recent alerts
    const sheepAlerts = await db.select().from(schema.alerts)
      .where(sql`sheep_id = ${id}`)
      .orderBy(sql`triggered_at DESC`)
      .limit(10);

    // Clinical health observations
    const observations = await db.select().from(schema.healthObservations)
      .where(sql`sheep_id = ${id}`)
      .orderBy(sql`observation_date DESC`)
      .limit(10);

    return reply.send({
      ...sheepItem,
      assignedDevice,
      recentTelemetry: (recentTelemetry || []).reverse(),
      recentTemperatures: (recentTemperatures || []).reverse(),
      activitySummary: (activitySummary as any).rows || activitySummary,
      alerts: sheepAlerts,
      healthObservations: observations,
    });
  });

  // GET /api/sheep/:id/monthly-analysis - Day-by-day full month breakdown for circular radial analysis
  fastify.get('/:id/monthly-analysis', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    try {
      const { id } = request.params as { id: string };
      const q = request.query as { year?: string; month?: string };
      const now = new Date();
      const year = Number(q.year) || now.getUTCFullYear();
      const month = Number(q.month) || (now.getUTCMonth() + 1); // 1-12

      const startDate = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0));
      const endDate = new Date(Date.UTC(year, month, 1, 0, 0, 0));
      const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();

      const db = getDb();

      const actRes: any = await db.execute(sql`
        SELECT
          EXTRACT(DAY FROM timestamp)::int as day,
          activity,
          COUNT(*)::int as count
        FROM activity_records
        WHERE sheep_id = ${id} AND timestamp >= ${startDate} AND timestamp < ${endDate}
        GROUP BY EXTRACT(DAY FROM timestamp)::int, activity
      `);
      const actRows: any[] = (actRes as any).rows || actRes || [];

      const tempRes: any = await db.execute(sql`
        SELECT
          EXTRACT(DAY FROM timestamp)::int as day,
          ROUND(AVG(temperature_celsius)::numeric, 2)::float as "avgTemp"
        FROM temperature_records
        WHERE sheep_id = ${id} AND timestamp >= ${startDate} AND timestamp < ${endDate} AND is_valid = true
        GROUP BY EXTRACT(DAY FROM timestamp)::int
      `);
      const tempRows: any[] = (tempRes as any).rows || tempRes || [];

      const alertRes: any = await db.execute(sql`
        SELECT
          EXTRACT(DAY FROM triggered_at)::int as day,
          COUNT(*)::int as count
        FROM alerts
        WHERE sheep_id = ${id} AND triggered_at >= ${startDate} AND triggered_at < ${endDate}
        GROUP BY EXTRACT(DAY FROM triggered_at)::int
      `);
      const alertRows: any[] = (alertRes as any).rows || alertRes || [];

      const tempByDay = new Map<number, number>();
      tempRows.forEach((r) => tempByDay.set(Number(r.day), Number(r.avgTemp)));

      const alertsByDay = new Map<number, number>();
      alertRows.forEach((r) => alertsByDay.set(Number(r.day), Number(r.count)));

      const actByDay = new Map<number, Record<string, number>>();
      const monthActivityTotals: Record<string, number> = {};

      actRows.forEach((r) => {
        const d = Number(r.day);
        const c = Number(r.count);
        if (!actByDay.has(d)) actByDay.set(d, {});
        actByDay.get(d)![r.activity] = c;
        monthActivityTotals[r.activity] = (monthActivityTotals[r.activity] || 0) + c;
      });

      const days = [];
      let totalMonthSamples = 0;
      let activeDays = 0;

      for (let d = 1; d <= daysInMonth; d++) {
        const activities = actByDay.get(d) || {};
        const entries = Object.entries(activities).sort((a, b) => b[1] - a[1]);
        const dayTotal = entries.reduce((sum, [, c]) => sum + c, 0);
        if (dayTotal > 0) activeDays++;
        totalMonthSamples += dayTotal;

        const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        days.push({
          day: d,
          date: dateStr,
          totalSamples: dayTotal,
          dominantActivity: entries[0]?.[0] || null,
          avgTemp: tempByDay.get(d) ?? null,
          alertCount: alertsByDay.get(d) || 0,
          activities,
        });
      }

      const sortedMonthActivities = Object.entries(monthActivityTotals)
        .sort((a, b) => b[1] - a[1])
        .map(([activity, count]) => ({ activity, count }));

      return reply.send({
        year,
        month,
        daysInMonth,
        totalSamples: totalMonthSamples,
        activeDays,
        dominantActivity: sortedMonthActivities[0]?.activity || null,
        activityTotals: sortedMonthActivities,
        days,
      });
    } catch (err: any) {
      console.error('[Monthly Analysis Error]', err?.message);
      return reply.status(500).send({ error: 'Failed to load monthly analysis' });
    }
  });

  // POST /api/sheep - Register Sheep
  fastify.post('/', { preHandler: [fastify.authorize(['SUPER_ADMIN', 'FARM_ADMIN', 'FARM_MANAGER'])] }, async (request, reply) => {
    const body = sheepCreateSchema.parse(request.body);
    const db = getDb();

    // Check tag uniqueness within farm
    const [existing] = await db.select().from(schema.sheep)
      .where(sql`farm_id = ${body.farmId} AND tag_number = ${body.tagNumber}`)
      .limit(1);

    if (existing) {
      return reply.status(409).send({ error: 'Conflict', message: `Ear tag #${body.tagNumber} already exists in this farm.` });
    }

    const [newSheep] = await db.insert(schema.sheep).values({
      farmId: body.farmId,
      tagNumber: body.tagNumber,
      displayName: body.displayName,
      breed: body.breed,
      gender: body.gender,
      estimatedAgeMonths: body.estimatedAgeMonths,
      weightKg: body.weightKg,
      enclosureId: body.enclosureId,
      monitoringStatus: body.monitoringStatus,
      notes: body.notes,
    }).returning();

    // If initial device assignment requested
    if (body.assignedDeviceId) {
      // Deactivate any prior assignment on this device
      await db.update(schema.deviceAssignments)
        .set({ isActive: false, unassignedAt: new Date() })
        .where(sql`device_id = ${body.assignedDeviceId} AND is_active = true`);

      await db.insert(schema.deviceAssignments).values({
        deviceId: body.assignedDeviceId,
        sheepId: newSheep.id,
        isActive: true,
        notes: `Initial collar assignment at registration`,
      });
    }

    return reply.status(201).send(newSheep);
  });

  // PUT /api/sheep/:id - Update Sheep
  fastify.put('/:id', { preHandler: [fastify.authorize(['SUPER_ADMIN', 'FARM_ADMIN', 'FARM_MANAGER', 'VETERINARY_VIEWER'])] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = sheepUpdateSchema.parse(request.body);
    const db = getDb();

    const [updated] = await db.update(schema.sheep)
      .set({
        ...body,
        updatedAt: new Date(),
      })
      .where(sql`id = ${id}`)
      .returning();

    if (!updated) {
      return reply.status(404).send({ error: 'Not Found', message: 'Sheep not found' });
    }

    return reply.send(updated);
  });

  // DELETE /api/sheep/:id - Soft delete / archive
  fastify.delete('/:id', { preHandler: [fastify.authorize(['SUPER_ADMIN', 'FARM_ADMIN'])] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const db = getDb();

    // Soft delete: marks is_archived = true and monitoringStatus = 'INACTIVE'
    // This strictly preserves all historical telemetry, activity and alerts!
    await db.update(schema.sheep)
      .set({ isArchived: true, monitoringStatus: 'INACTIVE', updatedAt: new Date() })
      .where(sql`id = ${id}`);

    // Deactivate active device assignment
    await db.update(schema.deviceAssignments)
      .set({ isActive: false, unassignedAt: new Date(), notes: 'Deactivated due to sheep archival' })
      .where(sql`sheep_id = ${id} AND is_active = true`);

    return reply.send({ message: 'Sheep archived safely. Historical records remain fully preserved.' });
  });

  // POST /api/sheep/:id/assign-device
  fastify.post('/:id/assign-device', { preHandler: [fastify.authorize(['SUPER_ADMIN', 'FARM_ADMIN', 'FARM_MANAGER'])] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const { deviceId, notes } = request.body as { deviceId: string; notes?: string };
    const db = getDb();

    // Verify sheep
    const [targetSheep] = await db.select().from(schema.sheep).where(sql`id = ${id}`).limit(1);
    if (!targetSheep) return reply.status(404).send({ error: 'Sheep not found' });

    // Verify device
    const [targetDevice] = await db.select().from(schema.devices).where(sql`id = ${deviceId}`).limit(1);
    if (!targetDevice) return reply.status(404).send({ error: 'Device not found' });

    // Deactivate any active assignment for this sheep
    await db.update(schema.deviceAssignments)
      .set({ isActive: false, unassignedAt: new Date(), notes: 'Replaced with new collar unit' })
      .where(sql`sheep_id = ${id} AND is_active = true`);

    // Deactivate any active assignment for this device on another sheep
    await db.update(schema.deviceAssignments)
      .set({ isActive: false, unassignedAt: new Date(), notes: 'Transferred to different sheep' })
      .where(sql`device_id = ${deviceId} AND is_active = true`);

    // Create new active assignment
    const [assignment] = await db.insert(schema.deviceAssignments).values({
      deviceId,
      sheepId: id,
      isActive: true,
      notes: notes || `Collar assigned to ${targetSheep.displayName}`,
    }).returning();

    // Audit log
    await db.insert(schema.auditLogs).values({
      farmId: targetSheep.farmId,
      userId: request.user.id,
      action: 'DEVICE_ASSIGNED',
      entityType: 'SHEEP',
      entityId: id,
      details: { deviceId, deviceSerial: targetDevice.deviceSerial, sheepTag: targetSheep.tagNumber },
    });

    return reply.send({ message: 'Device assigned successfully', assignment });
  });

  // POST /api/sheep/:id/unassign-device
  fastify.post('/:id/unassign-device', { preHandler: [fastify.authorize(['SUPER_ADMIN', 'FARM_ADMIN', 'FARM_MANAGER'])] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const db = getDb();

    await db.update(schema.deviceAssignments)
      .set({ isActive: false, unassignedAt: new Date(), notes: 'Manual collar unassignment' })
      .where(sql`sheep_id = ${id} AND is_active = true`);

    return reply.send({ message: 'Collar unassigned successfully. Past telemetry records remain intact.' });
  });
};

