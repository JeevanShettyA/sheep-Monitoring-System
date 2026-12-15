import { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { getDb, schema } from '../../database/index.js';
import { sql } from 'drizzle-orm';

const settingsUpdateSchema = z.object({
  tempWarningMinCelsius: z.number().min(30).max(45).optional(),
  tempWarningMaxCelsius: z.number().min(35).max(48).optional(),
  tempCriticalMinCelsius: z.number().min(25).max(40).optional(),
  tempCriticalMaxCelsius: z.number().min(38).max(50).optional(),
  inactivityThresholdMinutes: z.number().int().positive().optional(),
  deviceOfflineThresholdSeconds: z.number().int().positive().optional(),
  lowBatteryThresholdPercentage: z.number().int().min(5).max(50).optional(),
  alertCooldownMinutes: z.number().int().positive().optional(),
  timezone: z.string().optional(),
  rawTelemetryRetentionDays: z.number().int().positive().optional(),
});

export const settingsRoutes: FastifyPluginAsync = async (fastify) => {
  // GET /api/settings
  fastify.get('/', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    const farmId = (request.query as { farmId?: string }).farmId || request.user.farmId;
    const db = getDb();

    if (!farmId) {
      return reply.status(400).send({ error: 'Farm ID required' });
    }

    const [settings] = await db.select().from(schema.systemSettings)
      .where(sql`farm_id = ${farmId}`)
      .limit(1);

    if (!settings) {
      // create default settings
      const [newSettings] = await db.insert(schema.systemSettings).values({
        farmId,
        timezone: 'Asia/Kolkata',
      }).returning();
      return reply.send(newSettings);
    }

    return reply.send(settings);
  });

  // PUT /api/settings
  fastify.put('/', { preHandler: [fastify.authorize(['SUPER_ADMIN', 'FARM_ADMIN'])] }, async (request, reply) => {
    const farmId = (request.query as { farmId?: string }).farmId || request.user.farmId;
    const body = settingsUpdateSchema.parse(request.body);
    const db = getDb();

    if (!farmId) {
      return reply.status(400).send({ error: 'Farm ID required' });
    }

    const [updated] = await db.update(schema.systemSettings)
      .set({
        ...body,
        updatedAt: new Date(),
      })
      .where(sql`farm_id = ${farmId}`)
      .returning();

    // Audit log
    await db.insert(schema.auditLogs).values({
      farmId,
      userId: request.user.id,
      action: 'SETTINGS_UPDATED',
      entityType: 'SYSTEM_SETTINGS',
      details: body,
    });

    return reply.send(updated);
  });
};

