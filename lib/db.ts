import type { Pool as PgPool } from "pg";

type Row = Record<string, unknown>;
interface Database {
  query<T extends Row = Row>(sql: string, params?: unknown[]): Promise<T[]>;
}

const SCHEMA = [
  `create table if not exists imports (
    id serial primary key,
    filename text not null,
    sha256 text not null,
    status text not null check (status in ('waiting', 'accepted', 'discarded', 'rolled_back')),
    created_at timestamptz not null default now()
  )`,
  // The same file can't be in play twice, even if two people upload it at once.
  `create unique index if not exists imports_live_file on imports (sha256) where status in ('waiting', 'accepted')`,
  `create table if not exists raw_rows (
    import_id int not null references imports (id),
    row_no int not null,
    data jsonb not null,
    primary key (import_id, row_no)
  )`,
  `create table if not exists decisions (
    id serial primary key,
    item_key text not null,
    title text not null,
    payload jsonb not null,
    reviewer text not null,
    note text not null default '',
    created_at timestamptz not null default now(),
    undone_at timestamptz
  )`,
  `create unique index if not exists decisions_live_item on decisions (item_key) where undone_at is null`,
];

async function connect(): Promise<Database> {
  const url = process.env.DATABASE_URL;
  let db: Database;
  if (url) {
    const { Pool } = await import("pg");
    const pool: PgPool = new Pool({ connectionString: url, max: 3 });
    db = { query: async (sql, params) => (await pool.query(sql, params)).rows as never };
  } else if (process.env.VERCEL) {
    // Serverless disks are wiped between requests. Failing is better than quietly losing data.
    throw new Error("DATABASE_URL is not set. Add a Postgres database to this project and redeploy.");
  } else {
    const { mkdirSync } = await import("node:fs");
    const { PGlite } = await import("@electric-sql/pglite");
    const dir = process.env.LOCAL_DATA_DIR ?? "./.data";
    if (!dir.startsWith("memory:")) mkdirSync(dir, { recursive: true });
    const lite = new PGlite(dir);
    db = { query: async (sql, params) => (await lite.query(sql, params)).rows as never };
  }
  for (const statement of SCHEMA) await db.query(statement);
  return db;
}

// Kept on globalThis so dev-server reloads don't open a second connection.
const holder = globalThis as unknown as { housekeepingDb?: Promise<Database> };

export function database(): Promise<Database> {
  holder.housekeepingDb ??= connect().catch((error) => {
    holder.housekeepingDb = undefined;
    throw error;
  });
  return holder.housekeepingDb;
}
