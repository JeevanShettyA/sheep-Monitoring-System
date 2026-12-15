import {
  pgTable,
  text,
  integer,
  doublePrecision,
  boolean,
  timestamp,
  jsonb,
  uuid,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

// ==========================================
// 1. ROLES & USERS
// ==========================================
export const users = pgTable('users', {
  id: uuid('id').defaultRandom().primaryKey(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  fullName: text('full_name').notNull(),
  role: text('role', {
    enum: ['SUPER_ADMIN', 'FARM_ADMIN', 'FARM_MANAGER', 'VETERINARY_VIEWER', 'FARM_WORKER'],
  }).notNull().default('FARM_WORKER'),
  isActive: boolean('is_active').notNull().default(true),
  refreshToken: text('refresh_token'),
  lastLoginAt: timestamp('last_login_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

// ==========================================
// 2. FARMS & MEMBERSHIP
// ==========================================
export const farms = pgTable('farms', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull(),
  code: text('code').notNull().unique(),
  location: text('location'),
  latitude: doublePrecision('latitude'),
  longitude: doublePrecision('longitude'),
  timezone: text('timezone').notNull().default('Asia/Kolkata'),
  notes: text('notes'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const farmMembers = pgTable('farm_members', {
  id: uuid('id').defaultRandom().primaryKey(),
  farmId: uuid('farm_id').references(() => farms.id, { onDelete: 'cascade' }).notNull(),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
  roleInFarm: text('role_in_farm', {
    enum: ['FARM_ADMIN', 'FARM_MANAGER', 'VETERINARY_VIEWER', 'FARM_WORKER'],
  }).notNull().default('FARM_WORKER'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  uniqueIndex('farm_user_uniq_idx').on(t.farmId, t.userId),
]);

export const enclosures = pgTable('enclosures', {
  id: uuid('id').defaultRandom().primaryKey(),
  farmId: uuid('farm_id').references(() => farms.id, { onDelete: 'cascade' }).notNull(),
  name: text('name').notNull(),
  description: text('description'),
  capacity: integer('capacity').default(50),
  boundaryCoordinates: jsonb('boundary_coordinates'), // GeoJSON or polygon vertices
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

// ==========================================
// 3. SHEEP
// ==========================================
export const sheep = pgTable('sheep', {
  id: uuid('id').defaultRandom().primaryKey(),
  farmId: uuid('farm_id').references(() => farms.id, { onDelete: 'cascade' }).notNull(),
  tagNumber: text('tag_number').notNull(), // Ear tag or RFID
  displayName: text('display_name').notNull(),
  breed: text('breed').notNull(),
  gender: text('gender', { enum: ['MALE', 'FEMALE', 'WETHER'] }).notNull(),
  dateOfBirth: timestamp('date_of_birth', { withTimezone: true }),
  estimatedAgeMonths: integer('estimated_age_months'),
  weightKg: doublePrecision('weight_kg'),
  acquisitionDate: timestamp('acquisition_date', { withTimezone: true }).defaultNow(),
  enclosureId: uuid('enclosure_id').references(() => enclosures.id, { onDelete: 'set null' }),
  profileImageUrl: text('profile_image_url'),
  monitoringStatus: text('monitoring_status', {
    enum: ['ACTIVE', 'INACTIVE', 'QUARANTINE', 'SOLD', 'DECEASED'],
  }).notNull().default('ACTIVE'),
  notes: text('notes'),
  isArchived: boolean('is_archived').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  uniqueIndex('farm_tag_uniq_idx').on(t.farmId, t.tagNumber),
  index('sheep_farm_status_idx').on(t.farmId, t.monitoringStatus),
]);

// ==========================================
// 4. DEVICES & FIRMWARE
// ==========================================
export const firmwareVersions = pgTable('firmware_versions', {
  id: uuid('id').defaultRandom().primaryKey(),
  versionTag: text('version_tag').notNull().unique(), // e.g. "v1.2.0"
  description: text('description'),
  fileUrl: text('file_url'),
  sha256Checksum: text('sha256_checksum'),
  releasedAt: timestamp('released_at', { withTimezone: true }).defaultNow().notNull(),
});

export const devices = pgTable('devices', {
  id: uuid('id').defaultRandom().primaryKey(),
  farmId: uuid('farm_id').references(() => farms.id, { onDelete: 'cascade' }).notNull(),
  deviceSerial: text('device_serial').notNull().unique(), // MAC or serial, e.g. "ESP32-C3-01"
  model: text('model').notNull().default('ESP32-C3-ICM20948-TMP117'),
  firmwareVersion: text('firmware_version').default('v1.0.0'),
  mqttUsername: text('mqtt_username').notNull(),
  mqttPasswordHash: text('mqtt_password_hash').notNull(),
  batteryVoltage: doublePrecision('battery_voltage').default(4.2),
  batteryPercentage: integer('battery_percentage').default(100),
  isCharging: boolean('is_charging').default(false),
  connectivityStatus: text('connectivity_status', {
    enum: ['ONLINE', 'OFFLINE', 'CONNECTING', 'MAINTENANCE'],
  }).notNull().default('OFFLINE'),
  lastSeenAt: timestamp('last_seen_at', { withTimezone: true }),
  lastIpAddress: text('last_ip_address'),
  wifiRssi: integer('wifi_rssi'),
  lastSequenceNumber: integer('last_sequence_number').default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  index('device_farm_status_idx').on(t.farmId, t.connectivityStatus),
]);

export const deviceAssignments = pgTable('device_assignments', {
  id: uuid('id').defaultRandom().primaryKey(),
  deviceId: uuid('device_id').references(() => devices.id, { onDelete: 'cascade' }).notNull(),
  sheepId: uuid('sheep_id').references(() => sheep.id, { onDelete: 'cascade' }).notNull(),
  assignedAt: timestamp('assigned_at', { withTimezone: true }).defaultNow().notNull(),
  unassignedAt: timestamp('unassigned_at', { withTimezone: true }),
  notes: text('notes'),
  isActive: boolean('is_active').notNull().default(true),
}, (t) => [
  index('assignment_sheep_idx').on(t.sheepId, t.isActive),
  index('assignment_device_idx').on(t.deviceId, t.isActive),
]);

// ==========================================
// 5. TELEMETRY RECORDS
// ==========================================
export const telemetry = pgTable('telemetry', {
  id: uuid('id').defaultRandom().primaryKey(),
  farmId: uuid('farm_id').references(() => farms.id, { onDelete: 'cascade' }).notNull(),
  sheepId: uuid('sheep_id').references(() => sheep.id, { onDelete: 'cascade' }).notNull(),
  deviceId: uuid('device_id').references(() => devices.id, { onDelete: 'cascade' }).notNull(),
  timestamp: timestamp('timestamp', { withTimezone: true }).notNull(),
  sequenceNumber: integer('sequence_number').notNull(),
  
  // IMU sensor readings (ICM-20948)
  accelX: doublePrecision('accel_x'),
  accelY: doublePrecision('accel_y'),
  accelZ: doublePrecision('accel_z'),
  gyroX: doublePrecision('gyro_x'),
  gyroY: doublePrecision('gyro_y'),
  gyroZ: doublePrecision('gyro_z'),
  magX: doublePrecision('mag_x'),
  magY: doublePrecision('mag_y'),
  magZ: doublePrecision('mag_z'),
  
  // Derived feature metrics
  accelMagnitude: doublePrecision('accel_magnitude'),
  gyroMagnitude: doublePrecision('gyro_magnitude'),
  movementIntensity: doublePrecision('movement_intensity'), // RMS jerk or dynamic acceleration
  pitch: doublePrecision('pitch'),
  roll: doublePrecision('roll'),
  
  // Temperature sensor readings (TMP117)
  temperatureCelsius: doublePrecision('temperature_celsius'),
  temperatureSensorValid: boolean('temperature_sensor_valid').default(true),
  
  // Battery & Device state
  batteryPercentage: integer('battery_percentage'),
  batteryVoltage: doublePrecision('battery_voltage'),
  wifiRssi: integer('wifi_rssi'),
  isBuffered: boolean('is_buffered').default(false), // Captured offline during hotspot drop
  
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  index('telemetry_sheep_time_idx').on(t.sheepId, t.timestamp),
  index('telemetry_farm_time_idx').on(t.farmId, t.timestamp),
  index('telemetry_device_time_idx').on(t.deviceId, t.timestamp),
]);

// ==========================================
// 6. ACTIVITY RECORDS
// ==========================================
export const activityRecords = pgTable('activity_records', {
  id: uuid('id').defaultRandom().primaryKey(),
  farmId: uuid('farm_id').references(() => farms.id, { onDelete: 'cascade' }).notNull(),
  sheepId: uuid('sheep_id').references(() => sheep.id, { onDelete: 'cascade' }).notNull(),
  deviceId: uuid('device_id').references(() => devices.id, { onDelete: 'cascade' }).notNull(),
  timestamp: timestamp('timestamp', { withTimezone: true }).notNull(),
  
  activity: text('activity', {
    enum: ['WALKING', 'RUNNING', 'STANDING', 'LYING', 'RESTING', 'GRAZING', 'UNKNOWN'],
  }).notNull().default('UNKNOWN'),
  
  confidence: doublePrecision('confidence').notNull().default(0.5),
  windowDurationSeconds: integer('window_duration_seconds').notNull().default(10),
  movementIntensity: doublePrecision('movement_intensity').default(0.0),
  stepCount: integer('step_count').default(0),
  classificationSource: text('classification_source').default('RULE_ENGINE'), // 'RULE_ENGINE' | 'ML_MODEL'
  modelVersion: text('model_version').default('v1.0-rules'),
  
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  index('activity_sheep_time_idx').on(t.sheepId, t.timestamp),
  index('activity_farm_time_idx').on(t.farmId, t.timestamp),
  index('activity_type_time_idx').on(t.activity, t.timestamp),
]);

// ==========================================
// 7. TEMPERATURE RECORDS
// ==========================================
export const temperatureRecords = pgTable('temperature_records', {
  id: uuid('id').defaultRandom().primaryKey(),
  farmId: uuid('farm_id').references(() => farms.id, { onDelete: 'cascade' }).notNull(),
  sheepId: uuid('sheep_id').references(() => sheep.id, { onDelete: 'cascade' }).notNull(),
  deviceId: uuid('device_id').references(() => devices.id, { onDelete: 'cascade' }).notNull(),
  timestamp: timestamp('timestamp', { withTimezone: true }).notNull(),
  
  temperatureCelsius: doublePrecision('temperature_celsius').notNull(),
  isValid: boolean('is_valid').notNull().default(true),
  ambientComparisonCelsius: doublePrecision('ambient_comparison_celsius'),
  observationFlag: text('observation_flag', {
    enum: ['NORMAL', 'ELEVATED_OBSERVATION', 'LOW_OBSERVATION', 'SENSOR_FAULT'],
  }).default('NORMAL'),
  
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  index('temp_sheep_time_idx').on(t.sheepId, t.timestamp),
  index('temp_farm_time_idx').on(t.farmId, t.timestamp),
]);

// ==========================================
// 8. HEALTH OBSERVATIONS (VETERINARY / FIELD)
// ==========================================
export const healthObservations = pgTable('health_observations', {
  id: uuid('id').defaultRandom().primaryKey(),
  farmId: uuid('farm_id').references(() => farms.id, { onDelete: 'cascade' }).notNull(),
  sheepId: uuid('sheep_id').references(() => sheep.id, { onDelete: 'cascade' }).notNull(),
  recordedByUserId: uuid('recorded_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  observationDate: timestamp('observation_date', { withTimezone: true }).defaultNow().notNull(),
  
  observationType: text('observation_type').notNull(), // 'PHYSICAL_INSPECTION', 'VACCINATION', 'FLEECE_CHECK', 'LAMBING'
  riskFlag: text('risk_flag', { enum: ['NONE', 'MONITOR', 'HIGH_RISK'] }).default('NONE'),
  clinicalNotes: text('clinical_notes').notNull(),
  recommendedAction: text('recommended_action'),
  followUpDate: timestamp('follow_up_date', { withTimezone: true }),
  
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

// ==========================================
// 9. ALERTS & ALERT EVENTS
// ==========================================
export const alerts = pgTable('alerts', {
  id: uuid('id').defaultRandom().primaryKey(),
  farmId: uuid('farm_id').references(() => farms.id, { onDelete: 'cascade' }).notNull(),
  sheepId: uuid('sheep_id').references(() => sheep.id, { onDelete: 'set null' }),
  deviceId: uuid('device_id').references(() => devices.id, { onDelete: 'set null' }),
  
  alertType: text('alert_type', {
    enum: [
      'UNUSUAL_INACTIVITY',
      'REDUCED_MOVEMENT',
      'UNUSUAL_ACTIVITY_CHANGE',
      'UNUSUAL_TEMPERATURE_TREND',
      'LOW_WEARABLE_BATTERY',
      'DEVICE_OFFLINE',
      'SENSOR_FAILURE',
      'MISSING_TELEMETRY',
      'ABNORMAL_ACTIVITY_PATTERN',
      'UNUSUAL_REST_DURATION',
    ],
  }).notNull(),
  
  severity: text('severity', {
    enum: ['INFO', 'LOW', 'MEDIUM', 'HIGH', 'CRITICAL'],
  }).notNull().default('MEDIUM'),
  
  title: text('title').notNull(),
  description: text('description').notNull(),
  relatedSensorObservations: jsonb('related_sensor_observations'), // Key sensor values triggering alert
  
  triggeredAt: timestamp('triggered_at', { withTimezone: true }).defaultNow().notNull(),
  
  isAcknowledged: boolean('is_acknowledged').notNull().default(false),
  acknowledgedAt: timestamp('acknowledged_at', { withTimezone: true }),
  acknowledgedByUserId: uuid('acknowledged_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  
  isResolved: boolean('is_resolved').notNull().default(false),
  resolvedAt: timestamp('resolved_at', { withTimezone: true }),
  resolvedByUserId: uuid('resolved_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  resolutionNotes: text('resolution_notes'),
  
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  index('alerts_farm_severity_idx').on(t.farmId, t.severity, t.isResolved),
  index('alerts_sheep_time_idx').on(t.sheepId, t.triggeredAt),
]);

export const alertEvents = pgTable('alert_events', {
  id: uuid('id').defaultRandom().primaryKey(),
  alertId: uuid('alert_id').references(() => alerts.id, { onDelete: 'cascade' }).notNull(),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
  eventType: text('event_type').notNull(), // 'TRIGGERED', 'ACKNOWLEDGED', 'NOTE_ADDED', 'RESOLVED', 'REOPENED'
  comment: text('comment'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

// ==========================================
// 10. DEVICE STATUS & BATTERY HISTORY
// ==========================================
export const deviceStatusHistory = pgTable('device_status_history', {
  id: uuid('id').defaultRandom().primaryKey(),
  deviceId: uuid('device_id').references(() => devices.id, { onDelete: 'cascade' }).notNull(),
  status: text('status').notNull(), // 'ONLINE', 'OFFLINE', 'LWT_DISCONNECT', 'RECONNECTED'
  timestamp: timestamp('timestamp', { withTimezone: true }).defaultNow().notNull(),
  details: text('details'),
}, (t) => [
  index('device_status_hist_idx').on(t.deviceId, t.timestamp),
]);

export const batteryHistory = pgTable('battery_history', {
  id: uuid('id').defaultRandom().primaryKey(),
  deviceId: uuid('device_id').references(() => devices.id, { onDelete: 'cascade' }).notNull(),
  batteryPercentage: integer('battery_percentage').notNull(),
  batteryVoltage: doublePrecision('battery_voltage').notNull(),
  timestamp: timestamp('timestamp', { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  index('battery_hist_device_time_idx').on(t.deviceId, t.timestamp),
]);

// ==========================================
// 11. NOTIFICATIONS & PREFERENCES
// ==========================================
export const notificationPreferences = pgTable('notification_preferences', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }).notNull(),
  inDashboardAlerts: boolean('in_dashboard_alerts').notNull().default(true),
  emailAlerts: boolean('email_alerts').notNull().default(false),
  lowBatteryAlerts: boolean('low_battery_alerts').notNull().default(true),
  offlineDeviceAlerts: boolean('offline_device_alerts').notNull().default(true),
  healthRiskAlerts: boolean('health_risk_alerts').notNull().default(true),
  digestFrequency: text('digest_frequency').default('DAILY'), // 'IMMEDIATE', 'HOURLY', 'DAILY', 'NONE'
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const notifications = pgTable('notifications', {
  id: uuid('id').defaultRandom().primaryKey(),
  farmId: uuid('farm_id').references(() => farms.id, { onDelete: 'cascade' }).notNull(),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  message: text('message').notNull(),
  type: text('type').notNull(), // 'INFO', 'WARNING', 'ALERT', 'SYSTEM'
  linkUrl: text('link_url'),
  isRead: boolean('is_read').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  index('notifications_farm_user_idx').on(t.farmId, t.userId, t.isRead),
]);

// ==========================================
// 12. MONTHLY REPORTS
// ==========================================
export const monthlyReports = pgTable('monthly_reports', {
  id: uuid('id').defaultRandom().primaryKey(),
  farmId: uuid('farm_id').references(() => farms.id, { onDelete: 'cascade' }).notNull(),
  reportingMonth: integer('reporting_month').notNull(), // 1 - 12
  reportingYear: integer('reporting_year').notNull(),   // e.g. 2026
  sheepId: uuid('sheep_id').references(() => sheep.id, { onDelete: 'set null' }), // null for whole-farm report
  
  totalSheepMonitored: integer('total_sheep_monitored').notNull().default(0),
  totalDevicesRegistered: integer('total_devices_registered').notNull().default(0),
  deviceAvailabilityPercentage: doublePrecision('device_availability_percentage').default(0.0),
  
  // Activity breakdown (minutes or hours)
  totalWalkingMinutes: integer('total_walking_minutes').default(0),
  totalRunningMinutes: integer('total_running_minutes').default(0),
  totalStandingMinutes: integer('total_standing_minutes').default(0),
  totalLyingMinutes: integer('total_lying_minutes').default(0),
  totalRestingMinutes: integer('total_resting_minutes').default(0),
  totalGrazingMinutes: integer('total_grazing_minutes').default(0),
  totalUnknownMinutes: integer('total_unknown_minutes').default(0),
  
  // Sensor & Health Summary
  avgTemperatureCelsius: doublePrecision('avg_temperature_celsius'),
  minTemperatureCelsius: doublePrecision('min_temperature_celsius'),
  maxTemperatureCelsius: doublePrecision('max_temperature_celsius'),
  totalAlertsCount: integer('total_alerts_count').default(0),
  resolvedAlertsCount: integer('resolved_alerts_count').default(0),
  
  // Data coverage & diagnostics
  missingDataMinutes: integer('missing_data_minutes').default(0),
  dataCoveragePercentage: doublePrecision('data_coverage_percentage').default(100.0),
  
  summaryJson: jsonb('summary_json').notNull(), // Full detailed breakdown & sheep needing inspection
  generatedByUserId: uuid('generated_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  index('monthly_rep_farm_year_month_idx').on(t.farmId, t.reportingYear, t.reportingMonth),
]);

// ==========================================
// 13. SYSTEM SETTINGS & AUDIT LOGS
// ==========================================
export const systemSettings = pgTable('system_settings', {
  id: uuid('id').defaultRandom().primaryKey(),
  farmId: uuid('farm_id').references(() => farms.id, { onDelete: 'cascade' }).notNull().unique(),
  
  tempWarningMinCelsius: doublePrecision('temp_warning_min_celsius').notNull().default(37.5),
  tempWarningMaxCelsius: doublePrecision('temp_warning_max_celsius').notNull().default(40.2),
  tempCriticalMinCelsius: doublePrecision('temp_critical_min_celsius').notNull().default(36.0),
  tempCriticalMaxCelsius: doublePrecision('temp_critical_max_celsius').notNull().default(41.5),
  
  inactivityThresholdMinutes: integer('inactivity_threshold_minutes').notNull().default(180),
  deviceOfflineThresholdSeconds: integer('device_offline_threshold_seconds').notNull().default(120),
  lowBatteryThresholdPercentage: integer('low_battery_threshold_percentage').notNull().default(20),
  alertCooldownMinutes: integer('alert_cooldown_minutes').notNull().default(60),
  
  timezone: text('timezone').notNull().default('Asia/Kolkata'),
  rawTelemetryRetentionDays: integer('raw_telemetry_retention_days').notNull().default(30),
  summaryRetentionMonths: integer('summary_retention_months').notNull().default(36),
  
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const auditLogs = pgTable('audit_logs', {
  id: uuid('id').defaultRandom().primaryKey(),
  farmId: uuid('farm_id').references(() => farms.id, { onDelete: 'cascade' }),
  userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
  action: text('action').notNull(), // 'DEVICE_ASSIGNED', 'ALERT_RESOLVED', 'SETTINGS_UPDATED', etc.
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id'),
  details: jsonb('details'),
  ipAddress: text('ip_address'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
}, (t) => [
  index('audit_farm_action_idx').on(t.farmId, t.action, t.createdAt),
]);

