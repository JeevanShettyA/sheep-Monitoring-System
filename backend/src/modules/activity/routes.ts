import { FastifyPluginAsync } from 'fastify';
import { getDb, schema } from '../../database/index.js';
import { sql } from 'drizzle-orm';

export const activityRoutes: FastifyPluginAsync = async (fastify) => {
  // GET /api/activity/summary - Activity analytics and breakdown
  fastify.get('/summary', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    const query = request.query as {
      farmId?: string;
      sheepId?: string;
      range?: 'day' | 'week' | 'month';
    };

    const db = getDb();
    const farmId = query.farmId || request.user.farmId;
    const range = query.range || 'day';

    const intervalSql = range === 'month' ? sql`NOW() - INTERVAL '30 days'` :
                        range === 'week' ? sql`NOW() - INTERVAL '7 days'` :
                        sql`NOW() - INTERVAL '24 hours'`;

    const conditions = [sql`timestamp >= ${intervalSql}`];
    if (farmId) conditions.push(sql`farm_id = ${farmId}`);
    if (query.sheepId) conditions.push(sql`sheep_id = ${query.sheepId}`);

    const whereClause = sql.join(conditions, sql` AND `);

    // Distribution by activity
    const activityTotals: any = await db.execute(sql`
      SELECT 
        activity,
        COUNT(*)::int as count,
        ROUND((COUNT(*)::numeric * 10 / 60)::numeric, 1)::float as duration_minutes,
        ROUND(AVG(movement_intensity)::numeric, 2)::float as avg_intensity,
        ROUND(AVG(confidence)::numeric, 2)::float as avg_confidence
      FROM activity_records
      WHERE ${whereClause}
      GROUP BY activity
    `);

    // Timeline series by hour or day
    const timeTrunc = range === 'month' ? sql`date_trunc('day', timestamp)` : sql`date_trunc('hour', timestamp)`;
    const timeFormat = range === 'month' ? 'MM/DD' : 'HH24:00';

    const timeline: any = await db.execute(sql`
      SELECT 
        to_char(${timeTrunc}, ${timeFormat}) as time_slot,
        COUNT(CASE WHEN activity = 'GRAZING' THEN 1 END)::int as grazing,
        COUNT(CASE WHEN activity = 'WALKING' THEN 1 END)::int as walking,
        COUNT(CASE WHEN activity = 'RESTING' THEN 1 END)::int as resting,
        COUNT(CASE WHEN activity = 'STANDING' THEN 1 END)::int as standing,
        COUNT(CASE WHEN activity = 'LYING' THEN 1 END)::int as lying,
        COUNT(CASE WHEN activity = 'RUNNING' THEN 1 END)::int as running,
        COUNT(CASE WHEN activity = 'UNKNOWN' THEN 1 END)::int as unknown
      FROM activity_records
      WHERE ${whereClause}
      GROUP BY ${timeTrunc}
      ORDER BY ${timeTrunc} ASC
    `);

    return reply.send({
      range,
      distribution: (activityTotals as any).rows || activityTotals,
      timeline: (timeline as any).rows || timeline,
    });
  });

  // GET /api/activity/sheep/:id
  fastify.get('/sheep/:id', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const db = getDb();

    const records = await db.select().from(schema.activityRecords)
      .where(sql`sheep_id = ${id}`)
      .orderBy(sql`timestamp DESC`)
      .limit(60);

    return reply.send((records || []).reverse());
  });
};

