import { query } from './backend/src/config/database.js';

async function migrate() {
  try {
    console.log('Starting projects/units migration...');

    await query(`
      CREATE TABLE IF NOT EXISTS projects (
        id INT PRIMARY KEY AUTO_INCREMENT,
        name VARCHAR(255) NOT NULL,
        location VARCHAR(255),
        status ENUM('planning', 'active', 'completed', 'on_hold') DEFAULT 'active',
        description TEXT,
        created_by INT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        removed BOOLEAN DEFAULT FALSE,
        FOREIGN KEY (created_by) REFERENCES admins(id) ON DELETE SET NULL,
        INDEX idx_name (name),
        INDEX idx_status (status)
      )
    `);
    console.log('✓ projects table ready');

    await query(`
      CREATE TABLE IF NOT EXISTS units (
        id INT PRIMARY KEY AUTO_INCREMENT,
        project_id INT NOT NULL,
        unit_number VARCHAR(100) NOT NULL,
        floor VARCHAR(50),
        unit_type VARCHAR(100),
        area_sqft DECIMAL(10,2),
        price DECIMAL(15,2) NOT NULL DEFAULT 0,
        status ENUM('available', 'hold', 'booked', 'sold') DEFAULT 'available',
        created_by INT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        removed BOOLEAN DEFAULT FALSE,
        FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
        FOREIGN KEY (created_by) REFERENCES admins(id) ON DELETE SET NULL,
        UNIQUE KEY uk_project_unit (project_id, unit_number),
        INDEX idx_status (status),
        INDEX idx_project (project_id)
      )
    `);
    console.log('✓ units table ready');

    const cols = await query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'bookings' AND COLUMN_NAME = 'unit_id'`
    );
    if (!cols.length) {
      await query('ALTER TABLE bookings ADD COLUMN unit_id INT NULL AFTER lead_id');
      await query('ALTER TABLE bookings ADD INDEX idx_unit_id (unit_id)');
      try {
        await query(
          'ALTER TABLE bookings ADD CONSTRAINT fk_bookings_unit FOREIGN KEY (unit_id) REFERENCES units(id) ON DELETE SET NULL'
        );
      } catch (err) {
        if (!String(err.message).includes('Duplicate')) throw err;
      }
      console.log('✓ bookings.unit_id column added');
    } else {
      console.log('✓ bookings.unit_id already exists');
    }

    console.log('Migration completed successfully');
    process.exit(0);
  } catch (error) {
    console.error('Migration failed:', error.message);
    process.exit(1);
  }
}

migrate();
