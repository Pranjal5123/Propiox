import { query, queryOne, insert, update, remove, paginate } from '../config/database.js';

/**
 * Base Model class providing common CRUD operations
 * All entity models extend this class
 */
class BaseModel {
  constructor(tableName, primaryKey = 'id') {
    this.tableName = tableName;
    this.primaryKey = primaryKey;
  }

  /**
   * Create a new record
   */
  async create(data) {
    const id = await insert(this.tableName, data);
    return this.findById(id);
  }

  /**
   * Find record by ID
   */
  async findById(id) {
    const sql = `SELECT * FROM ${this.tableName} WHERE ${this.primaryKey} = ? AND removed = FALSE`;
    return queryOne(sql, [id]);
  }

  /**
   * Find one record matching conditions
   */
  async findOne(where, params = []) {
    const sql = `SELECT * FROM ${this.tableName} WHERE ${where} AND removed = FALSE LIMIT 1`;
    return queryOne(sql, params);
  }

  /**
   * Find all records matching conditions
   */
  async findAll(where = '1=1', params = [], orderBy = 'created_at DESC') {
    const sql = `SELECT * FROM ${this.tableName} WHERE ${where} AND removed = FALSE ORDER BY ${orderBy}`;
    return query(sql, params);
  }

  /**
   * Update a record by ID
   */
  async updateById(id, data) {
    // Remove id from data if present
    const { [this.primaryKey]: _, ...updateData } = data;
    
    await update(this.tableName, updateData, `${this.primaryKey} = ?`, [id]);
    return this.findById(id);
  }

  /**
   * Soft delete a record by ID
   */
  async deleteById(id) {
    await update(this.tableName, { removed: true }, `${this.primaryKey} = ?`, [id]);
    return true;
  }

  /**
   * Hard delete a record by ID
   */
  async hardDeleteById(id) {
    await remove(this.tableName, `${this.primaryKey} = ?`, [id]);
    return true;
  }

  /**
   * List records with pagination
   */
  async list(options = {}) {
    const {
      page = 1,
      items = 10,
      filter,
      equal,
      q,
      fields,
      orderBy = 'created_at DESC',
      authWhere = null,
      authParams = []
    } = options;

    let where = 'removed = FALSE';
    const whereParams = [];

    if (authWhere) {
      where += ` AND ${authWhere}`;
      whereParams.push(...authParams);
    }

    // Handle filter with equal value
    if (filter && equal !== undefined) {
      where += ` AND ${filter} = ?`;
      whereParams.push(equal);
    }

    // Handle search query
    if (q && fields) {
      const fieldList = fields.split(',');
      const searchConditions = fieldList.map(field => `${field.trim()} LIKE ?`).join(' OR ');
      where += ` AND (${searchConditions})`;
      fieldList.forEach(() => whereParams.push(`%${q}%`));
    }

    return paginate(this.tableName, {
      page: parseInt(page),
      items: parseInt(items),
      where,
      whereParams,
      orderBy
    });
  }

  /**
   * List all records without pagination
   */
  async listAll(where = 'removed = FALSE', params = [], options = {}) {
    let finalWhere = where;
    const finalParams = [...params];
    
    if (options.authWhere) {
      finalWhere += ` AND ${options.authWhere}`;
      finalParams.push(...(options.authParams || []));
    }
    
    const sql = `SELECT * FROM ${this.tableName} WHERE ${finalWhere} ORDER BY created_at DESC`;
    return query(sql, finalParams);
  }

  /**
   * Search records
   */
  async search(options = {}) {
    const { q, fields = 'id', authWhere = null, authParams = [] } = options;
    
    if (!q) {
      return [];
    }

    const fieldList = fields.split(',');
    const searchConditions = fieldList.map(field => `${field.trim()} LIKE ?`).join(' OR ');
    let finalParams = fieldList.map(() => `%${q}%`);
    
    let where = `(${searchConditions}) AND removed = FALSE`;
    if (authWhere) {
      where += ` AND ${authWhere}`;
      finalParams.push(...authParams);
    }

    const sql = `SELECT * FROM ${this.tableName} WHERE ${where} ORDER BY created_at DESC LIMIT 20`;
    return query(sql, finalParams);
  }

  /**
   * Filter records
   */
  async filter(filterField, filterValue, options = {}) {
    let where = `${filterField} = ? AND removed = FALSE`;
    const params = [filterValue];
    
    if (options.authWhere) {
      where += ` AND ${options.authWhere}`;
      params.push(...(options.authParams || []));
    }
    
    const sql = `SELECT * FROM ${this.tableName} WHERE ${where} ORDER BY created_at DESC`;
    return query(sql, params);
  }

  /**
   * Count records
   */
  async count(where = 'removed = FALSE', params = []) {
    const sql = `SELECT COUNT(*) as count FROM ${this.tableName} WHERE ${where}`;
    const result = await queryOne(sql, params);
    return result.count;
  }

  /**
   * Check if record exists
   */
  async exists(where, params = []) {
    const sql = `SELECT 1 FROM ${this.tableName} WHERE ${where} AND removed = FALSE LIMIT 1`;
    const result = await queryOne(sql, params);
    return !!result;
  }
}

export default BaseModel;
