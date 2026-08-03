import { query } from './backend/src/config/database.js';

async function run() {
  try {
    await query("ALTER TABLE leads ADD COLUMN dispo ENUM('Hot', 'Warm', 'Cold', 'Callback', 'Not Interested', 'DND', 'Wrong Number') DEFAULT NULL");
    console.log('Added dispo to leads');
  } catch(e) { console.log('Error adding dispo:', e.message); }
  
  try {
    await query(`
      CREATE TABLE IF NOT EXISTS lead_dispo_logs (
          id INT PRIMARY KEY AUTO_INCREMENT,
          lead_id INT NOT NULL,
          old_dispo VARCHAR(50),
          new_dispo VARCHAR(50) NOT NULL,
          user_id INT,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE,
          FOREIGN KEY (user_id) REFERENCES admins(id) ON DELETE SET NULL,
          INDEX idx_lead (lead_id),
          INDEX idx_user (user_id)
      );
    `);
    console.log('Created lead_dispo_logs table');
  } catch(e) { console.log('Error creating table:', e.message); }
  process.exit(0);
}
run();
