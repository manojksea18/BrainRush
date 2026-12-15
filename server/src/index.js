import { config } from './config.js';
import { connectDb, disconnectDb } from './db.js';
import { createApp } from './app.js';
import { syncAchievements } from './game/achievements.js';

await connectDb(config.MONGODB_URI);
await syncAchievements();
const server = createApp().listen(config.PORT, () => console.log(`API listening on :${config.PORT}`));

const shutdown = async (signal) => {
  console.log(`${signal} received, shutting down`);
  server.close(async () => {
    await disconnectDb();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10_000).unref();
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
