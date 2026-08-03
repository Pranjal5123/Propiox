import BaseModel from './BaseModel.js';
import { query, queryOne } from '../config/database.js';
import bcrypt from 'bcryptjs';

const SALESPERSON_CODE_PREFIX = 'SP-';
const SALESPERSON_CODE_PAD = 3;

class AdminModel extends BaseModel {
  constructor() {
    super('admins');
  }

  formatSalespersonCode(sequence) {
    return `${SALESPERSON_CODE_PREFIX}${String(sequence).padStart(SALESPERSON_CODE_PAD, '0')}`;
  }

  /**
   * Next unique salesperson ID (SP-001, SP-002, ...).
   */
  async generateNextSalespersonCode() {
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const maxRow = await queryOne(
        `SELECT MAX(CAST(SUBSTRING(salesperson_code, 4) AS UNSIGNED)) AS max_num
         FROM ${this.tableName}
         WHERE salesperson_code REGEXP '^SP-[0-9]+$'`
      );
      const nextNum = (Number(maxRow?.max_num) || 0) + 1;
      if (nextNum > 999) {
        throw new Error('Maximum salesperson ID limit reached (SP-999)');
      }
      const code = this.formatSalespersonCode(nextNum);
      const taken = await queryOne(
        `SELECT id FROM ${this.tableName} WHERE salesperson_code = ? LIMIT 1`,
        [code]
      );
      if (!taken) {
        return code;
      }
    }
    throw new Error('Unable to generate a unique salesperson ID');
  }

  async _ensureSalespersonCodeForAdmin(adminRow) {
    if (!adminRow || adminRow.role !== 'employee') {
      return adminRow;
    }
    if (adminRow.salesperson_code) {
      return adminRow;
    }
    const code = await this.generateNextSalespersonCode();
    await super.updateById(adminRow.id, { salesperson_code: code });
    adminRow.salesperson_code = code;
    return adminRow;
  }

  /**
   * Strip sensitive fields from admin records in API responses.
   */
  _sanitizeAdmin(admin) {
    if (!admin) return admin;
    const { password, reset_token, email_token, ...safeAdmin } = admin;
    return safeAdmin;
  }

  /**
   * Find admin by email (trimmed, case-insensitive)
   */
  async findByEmail(email) {
    if (!email || typeof email !== 'string') return null;
    const q = email.trim().toLowerCase();
    if (!q) return null;
    return queryOne(
      `SELECT * FROM ${this.tableName} WHERE removed = FALSE AND LOWER(TRIM(\`email\`)) = ? LIMIT 1`,
      [q]
    );
  }

  /**
   * Find admin by normalized 10-digit Indian mobile
   */
  async findByPhone(phone10) {
    return this.findOne('phone = ?', [phone10]);
  }

  /**
   * Find admin by Google account id (OAuth sub)
   */
  async findByGoogleId(googleId) {
    if (!googleId) return null;
    return this.findOne('google_id = ?', [googleId]);
  }

  /**
   * Find record by ID
   */
  async findById(id) {
    const admin = await super.findById(id);
    return this._sanitizeAdmin(admin);
  }

  /**
   * Create admin with hashed password
   */
  async create(data) {
    const payload = { ...data };
    delete payload.salesperson_code;

    if (payload.role === 'employee') {
      payload.salesperson_code = await this.generateNextSalespersonCode();
    }

    // Hash password before saving
    if (payload.password) {
      const salt = await bcrypt.genSalt(10);
      payload.password = await bcrypt.hash(payload.password, salt);
    }
    return super.create(payload);
  }

  /**
   * Update admin - hash password if provided
   */
  async updateById(id, data) {
    const payload = { ...data };
    delete payload.salesperson_code;

    if (payload.role !== undefined) {
      const existing = await super.findById(id);
      if (existing) {
        if (payload.role === 'employee' && !existing.salesperson_code) {
          payload.salesperson_code = await this.generateNextSalespersonCode();
        } else if (payload.role !== 'employee' && existing.role === 'employee') {
          payload.salesperson_code = null;
        }
      }
    }

    if (payload.password) {
      const salt = await bcrypt.genSalt(10);
      payload.password = await bcrypt.hash(payload.password, salt);
    }
    return super.updateById(id, payload);
  }

  /**
   * Verify password
   */
  async verifyPassword(plainPassword, hashedPassword) {
    return bcrypt.compare(plainPassword, hashedPassword);
  }

  /**
   * Generate email verification token
   */
  async generateEmailToken(id) {
    const token = Math.random().toString(36).substring(2) + Date.now().toString(36);
    await this.updateById(id, { email_token: token });
    return token;
  }

  /**
   * Verify email with token
   */
  async verifyEmail(userId, token) {
    const admin = await super.findById(userId);
    if (!admin || admin.email_token !== token) {
      return false;
    }
    await this.updateById(userId, {
      email_verified: true,
      email_token: null
    });
    return true;
  }

  /**
   * Generate password reset token
   */
  async generateResetToken(email) {
    const admin = await this.findByEmail(email);
    if (!admin) {
      return null;
    }
    
    const token = Math.random().toString(36).substring(2) + Date.now().toString(36);
    const expires = new Date(Date.now() + 3600000); // 1 hour
    
    await this.updateById(admin.id, {
      reset_token: token,
      reset_token_expires: expires
    });
    
    return { token, admin };
  }

  /**
   * Reset password with token
   */
  async resetPassword(token, newPassword) {
    const admin = await this.findOne('reset_token = ? AND reset_token_expires > NOW()', [token]);
    if (!admin) {
      return null;
    }
    
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(newPassword, salt);
    
    await this.updateById(admin.id, {
      password: hashedPassword,
      reset_token: null,
      reset_token_expires: null
    });
    
    return admin;
  }

  /**
   * Update last login
   */
  async updateLastLogin(id) {
    const sql = `UPDATE ${this.tableName} SET last_login = NOW() WHERE id = ?`;
    await query(sql, [id]);
  }

  /**
   * Get admin profile (without password)
   */
  async getProfile(id) {
    const sql = `SELECT id, name, surname, email, phone, photo, role, salesperson_code, enabled, email_verified, last_login, created_at 
                 FROM ${this.tableName} WHERE id = ? AND removed = FALSE`;
    const profile = await queryOne(sql, [id]);
    if (profile?.role === 'employee' && !profile.salesperson_code) {
      await this._ensureSalespersonCodeForAdmin(profile);
    }
    return profile;
  }

  /**
   * List all salespersons with their unique IDs (for admin reporting).
   */
  async listSalespersonsWithCodes() {
    const rows = await query(
      `SELECT id, name, surname, email, phone, salesperson_code, enabled, created_at
       FROM ${this.tableName}
       WHERE role = 'employee' AND removed = FALSE
       ORDER BY salesperson_code ASC, id ASC`
    );
    const enriched = [];
    for (const row of rows) {
      enriched.push(await this._ensureSalespersonCodeForAdmin(row));
    }
    return enriched.map((row) => this._sanitizeAdmin(row));
  }

  /**
   * Override list to exclude password
   */
  async list(options = {}) {
    const result = await super.list(options);
    result.results = result.results.map((admin) => this._sanitizeAdmin(admin));
    return result;
  }

  async listAll(where = 'removed = FALSE', params = [], options = {}) {
    const rows = await super.listAll(where, params, options);
    return rows.map((admin) => this._sanitizeAdmin(admin));
  }

  async search(options = {}) {
    const rows = await super.search(options);
    return rows.map((admin) => this._sanitizeAdmin(admin));
  }

  async filter(filterField, filterValue, options = {}) {
    const rows = await super.filter(filterField, filterValue, options);
    return rows.map((admin) => this._sanitizeAdmin(admin));
  }
}

export default new AdminModel();
