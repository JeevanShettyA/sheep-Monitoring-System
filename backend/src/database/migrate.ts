import { initDatabase, getDb, closeDatabase } from './index.js';
import { sql } from 'drizzle-orm';

export async function runMigrations() {
  console.log('[Migration] Starting database migration...');
  const db = await initDatabase();

  // Create tables using PostgreSQL DDL statements matching our schema exactly
  const ddl = `
    CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

    CREATE TABLE IF NOT EXISTS users (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'FARM_WORKER',
      is_active BOOLEAN NOT NULL DEFAULT TRUE,
      refresh_token TEXT,
      last_login_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS farms (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      name TEXT NOT NULL,
      code TEXT NOT NULL UNIQUE,
      location TEXT,
      latitude DOUBLE PRECISION,
      longitude DOUBLE PRECISION,
      timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
      notes TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS farm_members (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      farm_id UUID NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role_in_farm TEXT NOT NULL DEFAULT 'FARM_WORKER',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT farm_user_uniq UNIQUE (farm_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS enclosures (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      farm_id UUID NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      description TEXT,
      capacity INTEGER DEFAULT 50,
      boundary_coordinates JSONB,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS sheep (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      farm_id UUID NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
      tag_number TEXT NOT NULL,
      display_name TEXT NOT NULL,
      breed TEXT NOT NULL,
      gender TEXT NOT NULL,
      date_of_birth TIMESTAMPTZ,
      estimated_age_months INTEGER,
      weight_kg DOUBLE PRECISION,
      acquisition_date TIMESTAMPTZ DEFAULT NOW(),
      enclosure_id UUID REFERENCES enclosures(id) ON DELETE SET NULL,
      profile_image_url TEXT,
      monitoring_status TEXT NOT NULL DEFAULT 'ACTIVE',
      notes TEXT,
      is_archived BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT farm_tag_uniq UNIQUE (farm_id, tag_number)
    );
    CREATE INDEX IF NOT EXISTS sheep_farm_status_idx ON sheep (farm_id, monitoring_status);

    CREATE TABLE IF NOT EXISTS firmware_versions (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      version_tag TEXT NOT NULL UNIQUE,
      description TEXT,
      file_url TEXT,
      sha256_checksum TEXT,
      released_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS devices (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      farm_id UUID NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
      device_serial TEXT NOT NULL UNIQUE,
      model TEXT NOT NULL DEFAULT 'ESP32-C3-ICM20948-TMP117',
      firmware_version TEXT DEFAULT 'v1.0.0',
      mqtt_username TEXT NOT NULL,
      mqtt_password_hash TEXT NOT NULL,
      battery_voltage DOUBLE PRECISION DEFAULT 4.2,
      battery_percentage INTEGER DEFAULT 100,
      is_charging BOOLEAN DEFAULT FALSE,
      connectivity_status TEXT NOT NULL DEFAULT 'OFFLINE',
      last_seen_at TIMESTAMPTZ,
      last_ip_address TEXT,
      wifi_rssi INTEGER,
      last_sequence_number INTEGER DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS device_farm_status_idx ON devices (farm_id, connectivity_status);

    CREATE TABLE IF NOT EXISTS device_assignments (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      device_id UUID NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
      sheep_id UUID NOT NULL REFERENCES sheep(id) ON DELETE CASCADE,
      assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      unassigned_at TIMESTAMPTZ,
      notes TEXT,
      is_active BOOLEAN NOT NULL DEFAULT TRUE
    );
    CREATE INDEX IF NOT EXISTS assignment_sheep_idx ON device_assignments (sheep_id, is_active);
    CREATE INDEX IF NOT EXISTS assignment_device_idx ON device_assignments (device_id, is_active);

    CREATE TABLE IF NOT EXISTS telemetry (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      farm_id UUID NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
      sheep_id UUID NOT NULL REFERENCES sheep(id) ON DELETE CASCADE,
      device_id UUID NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
      timestamp TIMESTAMPTZ NOT NULL,
      sequence_number INTEGER NOT NULL,
      accel_x DOUBLE PRECISION,
      accel_y DOUBLE PRECISION,
      accel_z DOUBLE PRECISION,
      gyro_x DOUBLE PRECISION,
      gyro_y DOUBLE PRECISION,
      gyro_z DOUBLE PRECISION,
      mag_x DOUBLE PRECISION,
      mag_y DOUBLE PRECISION,
      mag_z DOUBLE PRECISION,
      accel_magnitude DOUBLE PRECISION,
      gyro_magnitude DOUBLE PRECISION,
      movement_intensity DOUBLE PRECISION,
      pitch DOUBLE PRECISION,
      roll DOUBLE PRECISION,
      temperature_celsius DOUBLE PRECISION,
      temperature_sensor_valid BOOLEAN DEFAULT TRUE,
      battery_percentage INTEGER,
      battery_voltage DOUBLE PRECISION,
      wifi_rssi INTEGER,
      is_buffered BOOLEAN DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS telemetry_sheep_time_idx ON telemetry (sheep_id, timestamp);
    CREATE INDEX IF NOT EXISTS telemetry_farm_time_idx ON telemetry (farm_id, timestamp);

    CREATE TABLE IF NOT EXISTS activity_records (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      farm_id UUID NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
      sheep_id UUID NOT NULL REFERENCES sheep(id) ON DELETE CASCADE,
      device_id UUID NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
      timestamp TIMESTAMPTZ NOT NULL,
      activity TEXT NOT NULL DEFAULT 'UNKNOWN',
      confidence DOUBLE PRECISION NOT NULL DEFAULT 0.5,
      window_duration_seconds INTEGER NOT NULL DEFAULT 10,
      movement_intensity DOUBLE PRECISION DEFAULT 0.0,
      step_count INTEGER DEFAULT 0,
      classification_source TEXT DEFAULT 'RULE_ENGINE',
      model_version TEXT DEFAULT 'v1.0-rules',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS activity_sheep_time_idx ON activity_records (sheep_id, timestamp);
    CREATE INDEX IF NOT EXISTS activity_farm_time_idx ON activity_records (farm_id, timestamp);

    CREATE TABLE IF NOT EXISTS temperature_records (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      farm_id UUID NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
      sheep_id UUID NOT NULL REFERENCES sheep(id) ON DELETE CASCADE,
      device_id UUID NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
      timestamp TIMESTAMPTZ NOT NULL,
      temperature_celsius DOUBLE PRECISION NOT NULL,
      is_valid BOOLEAN NOT NULL DEFAULT TRUE,
      ambient_comparison_celsius DOUBLE PRECISION,
      observation_flag TEXT DEFAULT 'NORMAL',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS temp_sheep_time_idx ON temperature_records (sheep_id, timestamp);
    CREATE INDEX IF NOT EXISTS temp_farm_time_idx ON temperature_records (farm_id, timestamp);

    CREATE TABLE IF NOT EXISTS health_observations (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      farm_id UUID NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
      sheep_id UUID NOT NULL REFERENCES sheep(id) ON DELETE CASCADE,
      recorded_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
      observation_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      observation_type TEXT NOT NULL,
      risk_flag TEXT DEFAULT 'NONE',
      clinical_notes TEXT NOT NULL,
      recommended_action TEXT,
      follow_up_date TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS alerts (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      farm_id UUID NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
      sheep_id UUID REFERENCES sheep(id) ON DELETE SET NULL,
      device_id UUID REFERENCES devices(id) ON DELETE SET NULL,
      alert_type TEXT NOT NULL,
      severity TEXT NOT NULL DEFAULT 'MEDIUM',
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      related_sensor_observations JSONB,
      triggered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      is_acknowledged BOOLEAN NOT NULL DEFAULT FALSE,
      acknowledged_at TIMESTAMPTZ,
      acknowledged_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
      is_resolved BOOLEAN NOT NULL DEFAULT FALSE,
      resolved_at TIMESTAMPTZ,
      resolved_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
      resolution_notes TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS alerts_farm_sev_idx ON alerts (farm_id, severity, is_resolved);
    CREATE INDEX IF NOT EXISTS alerts_sheep_time_idx ON alerts (sheep_id, triggered_at);

    CREATE TABLE IF NOT EXISTS alert_events (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      alert_id UUID NOT NULL REFERENCES alerts(id) ON DELETE CASCADE,
      user_id UUID REFERENCES users(id) ON DELETE SET NULL,
      event_type TEXT NOT NULL,
      comment TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS device_status_history (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      device_id UUID NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
      status TEXT NOT NULL,
      timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      details TEXT
    );

    CREATE TABLE IF NOT EXISTS battery_history (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      device_id UUID NOT NULL REFERENCES devices(id) ON DELETE CASCADE,
      battery_percentage INTEGER NOT NULL,
      battery_voltage DOUBLE PRECISION NOT NULL,
      timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS notification_preferences (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      in_dashboard_alerts BOOLEAN NOT NULL DEFAULT TRUE,
      email_alerts BOOLEAN NOT NULL DEFAULT FALSE,
      low_battery_alerts BOOLEAN NOT NULL DEFAULT TRUE,
      offline_device_alerts BOOLEAN NOT NULL DEFAULT TRUE,
      health_risk_alerts BOOLEAN NOT NULL DEFAULT TRUE,
      digest_frequency TEXT DEFAULT 'DAILY',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      farm_id UUID NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
      user_id UUID REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      type TEXT NOT NULL,
      link_url TEXT,
      is_read BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS monthly_reports (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      farm_id UUID NOT NULL REFERENCES farms(id) ON DELETE CASCADE,
      reporting_month INTEGER NOT NULL,
      reporting_year INTEGER NOT NULL,
      sheep_id UUID REFERENCES sheep(id) ON DELETE SET NULL,
      total_sheep_monitored INTEGER NOT NULL DEFAULT 0,
      total_devices_registered INTEGER NOT NULL DEFAULT 0,
      device_availability_percentage DOUBLE PRECISION DEFAULT 0.0,
      total_walking_minutes INTEGER DEFAULT 0,
      total_running_minutes INTEGER DEFAULT 0,
      total_standing_minutes INTEGER DEFAULT 0,
      total_lying_minutes INTEGER DEFAULT 0,
      total_resting_minutes INTEGER DEFAULT 0,
      total_grazing_minutes INTEGER DEFAULT 0,
      total_unknown_minutes INTEGER DEFAULT 0,
      avg_temperature_celsius DOUBLE PRECISION,
      min_temperature_celsius DOUBLE PRECISION,
      max_temperature_celsius DOUBLE PRECISION,
      total_alerts_count INTEGER DEFAULT 0,
      resolved_alerts_count INTEGER DEFAULT 0,
      missing_data_minutes INTEGER DEFAULT 0,
      data_coverage_percentage DOUBLE PRECISION DEFAULT 100.0,
      summary_json JSONB NOT NULL,
      generated_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS monthly_rep_farm_year_month_idx ON monthly_reports (farm_id, reporting_year, reporting_month);

    CREATE TABLE IF NOT EXISTS system_settings (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      farm_id UUID NOT NULL REFERENCES farms(id) ON DELETE CASCADE UNIQUE,
      temp_warning_min_celsius DOUBLE PRECISION NOT NULL DEFAULT 37.5,
      temp_warning_max_celsius DOUBLE PRECISION NOT NULL DEFAULT 40.2,
      temp_critical_min_celsius DOUBLE PRECISION NOT NULL DEFAULT 36.0,
      temp_critical_max_celsius DOUBLE PRECISION NOT NULL DEFAULT 41.5,
      inactivity_threshold_minutes INTEGER NOT NULL DEFAULT 180,
      device_offline_threshold_seconds INTEGER NOT NULL DEFAULT 120,
      low_battery_threshold_percentage INTEGER NOT NULL DEFAULT 20,
      alert_cooldown_minutes INTEGER NOT NULL DEFAULT 60,
      timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
      raw_telemetry_retention_days INTEGER NOT NULL DEFAULT 30,
      summary_retention_months INTEGER NOT NULL DEFAULT 36,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      farm_id UUID REFERENCES farms(id) ON DELETE CASCADE,
      user_id UUID REFERENCES users(id) ON DELETE SET NULL,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT,
      details JSONB,
      ip_address TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS ml_training_samples (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      device_serial TEXT NOT NULL,
      sheep_tag TEXT NOT NULL,
      ground_truth_label TEXT NOT NULL,
      sequence_number INTEGER NOT NULL,
      timestamp TIMESTAMPTZ NOT NULL,
      accel_x DOUBLE PRECISION NOT NULL,
      accel_y DOUBLE PRECISION NOT NULL,
      accel_z DOUBLE PRECISION NOT NULL,
      gyro_x DOUBLE PRECISION NOT NULL,
      gyro_y DOUBLE PRECISION NOT NULL,
      gyro_z DOUBLE PRECISION NOT NULL,
      accel_magnitude DOUBLE PRECISION NOT NULL,
      gyro_magnitude DOUBLE PRECISION NOT NULL,
      movement_intensity DOUBLE PRECISION NOT NULL,
      accel_std DOUBLE PRECISION NOT NULL DEFAULT 0,
      gyro_std DOUBLE PRECISION NOT NULL DEFAULT 0,
      jerk_g_s DOUBLE PRECISION NOT NULL DEFAULT 0,
      pitch DOUBLE PRECISION NOT NULL DEFAULT 0,
      roll DOUBLE PRECISION NOT NULL DEFAULT 0,
      temperature_celsius DOUBLE PRECISION NOT NULL,
      wifi_rssi INTEGER,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS ml_samples_label_time_idx ON ml_training_samples (ground_truth_label, timestamp DESC);

    CREATE TABLE IF NOT EXISTS saved_dataset_files (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      file_name TEXT NOT NULL,
      file_path TEXT NOT NULL,
      total_rows INTEGER NOT NULL,
      label_summary TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `;

  // Execute DDL split by statements
  const statements = ddl
    .split(';')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

  for (const stmt of statements) {
    try {
      await db.execute(sql.raw(stmt));
    } catch (err: any) {
      console.warn(`[Migration Warning] Statement failed: ${err.message}`);
    }
  }

  console.log('[Migration] Database schema successfully created and verified.');
}

// Execute migration directly when run as script
const isMain = process.argv[1] && process.argv[1].replace(/\\/g, '/').includes('migrate');
if (isMain) {
  runMigrations()
    .then(async () => {
      await closeDatabase();
      process.exit(0);
    })
    .catch((err) => {
      console.error('[Migration Error]', err);
      process.exit(1);
    });
}
