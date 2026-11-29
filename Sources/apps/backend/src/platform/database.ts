import { Pool, PoolConfig } from 'pg';

let sharedPool: Pool | null = null;

/**
 * Returns the singleton PostgreSQL connection pool.
 * Consolidates connections across all repositories to prevent connection exhaustion,
 * enable socket reuse, and reduce query latency.
 */
export function getDatabasePool(customConfig?: PoolConfig): Pool {
  if (!sharedPool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error('DATABASE_URL is required to initialize database pool');
    }
    const useSsl =
      process.env.PG_SSL === 'true' ||
      connectionString.includes('sslmode=require');

    sharedPool = new Pool({
      connectionString,
      max: Number(process.env.PG_POOL_MAX || 20),
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000,
      ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
      ...customConfig,
    });

    sharedPool.on('error', (err) => {
      console.error('Unexpected error on idle PostgreSQL client:', err);
    });
  }
  return sharedPool;
}

/**
 * Safely closes the shared PostgreSQL pool during application shutdown.
 */
export async function closeDatabasePool(): Promise<void> {
  if (sharedPool) {
    const pool = sharedPool;
    sharedPool = null;
    await pool.end();
  }
}
