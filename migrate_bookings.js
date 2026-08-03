import { query } from './backend/src/config/database.js';

async function migrate() {
  try {
    console.log('Starting migration...');
    await query('ALTER TABLE bookings ADD COLUMN created_by INT');
    await query('ALTER TABLE bookings ADD COLUMN updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP');
    await query('ALTER TABLE bookings ADD COLUMN removed BOOLEAN DEFAULT FALSE');
    await query('ALTER TABLE bookings ADD CONSTRAINT fk_bookings_created_by FOREIGN KEY (created_by) REFERENCES admins(id) ON DELETE SET NULL');
    console.log('Migration completed successfully');
    process.exit(0);
  } catch (error) {
    console.error('Migration failed:', error.message);
    process.exit(1);
  }
}

migrate();
