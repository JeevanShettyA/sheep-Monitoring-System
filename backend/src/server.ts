import { buildApp } from './app.js';
import { env } from './config/env.js';
import { initDatabase, closeDatabase } from './database/index.js';
import { runMigrations } from './database/migrate.js';
import { seedDatabase } from './database/seed.js';
import { mqttService } from './mqtt/client.js';
import { wsHub } from './websocket/index.js';

async function startServer() {
  try {
    console.log('[System] Initializing Smart Sheep Monitoring Backend...');
    
    // 1. Initialize Database & Run Migrations
    await initDatabase();
    await runMigrations();

    // 2. In development or test, automatically ensure seed data exists
    if (env.NODE_ENV !== 'production') {
      await seedDatabase();
    }

    // 3. Initialize MQTT Client for ESP32 Collars
    mqttService.init();

    // 4. Build and listen on Fastify HTTP/WebSocket server
    const app = await buildApp();
    await app.listen({ port: env.PORT, host: env.HOST });

    console.log(`\n======================================================`);
    console.log(` KURISTRA - SMART SHEEP MONITORING PLATFORM`);
    console.log(` All Processes & Real-Time Detection: ACTIVE`);
    console.log(` Wi-Fi Ingestion URL:  http://${env.HOST}:${env.PORT}/api/telemetry/push`);
    console.log(` Web Dashboard:        http://localhost:5173`);
    console.log(` WebSocket Stream:     ws://${env.HOST}:${env.PORT}/ws`);
    console.log(` Database Engine:      ${env.DATABASE_DRIVER} (Embedded PGlite Ready)`);
    console.log(` Time Precision:       Microsecond/Millisecond UTC Synced`);
    console.log(` Activities Active:    All 13 Ingestive, Locomotion & Table States`);
    console.log(`======================================================\n`);

    // Graceful Shutdown
    const signals = ['SIGINT', 'SIGTERM'];
    for (const signal of signals) {
      process.on(signal, async () => {
        console.log(`\n[System] Received ${signal}. Gracefully shutting down...`);
        wsHub.close();
        mqttService.close();
        await app.close();
        await closeDatabase();
        console.log('[System] Shutdown complete. Goodbye.');
        process.exit(0);
      });
    }
  } catch (err: any) {
    console.error('[System Error] Failed to start server:', err);
    process.exit(1);
  }
}

startServer();

