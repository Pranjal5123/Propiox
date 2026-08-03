import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config({ path: path.join(__dirname, '../../.env') });

const isDev = process.env.NODE_ENV !== 'production';
const connectionLimit = Number(process.env.DB_CONNECTION_LIMIT) || (isDev ? 1 : 10);
const idleTimeoutMs = Number(process.env.DB_IDLE_TIMEOUT_MS) || (isDev ? 15000 : 30000);
const cleanupMinIdleSeconds = Number(process.env.DB_CLEANUP_IDLE_SECONDS) || 30;

function getDbConfig() {
  return {
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'propiox_crm',
    port: Number(process.env.DB_PORT) || 3306,
  };
}

/** Kill long-idle Sleep sessions for this DB user — frees slots on shared RDS. */
export async function cleanupIdleSessions(minIdleSeconds = cleanupMinIdleSeconds) {
  if (process.env.DB_AUTO_CLEANUP === 'false') return 0;

  let conn;
  try {
    conn = await mysql.createConnection(getDbConfig());
    const [sleeping] = await conn.query(
      `SELECT id FROM information_schema.processlist
       WHERE user = ? AND command = 'Sleep' AND time >= ?
       ORDER BY time DESC
       LIMIT 40`,
      [process.env.DB_USER, minIdleSeconds]
    );

    let killed = 0;
    for (const row of sleeping) {
      try {
        await conn.query('KILL ?', [row.id]);
        killed += 1;
      } catch {
        // already gone or no permission
      }
    }
    return killed;
  } catch (error) {
    if (isPoolExhaustedError(error)) {
      console.warn(
        'DB cleanup could not connect: max connections reached. Stop all backend servers, wait 30s, then run: npm run db:cleanup'
      );
    }
    return 0;
  } finally {
    if (conn) {
      try {
        await conn.end();
      } catch {
        // ignore
      }
    }
  }
}

function registerPoolShutdown(pool) {
  if (globalThis.__propioxPoolShutdownRegistered) return;
  globalThis.__propioxPoolShutdownRegistered = true;

  const shutdown = async () => {
    try {
      await pool.end();
    } catch {
      // ignore during process exit
    }
  };

  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
  process.once('SIGHUP', shutdown);
  process.once('beforeExit', shutdown);
}

function createPoolInstance() {
  const pool = mysql.createPool({
    ...getDbConfig(),
    waitForConnections: true,
    connectionLimit,
    maxIdle: 1,
    idleTimeout: idleTimeoutMs,
    queueLimit: 20,
    enableKeepAlive: true,
    keepAliveInitialDelay: 0,
    connectTimeout: 10000,
  });
  globalThis.__propioxDbPool = pool;
  registerPoolShutdown(pool);
  return pool;
}

/** Lazy pool: cleanup idle RDS sessions before the first connection opens. */
export async function ensurePool() {
  if (globalThis.__propioxDbPool) {
    return globalThis.__propioxDbPool;
  }

  if (!globalThis.__propioxPoolInitPromise) {
    globalThis.__propioxPoolInitPromise = (async () => {
      const killed = await cleanupIdleSessions();
      if (killed > 0) {
        console.log(`Database cleanup: released ${killed} idle session(s) before pool start`);
      }
      return createPoolInstance();
    })();
  }

  return globalThis.__propioxPoolInitPromise;
}

export function isDbConnectionError(error) {
  if (!error) return false;
  return (
    error.code === 'ER_CON_COUNT_ERROR' ||
    error.code === 'PROTOCOL_CONNECTION_LOST' ||
    error.code === 'ECONNREFUSED' ||
    error.code === 'ENOTFOUND' ||
    error.errno === 1040
  );
}

export function isPoolExhaustedError(error) {
  return error?.code === 'ER_CON_COUNT_ERROR' || error?.errno === 1040;
}

/** Release all pooled connections — call on server shutdown. */
export async function closePool() {
  const activePool = globalThis.__propioxDbPool;
  globalThis.__propioxPoolInitPromise = null;

  if (!activePool) return;

  try {
    await activePool.end();
  } catch (error) {
    console.error('Error closing database pool:', error.message);
  } finally {
    globalThis.__propioxDbPool = null;
    globalThis.__propioxPoolShutdownRegistered = false;
  }
}

