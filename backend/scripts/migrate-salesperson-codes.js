/**
 * Adds admins.salesperson_code and assigns SP-001, SP-002, ... to all salespersons (role=employee).
 * Run: npm run migrate:salesperson-codes
 */
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import mysql from 'mysql2/promise';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '../.env') });

const CODE_PREFIX = 'SP-';
const CODE_PAD = 3;

function formatSalespersonCode(sequence) {
  return `${CODE_PREFIX}${String(sequence).padStart(CODE_PAD, '0')}`;
}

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
    if (!(await columnExists(conn, 'admins', 'salesperson_code'))) {
      await conn.query(
        `ALTER TABLE admins
         ADD COLUMN salesperson_code VARCHAR(12) NULL UNIQUE
         COMMENT 'Unique salesperson ID (role=employee), e.g. SP-001'
         AFTER role`
      );
      console.log('Added column admins.salesperson_code');
    } else {
      console.log('Column admins.salesperson_code already exists');
    }

    const [employees] = await conn.query(
      `SELECT id, name, surname, email, salesperson_code
       FROM admins
       WHERE role = 'employee' AND removed = FALSE
       ORDER BY id ASC`
    );

    if (!employees.length) {
      console.log('\nNo salesperson accounts (role=employee) found.');
      return;
    }

    const assigned = [];
    let sequence = 0;

    for (const employee of employees) {
      sequence += 1;
      const code = formatSalespersonCode(sequence);
      const status =
        employee.salesperson_code === code ? 'unchanged' : 'updated';

      if (status !== 'unchanged') {
        await conn.query(`UPDATE admins SET salesperson_code = ? WHERE id = ?`, [
          code,
          employee.id,
        ]);
      }

      assigned.push({
        id: employee.id,
        salesperson_code: code,
        name: `${employee.name} ${employee.surname}`.trim(),
        email: employee.email,
        status,
      });
    }

    console.log('\n=== Salesperson unique IDs (admins table, role=employee) ===\n');
    console.log(
      ['Salesperson ID', 'DB id', 'Name', 'Email', 'Status'].join('\t')
    );
    for (const row of assigned) {
      console.log(
        [row.salesperson_code, row.id, row.name, row.email, row.status].join('\t')
      );
    }
    console.log(`\nTotal: ${assigned.length} salesperson(s)`);
  } finally {
    await conn.end();
  }
}

migrate().catch((error) => {
  console.error(error);
  process.exit(1);
});
