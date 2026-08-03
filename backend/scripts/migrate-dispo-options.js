/**
 * Expands leads.dispo ENUM with additional disposition values.
 * Run: node scripts/migrate-dispo-options.js
 */
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import mysql from 'mysql2/promise';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '../.env') });

const DISPO_ENUM = [
  'Hot',
  'Warm',
  'Cold',
  'Callback',
  'CALL BACK',
  'Not Interested',
  'NOT INTRESTED',
  'DND',
  'Wrong Number',
  'ALREADY PAID',
  'BUSY',
  'INTRESTED',
  'INTRODUCTION',
  'LANGUAGE ISSUE',
  'NEED UPDATE',
  'NOT PICKUP',
  'OTHER',
  'SCRAP',
  'UNDISPOSED',
];

async function migrate() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'propiox_crm',
    port: Number(process.env.DB_PORT) || 3306,
  });

  try {
    const enumSql = DISPO_ENUM.map((v) => `'${v.replace(/'/g, "''")}'`).join(', ');
    await conn.query(
      `ALTER TABLE leads MODIFY COLUMN dispo ENUM(${enumSql}) DEFAULT NULL`
    );
    console.log('Updated leads.dispo ENUM with', DISPO_ENUM.length, 'values');
  } finally {
    await conn.end();
  }
}

migrate().catch((err) => {
  console.error('Migration failed:', err.message);
  process.exit(1);
});