export const testConnection = async () => {
  try {
    const activePool = await ensurePool();
    const connection = await activePool.getConnection();
    console.log(`Database connected (pool limit: ${connectionLimit})`);
    connection.release();
    return true;
  } catch (error) {
    if (isPoolExhaustedError(error)) {
      console.error(
        'Database connection failed: RDS max connections reached. Waiting and retrying cleanup...'
      );
      await closePool();
      await new Promise((resolve) => setTimeout(resolve, 2000));
      const retryKilled = await cleanupIdleSessions(10);
      if (retryKilled > 0) {
        console.log(`Retry cleanup: released ${retryKilled} idle session(s)`);
      }
      try {
        const activePool = await ensurePool();
        const connection = await activePool.getConnection();
        console.log(`Database connected after cleanup (pool limit: ${connectionLimit})`);
        connection.release();
        return true;
      } catch {
        console.error(
          'Still at connection limit. Stop ALL backend terminals (Ctrl+C), wait 30s, run: npm run db:cleanup, then start ONE backend.'
        );
      }
    } else {
      console.error('Database connection failed:', error.message);
    }
    return false;
  }
};

export const query = async (sql, params = [], attempt = 0) => {
  try {
    const activePool = await ensurePool();
    const [results] = await activePool.execute(sql, params);
    return results;
  } catch (error) {
    if (error.code === 'PROTOCOL_CONNECTION_LOST' && attempt < 1) {
      await new Promise((resolve) => setTimeout(resolve, 250));
      return query(sql, params, attempt + 1);
    }

    if (isPoolExhaustedError(error) && attempt < 1) {
      const killed = await cleanupIdleSessions(10);
      if (killed > 0) {
        console.warn(`Query retry: cleaned ${killed} idle DB session(s)`);
      }
      await new Promise((resolve) => setTimeout(resolve, 1000));
      return query(sql, params, attempt + 1);
    }

    if (isPoolExhaustedError(error)) {
      console.error('Query error: RDS connection limit reached');
    } else {
      console.error('Query error:', error.message);
    }
    throw error;
  }
};

export const queryOne = async (sql, params = []) => {
  const results = await query(sql, params);
  return results[0] || null;
};

function sanitizeBindValue(value) {
  return value === undefined ? null : value;
}

export const insert = async (table, data) => {
  const entries = Object.entries(data).filter(([, value]) => value !== undefined);
  const keys = entries.map(([key]) => key);
  const values = entries.map(([, value]) => sanitizeBindValue(value));
  const placeholders = keys.map(() => '?').join(', ');

  const sql = `INSERT INTO ${table} (${keys.join(', ')}) VALUES (${placeholders})`;
  const result = await query(sql, values);
  return result.insertId;
};

export const update = async (table, data, where, whereParams = []) => {
  const entries = Object.entries(data).filter(([, value]) => value !== undefined);
  if (entries.length === 0) return 0;

  const keys = entries.map(([key]) => key);
  const values = entries.map(([, value]) => sanitizeBindValue(value));
  const setClause = keys.map((key) => `${key} = ?`).join(', ');

  const sql = `UPDATE ${table} SET ${setClause} WHERE ${where}`;
  const result = await query(sql, [...values, ...whereParams]);
  return result.affectedRows;
};

export const remove = async (table, where, whereParams = []) => {
  const sql = `DELETE FROM ${table} WHERE ${where}`;
  const result = await query(sql, whereParams);
  return result.affectedRows;
};

export const paginate = async (table, options = {}) => {
  const {
    page = 1,
    items = 10,
    where = '1=1',
    whereParams = [],
    orderBy = 'created_at DESC',
    select = '*',
  } = options;

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const itemsNum = Math.min(500, Math.max(1, parseInt(items, 10) || 10));
  const offset = (pageNum - 1) * itemsNum;

  const countSql = `SELECT COUNT(*) as total FROM ${table} WHERE ${where}`;
  const countResult = await query(countSql, whereParams);
  const total = Number(countResult[0]?.total ?? 0);

  const safeLimit = Number(itemsNum);
  const safeOffset = Number(offset);
  const dataSql = `SELECT ${select} FROM ${table} WHERE ${where} ORDER BY ${orderBy} LIMIT ${safeLimit} OFFSET ${safeOffset}`;
  const results = await query(dataSql, whereParams);

  return {
    results,
    pagination: {
      page: pageNum,
      items: itemsNum,
      count: total,
      pages: itemsNum ? Math.ceil(total / itemsNum) : 0,
    },
  };
};

export default { ensurePool, query, queryOne, closePool };
