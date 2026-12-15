import { z } from 'zod';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().default(3001),
  HOST: z.string().default('0.0.0.0'),
  JWT_SECRET: z.string().min(16).default('sheep-farm-jwt-secret-min-16-characters-key'),
  JWT_EXPIRES_IN: z.string().default('1d'),
  REFRESH_TOKEN_SECRET: z.string().min(16).default('sheep-farm-refresh-secret-min-16-chars-key'),
  REFRESH_TOKEN_EXPIRES_IN: z.string().default('7d'),
  DATABASE_URL: z.string().default('pglite'),
  DATABASE_DRIVER: z.enum(['pg', 'pglite']).default('pglite'),
  MQTT_BROKER_URL: z.string().default('mqtt://localhost:1883'),
  MQTT_CLIENT_ID: z.string().default('sheep_backend_service'),
  MQTT_USERNAME: z.string().default('backend_service'),
  MQTT_PASSWORD: z.string().default('backend_secure_mqtt_pass'),
  MQTT_RECONNECT_PERIOD_MS: z.coerce.number().default(5000),
  DEVICE_OFFLINE_THRESHOLD_SECONDS: z.coerce.number().default(120),
  TELEMETRY_RATE_LIMIT_MS: z.coerce.number().default(1000),
  DEFAULT_FARM_TIMEZONE: z.string().default('Asia/Kolkata'),
  ML_SERVICE_URL: z.string().default('http://localhost:8000'),
  ML_SERVICE_ENABLED: z.coerce.boolean().default(false),
  CORS_ORIGIN: z.string().default('*'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.format());
  process.exit(1);
}

export const env = parsed.data;

