import { FastifyPluginAsync } from 'fastify';
import { getDb } from '../../database/index.js';
import { sql } from 'drizzle-orm';
import fs from 'fs';
import path from 'path';

export const ML_DATASET_CSV_PATH = path.resolve(process.cwd(), 'data', 'ml_training_dataset.csv');
const CSV_HEADER =
  'id,timestamp_utc,device_serial,sheep_tag,ground_truth_label,seq,' +
  'ax,ay,az,gx,gy,gz,accel_mag_g,gyro_mag_rad,dynamic_mov,' +
  'accel_std,gyro_std,jerk_g_s,pitch_deg,roll_deg,temp_c,wifi_rssi\n';

export interface RecordingSessionState {
  isRecording: boolean;
  label: string;
  target: string; // 'ALL' or specific sheepTag/deviceSerial
  startedAt: string | null;
  sessionCount: number;
}

const recordingState: RecordingSessionState = {
  isRecording: false,
  label: 'GRAZING',
  target: 'ALL',
  startedAt: null,
  sessionCount: 0,
};

export function getActiveRecordingLabel(deviceSerial: string, sheepTag: string): string | null {
  if (!recordingState.isRecording || !recordingState.label) return null;
  if (
    recordingState.target === 'ALL' ||
    recordingState.target === sheepTag ||
    recordingState.target === deviceSerial
  ) {
    return recordingState.label;
  }
  return null;
}

export function incrementRecordingSessionCount() {
  recordingState.sessionCount += 1;
}

let datasetFileInitialized = false;

export function appendSampleToDatasetFile(sample: {
  id: string;
  timestamp: Date;
  deviceSerial: string;
  sheepTag: string;
  label: string;
  seq: number;
  ax: number;
  ay: number;
  az: number;
  gx: number;
  gy: number;
  gz: number;
  accelMag: number;
  gyroMag: number;
  dynamicMov: number;
  accelStd: number;
  gyroStd: number;
  jerkGPerSec: number;
  pitch: number;
  roll: number;
  tempC: number;
  wifiRssi: number;
}) {
  try {
    if (!datasetFileInitialized) {
      const dir = path.dirname(ML_DATASET_CSV_PATH);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      if (!fs.existsSync(ML_DATASET_CSV_PATH)) {
        fs.writeFileSync(ML_DATASET_CSV_PATH, CSV_HEADER, 'utf8');
      }
      datasetFileInitialized = true;
    }
    const line =
      [
        sample.id,
        sample.timestamp.toISOString(),
        sample.deviceSerial,
        sample.sheepTag,
        sample.label,
        sample.seq,
        sample.ax.toFixed(4),
        sample.ay.toFixed(4),
        sample.az.toFixed(4),
        sample.gx.toFixed(4),
        sample.gy.toFixed(4),
        sample.gz.toFixed(4),
        sample.accelMag.toFixed(4),
        sample.gyroMag.toFixed(4),
        sample.dynamicMov.toFixed(4),
        sample.accelStd.toFixed(4),
        sample.gyroStd.toFixed(4),
        sample.jerkGPerSec.toFixed(3),
        sample.pitch.toFixed(2),
        sample.roll.toFixed(2),
        sample.tempC.toFixed(2),
        sample.wifiRssi,
      ].join(',') + '\n';
    fs.promises.appendFile(ML_DATASET_CSV_PATH, line, 'utf8').catch(() => {});
  } catch {}
}

async function syncDatasetFileFromDb() {
  try {
    const db = getDb();
    const rowsRes: any = await db.execute(sql`
      SELECT
        id, timestamp, device_serial, sheep_tag, ground_truth_label, sequence_number,
        accel_x, accel_y, accel_z, gyro_x, gyro_y, gyro_z,
        accel_magnitude, gyro_magnitude, movement_intensity,
        accel_std, gyro_std, jerk_g_s, pitch, roll,
        temperature_celsius, wifi_rssi
      FROM ml_training_samples
      ORDER BY timestamp ASC
    `);
    const rows: any[] = (rowsRes as any).rows || rowsRes || [];
    const dir = path.dirname(ML_DATASET_CSV_PATH);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const body = rows
      .map((r) =>
        [
          r.id,
          new Date(r.timestamp).toISOString(),
          r.device_serial,
          r.sheep_tag,
          r.ground_truth_label,
          r.sequence_number,
          Number(r.accel_x).toFixed(4),
          Number(r.accel_y).toFixed(4),
          Number(r.accel_z).toFixed(4),
          Number(r.gyro_x).toFixed(4),
          Number(r.gyro_y).toFixed(4),
          Number(r.gyro_z).toFixed(4),
          Number(r.accel_magnitude).toFixed(4),
          Number(r.gyro_magnitude).toFixed(4),
          Number(r.movement_intensity).toFixed(4),
          Number(r.accel_std).toFixed(4),
          Number(r.gyro_std).toFixed(4),
          Number(r.jerk_g_s).toFixed(3),
          Number(r.pitch).toFixed(2),
          Number(r.roll).toFixed(2),
          Number(r.temperature_celsius).toFixed(2),
          r.wifi_rssi ?? -55,
        ].join(',')
      )
      .join('\n');
    await fs.promises.writeFile(ML_DATASET_CSV_PATH, CSV_HEADER + (body ? body + '\n' : ''), 'utf8');
  } catch (err: any) {
    console.warn('[Dataset CSV Sync Warn]', err?.message);
  }
}

