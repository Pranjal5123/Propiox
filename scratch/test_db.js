import { testConnection } from '../backend/src/config/database.js';

async function run() {
  console.log('Testing DB Connection...');
  const ok = await testConnection();
  console.log('Connection OK:', ok);
  process.exit(ok ? 0 : 1);
}

run();
