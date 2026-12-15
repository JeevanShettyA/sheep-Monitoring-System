import { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { getDb, schema } from '../../database/index.js';
import { sql } from 'drizzle-orm';
import { wsHub } from '../../websocket/index.js';

const resolveAlertSchema = z.object({
  resolutionNotes: z.string().min(3),
});

export const alertRoutes: FastifyPluginAsync = async (fastify) => {
  // GET /api/alerts - Filtered alerts with sheep & device details
  fastify.get('/', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    const query = request.query as {
      farmId?: string;
      severity?: string;
      isResolved?: string;
      isAcknowledged?: string;
      sheepId?: string;
      alertType?: string;
      page?: string;
      limit?: string;
    };

    const db = getDb();
    const farmId = query.farmId || request.user.farmId;
    const page = Math.max(1, parseInt(query.page || '1', 10));
    const limit = Math.min(100, Math.max(1, parseInt(query.limit || '50', 10)));
    const offset = (page - 1) * limit;

    const conditions = [];
    if (farmId) conditions.push(sql`a.farm_id = ${farmId}`);
    if (query.severity) conditions.push(sql`a.severity = ${query.severity}`);
    if (query.isResolved !== undefined) conditions.push(sql`a.is_resolved = ${query.isResolved === 'true'}`);
    if (query.isAcknowledged !== undefined) conditions.push(sql`a.is_acknowledged = ${query.isAcknowledged === 'true'}`);
    if (query.sheepId) conditions.push(sql`a.sheep_id = ${query.sheepId}`);
    if (query.alertType) conditions.push(sql`a.alert_type = ${query.alertType}`);

    const whereClause = conditions.length > 0 ? sql.join(conditions, sql` AND `) : sql`1=1`;

    const rawAlerts = await db.execute(sql`
      SELECT 
        a.id,
        a.farm_id as "farmId",
        a.sheep_id as "sheepId",
        a.device_id as "deviceId",
        a.alert_type as "alertType",
        a.severity,
        a.title,
        a.description,
        a.related_sensor_observations as "relatedSensorObservations",
        a.triggered_at as "triggeredAt",
        a.is_acknowledged as "isAcknowledged",
        a.acknowledged_at as "acknowledgedAt",
        a.is_resolved as "isResolved",
        a.resolved_at as "resolvedAt",
        a.resolution_notes as "resolutionNotes",
        s.tag_number as "sheepTag",
        s.display_name as "sheepName",
        d.device_serial as "deviceSerial",
        u_ack.full_name as "acknowledgedByName",
        u_res.full_name as "resolvedByName"
      FROM alerts a
      LEFT JOIN sheep s ON a.sheep_id = s.id
      LEFT JOIN devices d ON a.device_id = d.id
      LEFT JOIN users u_ack ON a.acknowledged_by_user_id = u_ack.id
      LEFT JOIN users u_res ON a.resolved_by_user_id = u_res.id
      WHERE ${whereClause}
      ORDER BY a.triggered_at DESC
      LIMIT ${limit} OFFSET ${offset}
    `);

    const countResult: any = await db.execute(sql`
      SELECT COUNT(*)::int as total FROM alerts a WHERE ${whereClause}
    `);
    const total = countResult[0]?.total || countResult.rows?.[0]?.total || 0;

    const rows = (rawAlerts as any).rows || rawAlerts;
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

  // POST /api/alerts/:id/acknowledge
  fastify.post('/:id/acknowledge', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const db = getDb();

    const [updated] = await db.update(schema.alerts)
      .set({
        isAcknowledged: true,
        acknowledgedAt: new Date(),
        acknowledgedByUserId: request.user.id,
        updatedAt: new Date(),
      })
      .where(sql`id = ${id}`)
      .returning();

    if (!updated) return reply.status(404).send({ error: 'Alert not found' });

    await db.insert(schema.alertEvents).values({
      alertId: id,
      userId: request.user.id,
      eventType: 'ACKNOWLEDGED',
      comment: `Acknowledged by ${request.user.fullName}`,
    });

    wsHub.broadcast('alert.updated', updated, updated.farmId);
    return reply.send(updated);
  });

  // POST /api/alerts/:id/resolve
  fastify.post('/:id/resolve', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = resolveAlertSchema.parse(request.body);
    const db = getDb();

    const [updated] = await db.update(schema.alerts)
      .set({
        isResolved: true,
        resolvedAt: new Date(),
        resolvedByUserId: request.user.id,
        resolutionNotes: body.resolutionNotes,
        updatedAt: new Date(),
      })
      .where(sql`id = ${id}`)
      .returning();

    if (!updated) return reply.status(404).send({ error: 'Alert not found' });

    await db.insert(schema.alertEvents).values({
      alertId: id,
      userId: request.user.id,
      eventType: 'RESOLVED',
      comment: body.resolutionNotes,
    });

    wsHub.broadcast('alert.updated', updated, updated.farmId);
    return reply.send(updated);
  });
};

