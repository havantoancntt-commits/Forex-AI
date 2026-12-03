import { Pool, PoolConfig, QueryResult } from 'pg';
import fs from 'fs';
import path from 'path';

export interface DatabaseStatus {
  isConfigured: boolean;
  isConnected: boolean;
  status: 'CONNECTED' | 'DATABASE_UNAVAILABLE' | 'CONNECTING' | 'ERROR';
  connectionDetails?: {
    host?: string;
    port?: number;
    database?: string;
    user?: string;
    ssl?: boolean;
  };
  poolStats?: {
    totalCount: number;
    idleCount: number;
    waitingCount: number;
  };
  lastError?: string;
  schemaVersion?: string;
}

export class InstitutionalPostgresDatabase {
  private pool: Pool | null = null;
  private isConnected = false;
  private isConfiguredFlag = false;
  private lastError: string | null = null;
  private connectionDetails: DatabaseStatus['connectionDetails'] = {};

  constructor() {
    this.checkConfiguration();
  }

  private checkConfiguration() {
    const connStr = process.env.DATABASE_URL || process.env.POSTGRES_URL;
    const host = process.env.PGHOST;
    this.isConfiguredFlag = Boolean(connStr || host);

    if (this.isConfiguredFlag) {
      if (connStr) {
        try {
          const url = new URL(connStr);
          this.connectionDetails = {
            host: url.hostname,
            port: parseInt(url.port || '5432', 10),
            database: url.pathname.replace(/^\//, ''),
            user: url.username,
            ssl: connStr.includes('sslmode=require') || connStr.includes('ssl=true'),
          };
        } catch {
          this.connectionDetails = { host: 'Configured via DATABASE_URL' };
        }
      } else {
        this.connectionDetails = {
          host: process.env.PGHOST,
          port: parseInt(process.env.PGPORT || '5432', 10),
          database: process.env.PGDATABASE,
          user: process.env.PGUSER,
          ssl: process.env.PGSSLMODE === 'require',
        };
      }
    }
  }

  public getPool(): Pool | null {
    if (!this.pool && this.isConfiguredFlag) {
      this.initPool();
    }
    return this.pool;
  }

  private initPool(): Pool | null {
    if (!this.isConfiguredFlag) return null;

    try {
      const connStr = process.env.DATABASE_URL || process.env.POSTGRES_URL;
      const isProd = process.env.NODE_ENV === 'production';
      
      // Institutional TLS Configuration
      let sslConfig: any = undefined;
      const caCert = process.env.PGSSLROOTCERT || process.env.CA_CERT;
      const allowInsecureTls = process.env.PG_ALLOW_INSECURE_TLS === 'true';

      if (isProd && !connStr?.includes('localhost')) {
        sslConfig = {
          rejectUnauthorized: !allowInsecureTls,
          ca: caCert ? (fs.existsSync(caCert) ? fs.readFileSync(caCert, 'utf8') : caCert) : undefined,
        };
      } else if (process.env.PGSSLMODE === 'require' || connStr?.includes('sslmode=require')) {
        sslConfig = {
          rejectUnauthorized: isProd ? !allowInsecureTls : false,
          ca: caCert ? (fs.existsSync(caCert) ? fs.readFileSync(caCert, 'utf8') : caCert) : undefined,
        };
      }

      const config: PoolConfig = connStr
        ? {
            connectionString: connStr,
            ssl: sslConfig,
            max: 20,
            idleTimeoutMillis: 30000,
            connectionTimeoutMillis: 5000,
            query_timeout: 8000,
            statement_timeout: 8000,
          }
        : {
            host: process.env.PGHOST || 'localhost',
            port: parseInt(process.env.PGPORT || '5432', 10),
            database: process.env.PGDATABASE || 'forex_ai',
            user: process.env.PGUSER || 'postgres',
            password: process.env.PGPASSWORD || '',
            ssl: sslConfig,
            max: 20,
            idleTimeoutMillis: 30000,
            connectionTimeoutMillis: 5000,
            query_timeout: 8000,
            statement_timeout: 8000,
          };

      this.pool = new Pool(config);

      this.pool.on('error', (err) => {
        console.error('[PostgreSQL Pool] Unexpected error on idle client:', err);
        this.isConnected = false;
        this.lastError = err.message;
      });

      return this.pool;
    } catch (err: any) {
      this.isConnected = false;
      this.lastError = err.message;
      return null;
    }
  }

  public isConfigured(): boolean {
    return this.isConfiguredFlag;
  }

  public isPostgresActive(): boolean {
    return this.isConnected && this.isConfiguredFlag;
  }

  public async connect(): Promise<boolean> {
    if (!this.isConfiguredFlag) {
      this.isConnected = false;
      return false;
    }

    const pool = this.getPool();
    if (!pool) {
      this.isConnected = false;
      return false;
    }

    try {
      const client = await pool.connect();
      const res = await client.query('SELECT NOW() as current_time, current_database() as db_name, version()');
      client.release();

      this.isConnected = true;
      this.lastError = null;
      console.log(`[PostgreSQL] Connected to ${res.rows[0].db_name} at ${res.rows[0].current_time}`);
      return true;
    } catch (err: any) {
      this.isConnected = false;
      this.lastError = err.message;
      console.warn(`[PostgreSQL] Connection attempt failed: ${err.message}. System running with local database.`);
      return false;
    }
  }

  public async query<T = any>(text: string, params: any[] = []): Promise<QueryResult<T>> {
    const pool = this.getPool();
    if (!this.isConnected || !pool) {
      throw new Error('DATABASE_UNAVAILABLE: PostgreSQL is not connected or DATABASE_URL is not configured.');
    }
    return pool.query<T>(text, params);
  }

  public async withTransaction<T>(callback: (client: any) => Promise<T>): Promise<T> {
    const pool = this.getPool();
    if (!this.isConnected || !pool) {
      throw new Error('DATABASE_UNAVAILABLE: PostgreSQL is not connected or DATABASE_URL is not configured.');
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const result = await callback(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  /**
   * Execute query with strict transaction-scoped Row-Level Security (RLS) context
   * Guarantees app.current_user_id is localized strictly to this transaction.
   */
  public async withUserTransaction<T>(userId: string, callback: (client: any) => Promise<T>): Promise<T> {
    if (!userId || typeof userId !== 'string' || userId.trim() === '') {
      throw new Error('INVALID_TENANT_CONTEXT: userId is required for authenticated database transaction.');
    }

    const pool = this.getPool();
    if (!this.isPostgresActive() || !pool) {
      throw new Error('DATABASE_UNAVAILABLE: PostgreSQL is not connected or active.');
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query("SELECT set_config('app.current_user_id', $1, true)", [userId.trim()]);
      const result = await callback(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  public async initializeSchema(): Promise<boolean> {
    if (!this.isConfiguredFlag) return false;

    const connected = await this.connect();
    if (!connected) return false;

    try {
      const dbDir = path.join(process.cwd(), 'server', 'infrastructure', 'database');
      const schemaPath = path.join(dbDir, 'schema.sql');
      if (fs.existsSync(schemaPath)) {
        const sql = fs.readFileSync(schemaPath, 'utf8');
        await this.query(sql);
      }

      const migrationsDir = path.join(dbDir, 'migrations');
      if (fs.existsSync(migrationsDir)) {
        const migrationFiles = fs
          .readdirSync(migrationsDir)
          .filter(f => f.endsWith('.up.sql'))
          .sort();
        for (const file of migrationFiles) {
          const migSql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
          await this.query(migSql);
        }
      }

      console.log('[PostgreSQL] Database schema, migrations & RLS policies verified successfully.');
      return true;
    } catch (err: any) {
      this.lastError = err.message;
      console.error('[PostgreSQL] Schema initialization error:', err);
      return false;
    }
  }

  public getStatus(): DatabaseStatus {
    const status: DatabaseStatus['status'] = !this.isConfiguredFlag
      ? 'DATABASE_UNAVAILABLE'
      : this.isConnected
      ? 'CONNECTED'
      : 'ERROR';

    return {
      isConfigured: this.isConfiguredFlag,
      isConnected: this.isConnected,
      status,
      connectionDetails: this.isConfiguredFlag ? this.connectionDetails : undefined,
      poolStats: this.pool
        ? {
            totalCount: this.pool.totalCount,
            idleCount: this.pool.idleCount,
            waitingCount: this.pool.waitingCount,
          }
        : undefined,
      lastError: this.lastError || undefined,
      schemaVersion: '2.4.0 (Institutional RLS Multi-Tenant)',
    };
  }

  public async close(): Promise<void> {
    if (this.pool) {
      await this.pool.end();
      this.pool = null;
      this.isConnected = false;
    }
  }
}

export const postgresBridge = new InstitutionalPostgresDatabase();
export const pgStorage = postgresBridge;
