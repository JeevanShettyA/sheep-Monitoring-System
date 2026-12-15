import { FastifyPluginAsync } from 'fastify';
import { getDb, schema } from '../../database/index.js';
import { sql } from 'drizzle-orm';

export const temperatureRoutes: FastifyPluginAsync = async (fastify) => {
  // GET /api/temperature/summary - Temperature analytics & trends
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

    // Aggregate statistics
    const statsResult: any = await db.execute(sql`
      SELECT 
        ROUND(AVG(temperature_celsius)::numeric, 2)::float as avg_temp,
        ROUND(MIN(temperature_celsius)::numeric, 2)::float as min_temp,
        ROUND(MAX(temperature_celsius)::numeric, 2)::float as max_temp,
        COUNT(CASE WHEN observation_flag = 'ELEVATED_OBSERVATION' THEN 1 END)::int as elevated_observations_count,
        COUNT(CASE WHEN is_valid = false THEN 1 END)::int as sensor_fault_count,
        COUNT(*)::int as total_readings
      FROM temperature_records
      WHERE ${whereClause}
    `);
    const stats = (statsResult as any).rows?.[0] || statsResult[0] || {};

    // Time-series breakdown
    const timeTrunc = range === 'month' ? sql`date_trunc('day', timestamp)` : sql`date_trunc('hour', timestamp)`;
    const timeFormat = range === 'month' ? 'MM/DD' : 'HH24:00';

    const timeSeriesResult: any = await db.execute(sql`
      SELECT 
        to_char(${timeTrunc}, ${timeFormat}) as time_slot,
        ROUND(AVG(temperature_celsius)::numeric, 2)::float as avg_temp,
        ROUND(MIN(temperature_celsius)::numeric, 2)::float as min_temp,
        ROUND(MAX(temperature_celsius)::numeric, 2)::float as max_temp
      FROM temperature_records
      WHERE ${whereClause}
      GROUP BY ${timeTrunc}
      ORDER BY ${timeTrunc} ASC
    `);
    const timeSeries = (timeSeriesResult as any).rows || timeSeriesResult;

    // Sheep with unusual temperature variations
    const sheepVariance: any = await db.execute(sql`
      SELECT 
        s.id as "sheepId",
        s.tag_number as "tagNumber",
        s.display_name as "displayName",
        ROUND(AVG(tr.temperature_celsius)::numeric, 2)::float as "avgTemp",
        ROUND(MAX(tr.temperature_celsius)::numeric, 2)::float as "maxTemp",
        COUNT(CASE WHEN tr.observation_flag = 'ELEVATED_OBSERVATION' THEN 1 END)::int as "elevatedCount"
      FROM temperature_records tr
      JOIN sheep s ON tr.sheep_id = s.id
      WHERE ${whereClause}
      GROUP BY s.id, s.tag_number, s.display_name
      ORDER BY "maxTemp" DESC
      LIMIT 10
    `);
    const varianceBySheep = (sheepVariance as any).rows || sheepVariance;

    return reply.send({
      disclaimer: 'Collar temperatures are measured via TMP117 at collar contact. Not a veterinary diagnostic core body temperature.',
      range,
      stats,
      timeSeries,
      varianceBySheep,
    });
  });

  // GET /api/temperature/sheep/:id
  fastify.get('/sheep/:id', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const db = getDb();

    const records = await db.select().from(schema.temperatureRecords)
      .where(sql`sheep_id = ${id}`)
      .orderBy(sql`timestamp DESC`)
      .limit(60);

    return reply.send((records || []).reverse());
  });
};

