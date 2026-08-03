/**
 * Adds phone + google_id to admins for OTP / Google login.
 * Run: node scripts/migrate-auth-columns.js
 */
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import mysql from 'mysql2/promise';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '../.env') });

async function columnExists(conn, table, column) {
  const [rows] = await conn.query(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [table, column]
  );
  return rows.length > 0;
}

async function migrate() {
  const conn = await mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'propiox_crm',
    port: Number(process.env.DB_PORT) || 3306,
  });

  try {
    if (!(await columnExists(conn, 'admins', 'phone'))) {
      await conn.query(
        `ALTER TABLE admins ADD COLUMN phone VARCHAR(20) NULL UNIQUE AFTER email`
      );
      console.log('Added column admins.phone');
    } else {
      console.log('Column admins.phone already exists');
    }

    if (!(await columnExists(conn, 'admins', 'google_id'))) {
      await conn.query(
        `ALTER TABLE admins ADD COLUMN google_id VARCHAR(255) NULL UNIQUE AFTER phone`
      );
      console.log('Added column admins.google_id');
    } else {
      console.log('Column admins.google_id already exists');
    }

    const defaultAdminPhone = '9876543210';

    await conn.query(
      `UPDATE admins SET phone = ? WHERE (email = 'admin@admin.com' OR email = 'admin@Propiox.com') AND (phone IS NULL OR phone = '') LIMIT 2`,
      [defaultAdminPhone]
    );
    console.log(`Seeded default admin phone ${defaultAdminPhone} if empty`);
  } finally {
    await conn.end();
  }
}

migrate().catch((e) => {
  console.error(e);
  process.exit(1);
});
