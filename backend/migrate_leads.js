import { query } from './src/config/database.js';

async function runMigration() {
  try {
    console.log('Running migration...');
    // We ignore errors if columns already exist
    try {
      await query("ALTER TABLE leads ADD COLUMN priority ENUM('low', 'medium', 'high') DEFAULT 'medium';");
      console.log('Added priority column to leads');
    } catch (e) {
      console.log('Priority column might already exist:', e.message);
    }
    
    try {
      await query("ALTER TABLE leads ADD COLUMN assigned_to INT;");
      console.log('Added assigned_to column to leads');
    } catch (e) {
      console.log('assigned_to column might already exist:', e.message);
    }

    try {
      await query("ALTER TABLE leads ADD CONSTRAINT fk_leads_assigned_to FOREIGN KEY (assigned_to) REFERENCES admins(id) ON DELETE SET NULL;");
      console.log('Added foreign key for assigned_to');
    } catch (e) {
      console.log('Foreign key might already exist:', e.message);
    }
    
    console.log('Migration complete');
    process.exit(0);
  } catch (error) {
    console.error('Migration failed:', error);
    process.exit(1);
  }
}

runMigration();
