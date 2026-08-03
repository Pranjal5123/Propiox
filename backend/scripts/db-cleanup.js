import dotenv from 'dotenv';
import mysql from 'mysql2/promise';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '../.env') });

const cfg = {
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  port: Number(process.env.DB_PORT) || 3306,
};

let conn;
try {
  conn = await mysql.createConnection(cfg);
} catch (error) {
  console.error('Cannot connect to RDS:', error.message);
  console.error('\nThe database is at max connections. Do this:');
  console.error('  1. Stop ALL backend terminals (Ctrl+C on each npm run dev in backend/)');
  console.error('  2. Wait 30-60 seconds for RDS to release idle sessions');
  console.error('  3. If still failing, reboot the RDS instance in AWS Console');
  console.error('  4. Start only ONE backend: cd backend && npm run dev\n');
  process.exit(1);
}

const [[threads]] = await conn.query("SHOW STATUS LIKE 'Threads_connected'");
const [[maxConn]] = await conn.query("SHOW VARIABLES LIKE 'max_connections'");
const [sleeping] = await conn.query(
  `SELECT id, host, db, command, time
   FROM information_schema.processlist
   WHERE user = ? AND command = 'Sleep' AND time >= ?
   ORDER BY time DESC
   LIMIT 50`,
  [process.env.DB_USER, Number(process.env.DB_CLEANUP_IDLE_SECONDS) || 10]
);

console.log('Threads_connected:', threads.Value, '/', maxConn.Value);
console.log(
  `Idle sessions (>=${Number(process.env.DB_CLEANUP_IDLE_SECONDS) || 10}s) for ${process.env.DB_USER}:`,
  sleeping.length
);

let killed = 0;
for (const row of sleeping) {
  try {
    await conn.query('KILL ?', [row.id]);
    killed += 1;
  } catch {
    // may lack permission or already gone
  }
}

console.log(`Killed ${killed} idle session(s).`);
await conn.end();

if (Number(threads.Value) / Number(maxConn.Value) > 0.8) {
  console.warn('\nWarning: connection usage is still high. Use only one backend dev server.');
}
