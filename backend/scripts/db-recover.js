/**
 * Retries DB cleanup when RDS is at max_connections.
 * Stop all backend "npm run dev" terminals first, then run: npm run db:recover
 */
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

const maxAttempts = 12;
const delayMs = 5000;

console.log('DB recover: stop ALL backend servers (Ctrl+C), then this script will retry cleanup...\n');

for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
  let conn;
  try {
    conn = await mysql.createConnection(cfg);
    const [[threads]] = await conn.query("SHOW STATUS LIKE 'Threads_connected'");
    const [[maxConn]] = await conn.query("SHOW VARIABLES LIKE 'max_connections'");
    const minIdle = Number(process.env.DB_CLEANUP_IDLE_SECONDS) || 10;
    const [sleeping] = await conn.query(
      `SELECT id FROM information_schema.processlist
       WHERE user = ? AND command = 'Sleep' AND time >= ?
       ORDER BY time DESC
       LIMIT 50`,
      [process.env.DB_USER, minIdle]
    );

    let killed = 0;
    for (const row of sleeping) {
      try {
        await conn.query('KILL ?', [row.id]);
        killed += 1;
      } catch {
        // ignore
      }
    }

    console.log(
      `Attempt ${attempt}/${maxAttempts}: ${threads.Value}/${maxConn.Value} connections — killed ${killed} idle session(s).`
    );
    await conn.end();

    if (killed > 0 || Number(threads.Value) < Number(maxConn.Value) * 0.9) {
      console.log('\nDatabase should accept connections now. Start ONE backend: npm run dev');
      process.exit(0);
    }
  } catch (error) {
    const msg = error.message || String(error);
    console.log(`Attempt ${attempt}/${maxAttempts}: ${msg}`);
    if (conn) {
      try {
        await conn.end();
      } catch {
        // ignore
      }
    }
  }

  if (attempt < maxAttempts) {
    await new Promise((r) => setTimeout(r, delayMs));
  }
}

console.error(
  '\nStill at max connections. Wait 60s, reboot RDS in AWS if needed, then run npm run db:recover again.'
);
process.exit(1);
