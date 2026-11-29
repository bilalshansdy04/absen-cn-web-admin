import { createClient, type Client } from "@libsql/client";
import bcrypt from "bcryptjs";
import crypto from "crypto";

let clientInstance: Client | null = null;
let initPromise: Promise<void> | null = null;

export function getDb(): Client {
  if (!clientInstance) {
    const url = process.env.TURSO_DATABASE_URL || "file:local.db";
    const authToken = process.env.TURSO_AUTH_TOKEN || undefined;
    clientInstance = createClient({
      url,
      authToken,
    });
  }
  return clientInstance;
}

export function getDefaultPassword(_employeeCode?: string): string {
  return "jatim123";
}

export async function ensureDb(): Promise<Client> {
  const db = getDb();
  if (!initPromise) {
    initPromise = (async () => {
      await db.executeMultiple(`
        CREATE TABLE IF NOT EXISTS users (
          id TEXT PRIMARY KEY,
          employee_code TEXT NOT NULL UNIQUE,
          full_name TEXT NOT NULL,
          password_hash TEXT NOT NULL,
          role_code TEXT NOT NULL CHECK (role_code IN ('sys_custodian', 'web_admin', 'fld_office', 'fld_coord', 'fld_member')),
          is_first_login INTEGER NOT NULL DEFAULT 1,
          is_active INTEGER NOT NULL DEFAULT 1,
          deleted_at TEXT,
          created_by TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS attendance_logs (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES users(id),
          attendance_date TEXT NOT NULL,
          check_in_at TEXT,
          check_in_lat REAL,
          check_in_lng REAL,
          check_in_address TEXT,
          check_in_tg_file_id TEXT,
          check_out_at TEXT,
          check_out_lat REAL,
          check_out_lng REAL,
          check_out_address TEXT,
          check_out_tg_file_id TEXT,
          UNIQUE(user_id, attendance_date)
        );

        CREATE INDEX IF NOT EXISTS idx_attendance_date ON attendance_logs(attendance_date);
        CREATE INDEX IF NOT EXISTS idx_attendance_user_date ON attendance_logs(user_id, attendance_date);

        CREATE TABLE IF NOT EXISTS deleted_attendance_logs (
          id TEXT PRIMARY KEY,
          original_log_id TEXT NOT NULL,
          user_id TEXT NOT NULL REFERENCES users(id),
          attendance_date TEXT NOT NULL,
          check_in_at TEXT,
          check_in_lat REAL,
          check_in_lng REAL,
          check_in_address TEXT,
          check_in_tg_file_id TEXT,
          check_out_at TEXT,
          check_out_lat REAL,
          check_out_lng REAL,
          check_out_address TEXT,
          check_out_tg_file_id TEXT,
          deleted_by TEXT NOT NULL,
          deleted_reason TEXT,
          deleted_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE INDEX IF NOT EXISTS idx_deleted_attendance_date ON deleted_attendance_logs(deleted_at);
        CREATE INDEX IF NOT EXISTS idx_deleted_attendance_user ON deleted_attendance_logs(user_id, attendance_date);

        CREATE TABLE IF NOT EXISTS app_settings (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL,
          updated_by TEXT,
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE TABLE IF NOT EXISTS name_change_requests (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES users(id),
          old_name TEXT NOT NULL,
          requested_name TEXT NOT NULL,
          reason TEXT,
          status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED')),
          admin_note TEXT,
          reviewed_by TEXT,
          reviewed_at TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE INDEX IF NOT EXISTS idx_name_req_user ON name_change_requests(user_id, created_at);
        CREATE INDEX IF NOT EXISTS idx_name_req_status ON name_change_requests(status, created_at);

        CREATE TABLE IF NOT EXISTS notifications (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          message TEXT NOT NULL,
          category TEXT NOT NULL DEFAULT 'INFO' CHECK (category IN ('INFO', 'REMINDER', 'IMPORTANT', 'NAME_CHANGE')),
          target_type TEXT NOT NULL CHECK (target_type IN ('ALL', 'SELECTED')),
          created_by TEXT NOT NULL,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        );

        CREATE INDEX IF NOT EXISTS idx_notifications_created ON notifications(created_at);

        CREATE TABLE IF NOT EXISTS notification_targets (
          notification_id TEXT NOT NULL REFERENCES notifications(id),
          user_id TEXT NOT NULL REFERENCES users(id),
          PRIMARY KEY (notification_id, user_id)
        );

        CREATE TABLE IF NOT EXISTS notification_reads (
          notification_id TEXT NOT NULL REFERENCES notifications(id),
          user_id TEXT NOT NULL REFERENCES users(id),
          read_at TEXT NOT NULL DEFAULT (datetime('now')),
          PRIMARY KEY (notification_id, user_id)
        );
      `);

      // Safe migration for existing databases adding deleted_at to users
      try {
        await db.execute("ALTER TABLE users ADD COLUMN deleted_at TEXT");
      } catch {
        // Column already exists
      }

      // Safe migration if users table still has old 3-role CHECK constraint
      const tableMeta = await db.execute(
        "SELECT sql FROM sqlite_master WHERE type='table' AND name='users'"
      );
      const createSql = String(tableMeta.rows[0]?.sql || "");
      if (createSql && !createSql.includes("web_admin")) {
        await db.executeMultiple(`
          PRAGMA foreign_keys=OFF;
          CREATE TABLE users_new (
            id TEXT PRIMARY KEY,
            employee_code TEXT NOT NULL UNIQUE,
            full_name TEXT NOT NULL,
            password_hash TEXT NOT NULL,
            role_code TEXT NOT NULL CHECK (role_code IN ('sys_custodian', 'web_admin', 'fld_office', 'fld_coord', 'fld_member')),
            is_first_login INTEGER NOT NULL DEFAULT 1,
            is_active INTEGER NOT NULL DEFAULT 1,
            deleted_at TEXT,
            created_by TEXT,
            created_at TEXT NOT NULL DEFAULT (datetime('now'))
          );
          INSERT INTO users_new (id, employee_code, full_name, password_hash, role_code, is_first_login, is_active, deleted_at, created_by, created_at)
          SELECT id, employee_code, full_name, password_hash, role_code, is_first_login, is_active, deleted_at, created_by, created_at FROM users;
          DROP TABLE users;
          ALTER TABLE users_new RENAME TO users;
          PRAGMA foreign_keys=ON;
        `);
      }

      const existing = await db.execute("SELECT COUNT(*) as cnt FROM users");
      const count = Number(existing.rows[0]?.cnt ?? 0);

      if (count === 0) {
        const seedCode = (process.env.SEED_CUSTODIAN_CODE || "CUST-001")
          .trim()
          .toUpperCase();
        const seedName = (
          process.env.SEED_CUSTODIAN_NAME || "System Custodian"
        ).trim();
        const defaultPass = getDefaultPassword(seedCode);
        const hash = await bcrypt.hash(defaultPass, 10);

        await db.execute({
          sql: `INSERT INTO users (id, employee_code, full_name, password_hash, role_code, is_first_login, is_active, created_by)
                VALUES (?, ?, ?, ?, 'sys_custodian', 1, 1, 'SYSTEM')`,
          args: [crypto.randomUUID(), seedCode, seedName, hash],
        });
      }
    })().catch((err) => {
      initPromise = null;
      throw err;
    });
  }
  await initPromise;
  return db;
}
