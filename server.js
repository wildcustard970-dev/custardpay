const app = require('./src/app');
const { port } = require('./src/config/env');
const prisma = require('./src/config/prisma');
const { startWeeklyMaintenance, stopWeeklyMaintenance } = require('./src/jobs/weeklyMaintenance');

async function startServer() {
  await prisma.$connect();
  const server = app.listen(port, '0.0.0.0', () => {
    console.log(`Custardpay backend listening on http://localhost:${port}`);
    startWeeklyMaintenance();
  });
  server.headersTimeout = 10_000;
  server.requestTimeout = 60_000;
  server.keepAliveTimeout = 5_000;
  server.timeout = 70_000;

  server.on('error', (error) => {
    console.error('HTTP server failed:', error.message);
    process.exit(1);
  });

  let shuttingDown = false;
  const shutdown = (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`${signal} received; draining requests.`);
    stopWeeklyMaintenance();
    const forceExit = setTimeout(() => {
      console.error('Graceful shutdown timed out.');
      process.exit(1);
    }, 30_000);
    server.close(async (error) => {
      clearTimeout(forceExit);
      if (error) {
        console.error('HTTP server shutdown failed:', error.message);
        process.exitCode = 1;
      }
      try {
        await prisma.$disconnect();
      } catch (disconnectError) {
        console.error('Prisma shutdown failed:', disconnectError.message);
        process.exitCode = 1;
      }
    });
    if (typeof server.closeIdleConnections === 'function') server.closeIdleConnections();
  };

  process.once('SIGINT', () => shutdown('SIGINT'));
  process.once('SIGTERM', () => shutdown('SIGTERM'));
}

startServer().catch((error) => {
  console.error(error);
  process.exit(1);
});
