import { FastifyPluginAsync } from 'fastify';
import { getDb, schema } from '../../database/index.js';
import { sql } from 'drizzle-orm';

export const historyRoutes: FastifyPluginAsync = async (fastify) => {
  // GET /api/history/months - Dynamically list all available historical years and months with record counts
  fastify.get('/months', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    const farmId = (request.query as { farmId?: string }).farmId || request.user.farmId;
    const db = getDb();
    const farmFilter = farmId ? sql`farm_id = ${farmId}` : sql`1=1`;

    const availableMonthsResult: any = await db.execute(sql`
      SELECT 
        EXTRACT(YEAR FROM timestamp)::int as year,
        EXTRACT(MONTH FROM timestamp)::int as month,
        to_char(timestamp, 'Month YYYY') as month_label,
        to_char(timestamp, 'Mon YYYY') as short_label,
        COUNT(*)::int as total_records,
        COUNT(DISTINCT sheep_id)::int as active_sheep_count,
        ROUND(AVG(temperature_celsius)::numeric, 2)::float as avg_temperature,
        ROUND(AVG(battery_percentage)::numeric, 1)::float as avg_battery
      FROM telemetry
      WHERE ${farmFilter}
      GROUP BY EXTRACT(YEAR FROM timestamp), EXTRACT(MONTH FROM timestamp), to_char(timestamp, 'Month YYYY'), to_char(timestamp, 'Mon YYYY')
      ORDER BY year DESC, month DESC
    `);

    const months = (availableMonthsResult as any).rows || availableMonthsResult;
    return reply.send(months);
  });

  // GET /api/history/monthly - Deep analysis and breakdown for a specific month and year
  fastify.get('/monthly', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    const query = request.query as {
      farmId?: string;
      year: string;
      month: string;
      sheepId?: string;
    };

    const db = getDb();
    const farmId = query.farmId || request.user.farmId;
    const year = parseInt(query.year || '2026', 10);
    const month = parseInt(query.month || '11', 10);

    const conditions = [
      sql`EXTRACT(YEAR FROM timestamp) = ${year}`,
      sql`EXTRACT(MONTH FROM timestamp) = ${month}`,
    ];
    if (farmId) conditions.push(sql`farm_id = ${farmId}`);
    if (query.sheepId) conditions.push(sql`sheep_id = ${query.sheepId}`);

    const whereClause = sql.join(conditions, sql` AND `);

    // 1. Overall Month Telemetry Statistics
    const monthSummaryResult: any = await db.execute(sql`
      SELECT 
        COUNT(*)::int as total_sensor_records,
        COUNT(DISTINCT sheep_id)::int as active_sheep_count,
        ROUND(AVG(temperature_celsius)::numeric, 2)::float as avg_temperature,
        ROUND(MIN(temperature_celsius)::numeric, 2)::float as min_temperature,
        ROUND(MAX(temperature_celsius)::numeric, 2)::float as max_temperature,
        ROUND(AVG(battery_percentage)::numeric, 1)::float as avg_battery_percentage,
        COUNT(CASE WHEN is_buffered = true THEN 1 END)::int as buffered_telemetry_records
      FROM telemetry
      WHERE ${whereClause}
    `);
    const monthSummary = (monthSummaryResult as any).rows?.[0] || monthSummaryResult[0] || {};

    // 2. Monthly Activity Breakdown (minutes)
    const activityResult: any = await db.execute(sql`
      SELECT 
        activity,
        COUNT(*)::int as samples_count,
        ROUND((COUNT(*)::numeric * 10 / 60)::numeric, 1)::float as duration_minutes,
        ROUND(AVG(movement_intensity)::numeric, 2)::float as avg_movement_intensity
      FROM activity_records
      WHERE ${whereClause}
      GROUP BY activity
    `);
    const activityBreakdown = (activityResult as any).rows || activityResult;

    // 3. Alerts in this Month
    const alertConditions = [
      sql`EXTRACT(YEAR FROM triggered_at) = ${year}`,
      sql`EXTRACT(MONTH FROM triggered_at) = ${month}`,
    ];
    if (farmId) alertConditions.push(sql`farm_id = ${farmId}`);
    if (query.sheepId) alertConditions.push(sql`sheep_id = ${query.sheepId}`);
    const alertWhere = sql.join(alertConditions, sql` AND `);

    const alertCountResult: any = await db.execute(sql`
      SELECT 
        COUNT(*)::int as total_alerts,
        COUNT(CASE WHEN severity = 'CRITICAL' THEN 1 END)::int as critical_alerts,
        COUNT(CASE WHEN severity = 'HIGH' THEN 1 END)::int as high_alerts,
        COUNT(CASE WHEN alert_type = 'LOW_WEARABLE_BATTERY' THEN 1 END)::int as battery_alerts,
        COUNT(CASE WHEN alert_type = 'DEVICE_OFFLINE' THEN 1 END)::int as offline_alerts
      FROM alerts
      WHERE ${alertWhere}
    `);
    const alertsSummary = (alertCountResult as any).rows?.[0] || alertCountResult[0] || {};

    // 4. Daily Breakdown inside the Month (for interactive day-by-day exploration)
    const dailyBreakdownResult: any = await db.execute(sql`
      SELECT 
        EXTRACT(DAY FROM timestamp)::int as day_number,
        to_char(timestamp, 'YYYY-MM-DD') as date_str,
        COUNT(*)::int as total_records,
        ROUND(AVG(temperature_celsius)::numeric, 2)::float as avg_temp,
        ROUND(AVG(battery_percentage)::numeric, 1)::float as avg_battery,
        COUNT(DISTINCT sheep_id)::int as sheep_active
      FROM telemetry
      WHERE ${whereClause}
      GROUP BY EXTRACT(DAY FROM timestamp), to_char(timestamp, 'YYYY-MM-DD')
      ORDER BY day_number ASC
    `);
    const dailyBreakdown = (dailyBreakdownResult as any).rows || dailyBreakdownResult;

    // 5. Weekly Breakdown inside the Month
    const weeklyBreakdownResult: any = await db.execute(sql`
      SELECT 
        EXTRACT(WEEK FROM timestamp)::int as week_number,
        COUNT(*)::int as total_records,
        ROUND(AVG(temperature_celsius)::numeric, 2)::float as avg_temp,
        COUNT(DISTINCT sheep_id)::int as sheep_active
      FROM telemetry
      WHERE ${whereClause}
      GROUP BY EXTRACT(WEEK FROM timestamp)
      ORDER BY week_number ASC
    `);
    const weeklyBreakdown = (weeklyBreakdownResult as any).rows || weeklyBreakdownResult;

    return reply.send({
      year,
      month,
      summary: monthSummary,
      activityBreakdown,
      alertsSummary,
      dailyBreakdown,
      weeklyBreakdown,
    });
  });

  // GET /api/history/telemetry - Paginated sensor history with fine-grained filters
  fastify.get('/telemetry', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    const query = request.query as {
      farmId?: string;
      sheepId?: string;
      deviceId?: string;
      startDate?: string;
      endDate?: string;
      activity?: string;
      minTemp?: string;
      maxTemp?: string;
      page?: string;
      limit?: string;
    };

    const db = getDb();
    const farmId = query.farmId || request.user.farmId;
    const page = Math.max(1, parseInt(query.page || '1', 10));
    const limit = Math.min(100, Math.max(1, parseInt(query.limit || '50', 10)));
    const offset = (page - 1) * limit;

    const conditions = [];
    if (farmId) conditions.push(sql`t.farm_id = ${farmId}`);
    if (query.sheepId) conditions.push(sql`t.sheep_id = ${query.sheepId}`);
    if (query.deviceId) conditions.push(sql`t.device_id = ${query.deviceId}`);
    if (query.startDate) conditions.push(sql`t.timestamp >= ${new Date(query.startDate)}`);
    if (query.endDate) conditions.push(sql`t.timestamp <= ${new Date(query.endDate)}`);
    if (query.minTemp) conditions.push(sql`t.temperature_celsius >= ${parseFloat(query.minTemp)}`);
    if (query.maxTemp) conditions.push(sql`t.temperature_celsius <= ${parseFloat(query.maxTemp)}`);

    const whereClause = conditions.length > 0 ? sql.join(conditions, sql` AND `) : sql`1=1`;

    const recordsResult = await db.execute(sql`
      SELECT 
        t.id,
        t.timestamp,
        t.sequence_number as "sequenceNumber",
        s.tag_number as "sheepTag",
        s.display_name as "sheepName",
        d.device_serial as "deviceSerial",
        t.temperature_celsius as "temperatureCelsius",
        t.movement_intensity as "movementIntensity",
        t.accel_magnitude as "accelMagnitude",
        t.gyro_magnitude as "gyroMagnitude",
        t.pitch,
        t.roll,
        t.battery_percentage as "batteryPercentage",
        t.battery_voltage as "batteryVoltage",
        t.wifi_rssi as "wifiRssi",
        t.is_buffered as "isBuffered",
        (SELECT activity FROM activity_records WHERE sheep_id = t.sheep_id AND timestamp = t.timestamp LIMIT 1) as activity
      FROM telemetry t
      JOIN sheep s ON t.sheep_id = s.id
      JOIN devices d ON t.device_id = d.id
      WHERE ${whereClause}
      ORDER BY t.timestamp DESC
      LIMIT ${limit} OFFSET ${offset}
    `);

    const countResult: any = await db.execute(sql`
      SELECT COUNT(*)::int as total FROM telemetry t WHERE ${whereClause}
    `);
    const total = countResult[0]?.total || countResult.rows?.[0]?.total || 0;

    const rows = (recordsResult as any).rows || recordsResult;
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

  // GET /api/history/yearly - Month-by-month and Year-by-year comparison
  fastify.get('/yearly', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    const farmId = (request.query as { farmId?: string }).farmId || request.user.farmId;
    const db = getDb();
    const farmFilter = farmId ? sql`farm_id = ${farmId}` : sql`1=1`;

    const yearMonthData: any = await db.execute(sql`
      SELECT 
        EXTRACT(YEAR FROM timestamp)::int as year,
        EXTRACT(MONTH FROM timestamp)::int as month,
        to_char(timestamp, 'Mon') as month_name,
        COUNT(*)::int as total_records,
        COUNT(DISTINCT sheep_id)::int as active_sheep,
        ROUND(AVG(temperature_celsius)::numeric, 2)::float as avg_temperature,
        ROUND(AVG(movement_intensity)::numeric, 2)::float as avg_intensity,
        ROUND(AVG(battery_percentage)::numeric, 1)::float as avg_battery
      FROM telemetry
      WHERE ${farmFilter}
      GROUP BY EXTRACT(YEAR FROM timestamp), EXTRACT(MONTH FROM timestamp), to_char(timestamp, 'Mon')
      ORDER BY year ASC, month ASC
    `);

    const rows = (yearMonthData as any).rows || yearMonthData;
    return reply.send(rows);
  });
};

