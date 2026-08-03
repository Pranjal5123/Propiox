import dotenv from 'dotenv';
import mysql from 'mysql2/promise';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '../.env') });

const conn = await mysql.createConnection({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  port: Number(process.env.DB_PORT) || 3306,
});

const [[threads]] = await conn.query("SHOW STATUS LIKE 'Threads_connected'");
const [[maxConn]] = await conn.query("SHOW VARIABLES LIKE 'max_connections'");
const [userProcs] = await conn.query(
  'SELECT id, user, host, db, command, time, state FROM information_schema.processlist WHERE user = ? ORDER BY time DESC',
  [process.env.DB_USER]
);

console.log('Threads_connected:', threads.Value);
console.log('max_connections:', maxConn.Value);
console.log(`Sessions for user "${process.env.DB_USER}":`, userProcs.length);
console.log('Top sessions by idle time:');
for (const row of userProcs.slice(0, 15)) {
  console.log(`  id=${row.id} cmd=${row.command} time=${row.time}s host=${row.host}`);
}

await conn.end();
