import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load env variables
dotenv.config({ path: path.join(__dirname, '../backend/.env') });

import { Lead } from '../backend/src/models/index.js';

async function test() {
  console.log('Testing Lead.getDashboardStats...');
  try {
    const adminMock = { id: 1, role: 'owner' };
    const stats = await Lead.getDashboardStats({ admin: adminMock });
    console.log('Stats loaded successfully for owner:', JSON.stringify(stats, null, 2));

    const salespersonMock = { id: 2, role: 'employee' };
    const employeeStats = await Lead.getDashboardStats({ admin: salespersonMock });
    console.log('Stats loaded successfully for employee:', JSON.stringify(employeeStats, null, 2));

    process.exit(0);
  } catch (err) {
    console.error('Error loading stats:', err);
    process.exit(1);
  }
}

test();
