const { createApp } = require("./src/app");
const { startWorker } = require("./src/worker");
const { initKafka, shutdownKafka } = require("./src/services/kafka");

const PORT = process.env.PORT || 3000;

async function bootstrap() {
  const app = createApp();

  try {
    await initKafka();
  } catch (error) {
    console.error("[kafka] failed to connect", error.message || error);
  }

  app.listen(PORT, () => {
    console.log(`[server] listening on http://localhost:${PORT}`);
  });

  startWorker();
}

bootstrap().catch((error) => {
  console.error("[server] failed to start", error);
  process.exit(1);
});

process.on("SIGINT", async () => {
  await shutdownKafka();
  process.exit(0);
});

process.on("SIGTERM", async () => {
  await shutdownKafka();
  process.exit(0);
});
