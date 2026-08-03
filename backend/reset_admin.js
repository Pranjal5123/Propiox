import { query } from './src/config/database.js';
import bcrypt from 'bcryptjs';

async function setupAccounts() {
  try {
    const salt = await bcrypt.genSalt(10);
    const adminPass = await bcrypt.hash('admin123', salt);
    const salesPass = await bcrypt.hash('sales123', salt);

    // Setup Admin
    const adminEmail = 'admin@Propiox.com';
    const adminResult = await query('UPDATE admins SET password = ?, role = "owner", enabled = TRUE, removed = FALSE WHERE email = ?', [adminPass, adminEmail]);
    if (adminResult.affectedRows === 0) {
      await query('INSERT INTO admins (name, surname, email, password, role, enabled, email_verified) VALUES (?, ?, ?, ?, ?, ?, ?)', ['Admin', 'User', adminEmail, adminPass, 'owner', true, true]);
      console.log(`Created admin: ${adminEmail}`);
    } else {
      console.log(`Updated admin: ${adminEmail}`);
    }

    // Setup Sales
    const salesEmail = 'sales@Propiox.com';
    const salesResult = await query('UPDATE admins SET password = ?, role = "employee", enabled = TRUE, removed = FALSE WHERE email = ?', [salesPass, salesEmail]);
    if (salesResult.affectedRows === 0) {
      await query('INSERT INTO admins (name, surname, email, password, role, enabled, email_verified) VALUES (?, ?, ?, ?, ?, ?, ?)', ['Sales', 'User', salesEmail, salesPass, 'employee', true, true]);
      console.log(`Created sales: ${salesEmail}`);
    } else {
      console.log(`Updated sales: ${salesEmail}`);
    }

    process.exit(0);
  } catch (error) {
    console.error('Setup failed:', error);
    process.exit(1);
  }
}

setupAccounts();