export const datasetRoutes: FastifyPluginAsync = async (fastify) => {
  // GET /api/dataset/recording - Get current ground-truth recording status
  fastify.get('/recording', { preHandler: [fastify.authenticate] }, async (_request, reply) => {
    return reply.send(recordingState);
  });

  // POST /api/dataset/recording - Start, switch label, or stop recording ML training samples
  fastify.post('/recording', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    const body = (request.body || {}) as {
      isRecording?: boolean;
      label?: string;
      target?: string;
    };

    if (body.label) {
      recordingState.label = body.label.trim().toUpperCase();
    }
    if (body.target) {
      recordingState.target = body.target.trim();
    }
    if (typeof body.isRecording === 'boolean') {
      if (body.isRecording && !recordingState.isRecording) {
        recordingState.startedAt = new Date().toISOString();
        recordingState.sessionCount = 0;
      }
      recordingState.isRecording = body.isRecording;
      if (!body.isRecording) {
        recordingState.startedAt = null;
      }
    }

    return reply.send(recordingState);
  });

  // GET /api/dataset/samples - Retrieve recorded ML training samples + label distribution
  fastify.get('/samples', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    try {
      const db = getDb();
      const query = request.query as { label?: string; limit?: string };
      const rawLimit = query.limit ? Number(query.limit) : 0;
      const labelFilter = (query.label || '').trim().toUpperCase();

      const countsRes: any = await db.execute(sql`
        SELECT ground_truth_label as label, COUNT(*)::int as count
        FROM ml_training_samples
        GROUP BY ground_truth_label
        ORDER BY count DESC
      `);
      const labelCounts = (countsRes as any).rows || countsRes || [];
      const totalSamples = labelCounts.reduce((sum: number, r: any) => sum + Number(r.count || 0), 0);

      const whereClause = labelFilter ? sql`WHERE ground_truth_label = ${labelFilter}` : sql``;
      const limitClause = rawLimit > 0 ? sql`LIMIT ${rawLimit}` : sql``;
      const rowsRes: any = await db.execute(sql`
        SELECT
          id,
          device_serial as "deviceSerial",
          sheep_tag as "sheepTag",
          ground_truth_label as "label",
          sequence_number as "sequenceNumber",
          timestamp,
          accel_x as "accelX",
          accel_y as "accelY",
          accel_z as "accelZ",
          gyro_x as "gyroX",
          gyro_y as "gyroY",
          gyro_z as "gyroZ",
          accel_magnitude as "accelMagnitude",
          gyro_magnitude as "gyroMagnitude",
          movement_intensity as "movementIntensity",
          accel_std as "accelStd",
          gyro_std as "gyroStd",
          jerk_g_s as "jerkGPerSec",
          pitch,
          roll,
          temperature_celsius as "temperatureCelsius",
          wifi_rssi as "wifiRssi"
        FROM ml_training_samples
        ${whereClause}
        ORDER BY timestamp DESC
        ${limitClause}
      `);
      const rows = (rowsRes as any).rows || rowsRes || [];

      return reply.send({
        totalSamples,
        labelCounts,
        recordingState,
        filePath: 'backend/data/ml_training_dataset.csv',
        rows,
      });
    } catch (err: any) {
      console.error('[Dataset Samples Error]', err?.message);
      return reply.send({
        totalSamples: 0,
        labelCounts: [],
        recordingState,
        filePath: 'backend/data/ml_training_dataset.csv',
        rows: [],
      });
    }
  });

  // GET /api/dataset/export - Download labeled ML training dataset as CSV
  fastify.get('/export', async (request, reply) => {
    try {
      const db = getDb();
      const query = request.query as { label?: string };
      const labelFilter = (query.label || '').trim().toUpperCase();
      const whereClause = labelFilter ? sql`WHERE ground_truth_label = ${labelFilter}` : sql``;

      const rowsRes: any = await db.execute(sql`
        SELECT
          id, timestamp, device_serial, sheep_tag, ground_truth_label, sequence_number,
          accel_x, accel_y, accel_z, gyro_x, gyro_y, gyro_z,
          accel_magnitude, gyro_magnitude, movement_intensity,
          accel_std, gyro_std, jerk_g_s, pitch, roll,
          temperature_celsius, wifi_rssi
        FROM ml_training_samples
        ${whereClause}
        ORDER BY timestamp ASC
      `);
      const rows: any[] = (rowsRes as any).rows || rowsRes || [];

      const csvBody = rows
        .map((r) =>
          [
            r.id,
            new Date(r.timestamp).toISOString(),
            r.device_serial,
            r.sheep_tag,
            r.ground_truth_label,
            r.sequence_number,
            Number(r.accel_x).toFixed(4),
            Number(r.accel_y).toFixed(4),
            Number(r.accel_z).toFixed(4),
            Number(r.gyro_x).toFixed(4),
            Number(r.gyro_y).toFixed(4),
            Number(r.gyro_z).toFixed(4),
            Number(r.accel_magnitude).toFixed(4),
            Number(r.gyro_magnitude).toFixed(4),
            Number(r.movement_intensity).toFixed(4),
            Number(r.accel_std).toFixed(4),
            Number(r.gyro_std).toFixed(4),
            Number(r.jerk_g_s).toFixed(3),
            Number(r.pitch).toFixed(2),
            Number(r.roll).toFixed(2),
            Number(r.temperature_celsius).toFixed(2),
            r.wifi_rssi ?? -55,
          ].join(',')
        )
        .join('\n');

      return reply
        .header('Content-Type', 'text/csv')
        .header('Content-Disposition', 'attachment; filename="kuristra_ml_training_dataset.csv"')
        .send(CSV_HEADER + (csvBody ? csvBody + '\n' : ''));
    } catch (err: any) {
      return reply.status(500).send({ error: 'Failed to export dataset', message: err?.message });
    }
  });

  // POST /api/dataset/save - Always create ONE new unique CSV file per save and register it in the database
  fastify.post('/save', { preHandler: [fastify.authenticate] }, async (_request, reply) => {
    try {
      const db = getDb();
      const rowsRes: any = await db.execute(sql`
        SELECT
          id, timestamp, device_serial, sheep_tag, ground_truth_label, sequence_number,
          accel_x, accel_y, accel_z, gyro_x, gyro_y, gyro_z,
          accel_magnitude, gyro_magnitude, movement_intensity,
          accel_std, gyro_std, jerk_g_s, pitch, roll,
          temperature_celsius, wifi_rssi
        FROM ml_training_samples
        ORDER BY timestamp ASC
      `);
      const rows: any[] = (rowsRes as any).rows || rowsRes || [];

      const savedDir = path.resolve(process.cwd(), 'data', 'saved_datasets');
      if (!fs.existsSync(savedDir)) fs.mkdirSync(savedDir, { recursive: true });

      const stamp = new Date().toISOString().replace(/[:.]/g, '-');
      const fileName = `kuristra_dataset_${stamp}.csv`;
      const fullPath = path.join(savedDir, fileName);
      const relPath = `backend/data/saved_datasets/${fileName}`;

      const counts: Record<string, number> = {};
      const csvBody = rows
        .map((r) => {
          counts[r.ground_truth_label] = (counts[r.ground_truth_label] || 0) + 1;
          return [
            r.id,
            new Date(r.timestamp).toISOString(),
            r.device_serial,
            r.sheep_tag,
            r.ground_truth_label,
            r.sequence_number,
            Number(r.accel_x).toFixed(4),
            Number(r.accel_y).toFixed(4),
            Number(r.accel_z).toFixed(4),
            Number(r.gyro_x).toFixed(4),
            Number(r.gyro_y).toFixed(4),
            Number(r.gyro_z).toFixed(4),
            Number(r.accel_magnitude).toFixed(4),
            Number(r.gyro_magnitude).toFixed(4),
            Number(r.movement_intensity).toFixed(4),
            Number(r.accel_std).toFixed(4),
            Number(r.gyro_std).toFixed(4),
            Number(r.jerk_g_s).toFixed(3),
            Number(r.pitch).toFixed(2),
            Number(r.roll).toFixed(2),
            Number(r.temperature_celsius).toFixed(2),
            r.wifi_rssi ?? -55,
          ].join(',');
        })
        .join('\n');

      await fs.promises.writeFile(fullPath, CSV_HEADER + (csvBody ? csvBody + '\n' : ''), 'utf8');
      await syncDatasetFileFromDb();

      const labelSummary = Object.entries(counts)
        .map(([k, v]) => `${k}: ${v}`)
        .join(', ') || 'EMPTY';

      const insertRes: any = await db.execute(sql`
        INSERT INTO saved_dataset_files (file_name, file_path, total_rows, label_summary)
        VALUES (${fileName}, ${relPath}, ${rows.length}, ${labelSummary})
        RETURNING id, file_name as "fileName", file_path as "filePath", total_rows as "totalRows", label_summary as "labelSummary", created_at as "createdAt"
      `);
      const savedRecord = (insertRes as any).rows?.[0] || insertRes?.[0];

      return reply.send({
        success: true,
        totalSamples: rows.length,
        filePath: relPath,
        file: savedRecord,
      });
    } catch (err: any) {
      return reply.status(500).send({ error: 'Failed to save dataset file', message: err?.message });
    }
  });

  // GET /api/dataset/files - List all saved dataset files stored in the database
  fastify.get('/files', { preHandler: [fastify.authenticate] }, async (_request, reply) => {
    try {
      const db = getDb();
      const res: any = await db.execute(sql`
        SELECT id, file_name as "fileName", file_path as "filePath", total_rows as "totalRows", label_summary as "labelSummary", created_at as "createdAt"
        FROM saved_dataset_files
        ORDER BY created_at DESC
      `);
      return reply.send((res as any).rows || res || []);
    } catch {
      return reply.send([]);
    }
  });

  // GET /api/dataset/files/:id/download - Download a specific saved dataset file
  fastify.get('/files/:id/download', async (request, reply) => {
    try {
      const { id } = request.params as { id: string };
      const db = getDb();
      const res: any = await db.execute(sql`SELECT file_name as "fileName" FROM saved_dataset_files WHERE id = ${id} LIMIT 1`);
      const row = (res as any).rows?.[0] || res?.[0];
      if (!row) return reply.status(404).send({ error: 'Saved file not found' });
      const fullPath = path.resolve(process.cwd(), 'data', 'saved_datasets', row.fileName);
      if (!fs.existsSync(fullPath)) return reply.status(404).send({ error: 'File missing on disk' });
      const content = await fs.promises.readFile(fullPath, 'utf8');
      return reply
        .header('Content-Type', 'text/csv')
        .header('Content-Disposition', `attachment; filename="${row.fileName}"`)
        .send(content);
    } catch (err: any) {
      return reply.status(500).send({ error: 'Failed to download file', message: err?.message });
    }
  });

  // DELETE /api/dataset/files/:id - Delete a saved file record from DB and disk
  fastify.delete('/files/:id', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    try {
      const { id } = request.params as { id: string };
      const db = getDb();
      const res: any = await db.execute(sql`SELECT file_name as "fileName" FROM saved_dataset_files WHERE id = ${id} LIMIT 1`);
      const row = (res as any).rows?.[0] || res?.[0];
      if (row) {
        const fullPath = path.resolve(process.cwd(), 'data', 'saved_datasets', row.fileName);
        if (fs.existsSync(fullPath)) {
          try { fs.unlinkSync(fullPath); } catch {}
        }
      }
      await db.execute(sql`DELETE FROM saved_dataset_files WHERE id = ${id}`);
      return reply.send({ success: true });
    } catch (err: any) {
      return reply.status(500).send({ error: 'Failed to delete saved file', message: err?.message });
    }
  });

  // DELETE /api/dataset/samples/:id - Delete a specific dataset row and sync CSV file
  fastify.delete('/samples/:id', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    try {
      const { id } = request.params as { id: string };
      const db = getDb();
      await db.execute(sql`DELETE FROM ml_training_samples WHERE id = ${id}`);
      await syncDatasetFileFromDb();
      return reply.send({ success: true, deletedId: id });
    } catch (err: any) {
      return reply.status(500).send({ error: 'Failed to delete sample', message: err?.message });
    }
  });

  // DELETE /api/dataset/samples - Clear recorded ML training samples and sync CSV file
  fastify.delete('/samples', { preHandler: [fastify.authenticate] }, async (request, reply) => {
    try {
      const db = getDb();
      const query = request.query as { label?: string };
      const labelFilter = (query.label || '').trim().toUpperCase();
      if (labelFilter) {
        await db.execute(sql`DELETE FROM ml_training_samples WHERE ground_truth_label = ${labelFilter}`);
      } else {
        await db.execute(sql`DELETE FROM ml_training_samples`);
      }
      recordingState.sessionCount = 0;
      await syncDatasetFileFromDb();
      return reply.send({ success: true });
    } catch (err: any) {
      return reply.status(500).send({ error: 'Failed to clear samples', message: err?.message });
    }
  });
};
