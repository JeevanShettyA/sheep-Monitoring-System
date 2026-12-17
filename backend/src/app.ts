import fastify, { FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import fastifyWebsocket from '@fastify/websocket';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import { env } from './config/env.js';
import { authPlugin } from './plugins/auth.js';
import { wsHub } from './websocket/index.js';

// Route modules
import { authRoutes } from './modules/auth/routes.js';
import { farmRoutes } from './modules/farms/routes.js';
import { sheepRoutes } from './modules/sheep/routes.js';
import { deviceRoutes } from './modules/devices/routes.js';
import { monitoringRoutes } from './modules/monitoring/routes.js';
import { activityRoutes } from './modules/activity/routes.js';
import { temperatureRoutes } from './modules/temperature/routes.js';
import { alertRoutes } from './modules/alerts/routes.js';
import { historyRoutes } from './modules/history/routes.js';
import { reportRoutes } from './modules/reports/routes.js';
import { settingsRoutes } from './modules/settings/routes.js';
import { notificationRoutes } from './modules/notifications/routes.js';
import { datasetRoutes } from './modules/dataset/routes.js';

export async function buildApp(): Promise<FastifyInstance> {
  const app = fastify({
    logger: {
      level: env.NODE_ENV === 'test' ? 'silent' : 'warn',
    },
  });

  // Security Headers & CORS
  await app.register(helmet, {
    contentSecurityPolicy: false, // Allow Swagger UI and Vite
  });

  await app.register(cors, {
    origin: env.CORS_ORIGIN === '*' ? true : env.CORS_ORIGIN.split(','),
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  });

  // OpenAPI Swagger Documentation
  await app.register(swagger, {
    openapi: {
      info: {
        title: 'Kuristra - Smart Sheep Monitoring Platform API',
        description: 'Production REST & WebSocket API for real-time sheep telemetry, activity classification, health alerts, and historical reporting.',
        version: '1.0.0',
      },
      servers: [
        { url: `http://localhost:${env.PORT}`, description: 'Local Gateway' },
      ],
      components: {
        securitySchemes: {
          bearerAuth: {
            type: 'http',
            scheme: 'bearer',
            bearerFormat: 'JWT',
          },
        },
      },
      security: [{ bearerAuth: [] }],
    },
  });

  await app.register(swaggerUi, {
    routePrefix: '/documentation',
    uiConfig: {
      docExpansion: 'list',
      deepLinking: false,
    },
  });

  // WebSocket Server
  await app.register(fastifyWebsocket);
  wsHub.init(app);

  app.get('/ws', { websocket: true }, (connection, req) => {
    const url = new URL(req.url, `http://${req.headers.host}`);
    const farmId = url.searchParams.get('farmId') || undefined;
    wsHub.registerClient(connection, farmId);
  });

  // Auth Plugin
  await app.register(authPlugin);

  // Health Check Endpoint
  app.get('/api/health', async () => {
    return {
      status: 'healthy',
      timestamp: new Date().toISOString(),
      uptimeSeconds: process.uptime(),
      environment: env.NODE_ENV,
      version: '1.0.0',
    };
  });

  // Register REST Modules
  await app.register(authRoutes, { prefix: '/api/auth' });
  await app.register(farmRoutes, { prefix: '/api/farms' });
  await app.register(sheepRoutes, { prefix: '/api/sheep' });
  await app.register(deviceRoutes, { prefix: '/api/devices' });
  await app.register(monitoringRoutes, { prefix: '/api/dashboard' });
  await app.register(monitoringRoutes, { prefix: '/api/monitoring' });
  await app.register(monitoringRoutes, { prefix: '/api/telemetry' });
  await app.register(activityRoutes, { prefix: '/api/activity' });
  await app.register(temperatureRoutes, { prefix: '/api/temperature' });
  await app.register(alertRoutes, { prefix: '/api/alerts' });
  await app.register(historyRoutes, { prefix: '/api/history' });
  await app.register(reportRoutes, { prefix: '/api/reports' });
  await app.register(settingsRoutes, { prefix: '/api/settings' });
  await app.register(notificationRoutes, { prefix: '/api/notifications' });
  await app.register(datasetRoutes, { prefix: '/api/dataset' });

  return app;
}

