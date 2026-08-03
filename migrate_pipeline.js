import { query } from './backend/src/config/database.js';

async function run() {
  try {
    await query("ALTER TABLE leads ADD COLUMN pipeline_stage ENUM('New Lead', 'Contacted', 'Qualified', 'Site Visit', 'Negotiation', 'Closed') DEFAULT 'New Lead'");
    console.log('Added pipeline_stage to leads');
  } catch(e) { console.log('Error adding pipeline_stage:', e.message); }
  
  try {
    await query(`
      CREATE TABLE IF NOT EXISTS lead_pipeline_logs (
          id INT PRIMARY KEY AUTO_INCREMENT,
          lead_id INT NOT NULL,
          old_stage VARCHAR(50),
          new_stage VARCHAR(50) NOT NULL,
          user_id INT,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE,
          FOREIGN KEY (user_id) REFERENCES admins(id) ON DELETE SET NULL,
          INDEX idx_lead (lead_id),
          INDEX idx_user (user_id)
      );
    `);
    console.log('Created lead_pipeline_logs table');
  } catch(e) { console.log('Error creating table:', e.message); }
  process.exit(0);
}
run();
