export interface User {
  id: string;
  email: string;
  fullName: string;
  role: 'SUPER_ADMIN' | 'FARM_ADMIN' | 'FARM_MANAGER' | 'VETERINARY_VIEWER' | 'FARM_WORKER';
  farmId?: string;
  farmName?: string;
  lastLoginAt?: string;
}

export interface Farm {
  id: string;
  name: string;
  code: string;
  location?: string;
  latitude?: number;
  longitude?: number;
  timezone: string;
  notes?: string;
}

export interface Enclosure {
  id: string;
  farmId: string;
  name: string;
  description?: string;
  capacity: number;
  boundaryCoordinates?: { lat: number; lng: number }[];
}

export type ActivityType = 'WALKING' | 'RUNNING' | 'STANDING' | 'LYING' | 'RESTING' | 'GRAZING' | 'UNKNOWN';
export type MonitoringStatus = 'ACTIVE' | 'INACTIVE' | 'QUARANTINE' | 'SOLD' | 'DECEASED';
export type DeviceConnectivity = 'ONLINE' | 'OFFLINE' | 'CONNECTING' | 'MAINTENANCE';
export type AlertSeverity = 'INFO' | 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type AlertType =
  | 'UNUSUAL_INACTIVITY'
  | 'REDUCED_MOVEMENT'
  | 'UNUSUAL_ACTIVITY_CHANGE'
  | 'UNUSUAL_TEMPERATURE_TREND'
  | 'LOW_WEARABLE_BATTERY'
  | 'DEVICE_OFFLINE'
  | 'SENSOR_FAILURE'
  | 'MISSING_TELEMETRY'
  | 'ABNORMAL_ACTIVITY_PATTERN'
  | 'UNUSUAL_REST_DURATION';

export interface SheepListItem {
  id: string;
  farmId: string;
  tagNumber: string;
  displayName: string;
  breed: string;
  gender: 'MALE' | 'FEMALE' | 'WETHER';
  estimatedAgeMonths?: number;
  weightKg?: number;
  enclosureId?: string;
  enclosureName?: string;
  monitoringStatus: MonitoringStatus;
  notes?: string;
  deviceId?: string;
  deviceSerial?: string;
  batteryPercentage?: number;
  batteryVoltage?: number;
  connectivityStatus?: DeviceConnectivity;
  lastSeenAt?: string;
  wifiRssi?: number;
  currentActivity?: ActivityType;
  movementIntensity?: number;
  lastTemperature?: number;
  unresolvedAlertsCount?: number;
}

export interface Device {
  id: string;
  farmId: string;
  deviceSerial: string;
  model: string;
  firmwareVersion: string;
  batteryPercentage: number;
  batteryVoltage: number;
  isCharging: boolean;
  connectivityStatus: DeviceConnectivity;
  lastSeenAt?: string;
  lastIpAddress?: string;
  wifiRssi?: number;
  assignedSheepId?: string;
  assignedSheepTag?: string;
  assignedSheepName?: string;
}

export interface Alert {
  id: string;
  farmId: string;
  sheepId?: string;
  deviceId?: string;
  alertType: AlertType;
  severity: AlertSeverity;
  title: string;
  description: string;
  relatedSensorObservations?: any;
  triggeredAt: string;
  isAcknowledged: boolean;
  acknowledgedAt?: string;
  isResolved: boolean;
  resolvedAt?: string;
  resolutionNotes?: string;
  sheepTag?: string;
  sheepName?: string;
  deviceSerial?: string;
  acknowledgedByName?: string;
  resolvedByName?: string;
}

export interface TelemetryRecord {
  id: string;
  timestamp: string;
  sequenceNumber: number;
  sheepTag?: string;
  sheepName?: string;
  deviceSerial?: string;
  temperatureCelsius: number;
  movementIntensity: number;
  accelMagnitude: number;
  gyroMagnitude: number;
  pitch: number;
  roll: number;
  batteryPercentage: number;
  batteryVoltage: number;
  wifiRssi?: number;
  isBuffered: boolean;
  activity?: ActivityType;
}

export interface MonthlyReport {
  id: string;
  farmId: string;
  reportingMonth: number;
  reportingYear: number;
  totalSheepMonitored: number;
  totalDevicesRegistered: number;
  deviceAvailabilityPercentage: number;
  totalWalkingMinutes: number;
  totalRunningMinutes: number;
  totalStandingMinutes: number;
  totalLyingMinutes: number;
  totalRestingMinutes: number;
  totalGrazingMinutes: number;
  totalUnknownMinutes: number;
  avgTemperatureCelsius: number;
  minTemperatureCelsius: number;
  maxTemperatureCelsius: number;
  totalAlertsCount: number;
  resolvedAlertsCount: number;
  dataCoveragePercentage: number;
  summaryJson: {
    highlights?: string;
    sheepRequiringInspection?: string[];
    batterySummary?: any;
    notableChanges?: string;
    dataCoverage?: string;
  };
  createdAt: string;
}

export interface SystemSettings {
  id: string;
  farmId: string;
  tempWarningMinCelsius: number;
  tempWarningMaxCelsius: number;
  tempCriticalMinCelsius: number;
  tempCriticalMaxCelsius: number;
  inactivityThresholdMinutes: number;
  deviceOfflineThresholdSeconds: number;
  lowBatteryThresholdPercentage: number;
  alertCooldownMinutes: number;
  timezone: string;
  rawTelemetryRetentionDays: number;
  summaryRetentionMonths: number;
}

