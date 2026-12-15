import { FastifyPluginAsync } from 'fastify';
import { getDb, schema } from '../../database/index.js';
import { sql } from 'drizzle-orm';

export const notificationRoutes: FastifyPluginAsync = async (fastify) => {
  // GET /api/notifications
  fastify.get('/', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    const farmId = (request.query as { farmId?: string }).farmId || request.user.farmId;
    const db = getDb();

    const notifs = await db.select().from(schema.notifications)
      .where(farmId ? sql`farm_id = ${farmId}` : sql`1=1`)
      .orderBy(sql`created_at DESC`)
      .limit(30);

    return reply.send(notifs);
  });

  // POST /api/notifications/:id/read
  fastify.post('/:id/read', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const db = getDb();

    await db.update(schema.notifications)
      .set({ isRead: true })
      .where(sql`id = ${id}`);

    return reply.send({ success: true });
  });

  // GET /api/notifications/preferences
  fastify.get('/preferences', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    const db = getDb();
    const [pref] = await db.select().from(schema.notificationPreferences)
      .where(sql`user_id = ${request.user.id}`)
      .limit(1);

    if (!pref) {
      const [newPref] = await db.insert(schema.notificationPreferences).values({
        userId: request.user.id,
      }).returning();
      return reply.send(newPref);
    }

    return reply.send(pref);
  });
};

