import dotenv from 'dotenv';
import mysql from 'mysql2/promise';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '../.env') });

const conn = await mysql.createConnection({
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'propiox_crm',
  port: Number(process.env.DB_PORT) || 3306,
});

try {
  const [rows] = await conn.query(
    `SELECT id, salesperson_code, name, surname, email, phone, enabled
     FROM admins
     WHERE role = 'employee' AND removed = FALSE
     ORDER BY salesperson_code ASC, id ASC`
  );

  if (!rows.length) {
    console.log('No salesperson accounts found (role=employee).');
    process.exit(0);
  }

  console.log('\nSalesperson IDs:\n');
  for (const row of rows) {
    const name = [row.name, row.surname].filter(Boolean).join(' ');
    console.log(
      `${row.salesperson_code || '(no code)'}  |  DB id: ${row.id}  |  ${name}  |  ${row.email || ''}  |  ${row.phone || ''}`
    );
  }
  console.log(`\nTotal: ${rows.length}`);
} finally {
  await conn.end();
}
