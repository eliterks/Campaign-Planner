import { mkdirSync } from "node:fs";
import { hashPassword } from "@/auth/password";
import { SCHEMA } from "./schema";

/** The few operations we need, satisfied by both node-postgres and PGlite. */
export interface Queryable {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
}
export interface Db extends Queryable {
  transaction<T>(work: (tx: Queryable) => Promise<T>): Promise<T>;
  close(): Promise<void>;
}

async function connectPostgres(url: string): Promise<Db & { exec(sql: string, tx: Queryable): Promise<void> }> {
  const { Pool } = await import("pg");
  const pool = new Pool({ connectionString: url, max: 5 });
  const wrap = (client: { query: (sql: string, params?: unknown[]) => Promise<{ rows: unknown[] }> }): Queryable => ({
    async query<T>(sql: string, params?: unknown[]) {
      return (await client.query(sql, params)).rows as T[];
    },
  });
  return {
    ...wrap(pool),
    async transaction(work) {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const result = await work(wrap(client));
        await client.query("COMMIT");
        return result;
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      } finally {
        client.release();
      }
    },
    async exec(sql, tx) {
      await tx.query(sql); // node-postgres runs several statements when there are no parameters
    },
    close: () => pool.end(),
  };
}

/** Embedded Postgres: in memory when `dir` is omitted (tests), on disk otherwise. */
async function connectPglite(dir?: string): Promise<Db & { exec(sql: string, tx: Queryable): Promise<void> }> {
  const { PGlite } = await import("@electric-sql/pglite");
  if (dir) mkdirSync(dir, { recursive: true });
  const pg = await PGlite.create(dir);
  type Runner = Pick<typeof pg, "query" | "exec">;
  const runners = new WeakMap<Queryable, Runner>();
  const wrap = (runner: Runner): Queryable => {
    const q: Queryable = {
      async query<T>(sql: string, params?: unknown[]) {
        return (await runner.query<T>(sql, params)).rows;
      },
    };
    runners.set(q, runner);
    return q;
  };
  return {
    ...wrap(pg),
    transaction: (work) => pg.transaction((tx) => work(wrap(tx))),
    async exec(sql, tx) {
      await runners.get(tx)!.exec(sql);
    },
    close: () => pg.close(),
  };
}

export const DEMO_USERS = [
  { email: "marketing@example.edu", name: "Maya Marketing", role: "marketing" },
  { email: "advisor@example.edu", name: "Arun Advisor", role: "advisor" },
] as const;

export const demoPassword = () => process.env.SEED_PASSWORD || "demo-pass-123";

export async function createDb(options: { url?: string; dir?: string } = {}): Promise<Db> {
  const db = options.url ? await connectPostgres(options.url) : await connectPglite(options.dir);
  await db.transaction(async (tx) => {
    // Stops two cold-starting servers from creating tables at the same moment.
    await tx.query("SELECT pg_advisory_xact_lock(727001)");
    await db.exec(SCHEMA, tx);
    for (const user of DEMO_USERS) {
      await tx.query(
        "INSERT INTO users (email, name, role, password_hash) VALUES ($1, $2, $3, $4) ON CONFLICT (email) DO NOTHING",
        [user.email, user.name, user.role, hashPassword(demoPassword())],
      );
    }
  });
  return db;
}

// Kept on globalThis so Next.js hot reload does not open a second embedded database.
const store = globalThis as unknown as { plannerDb?: Promise<Db> };

export function getDb(): Promise<Db> {
  const url = process.env.DATABASE_URL;
  if (!url && process.env.VERCEL) {
    throw new Error("DATABASE_URL is required on Vercel: files written there do not persist.");
  }
  store.plannerDb ??= createDb({ url, dir: url ? undefined : (process.env.PGLITE_DIR ?? ".data/pglite") }).catch((error) => {
    store.plannerDb = undefined;
    throw error;
  });
  return store.plannerDb;
}

/** Tests inject their own in-memory database. */
export function setDb(db: Db): void {
  store.plannerDb = Promise.resolve(db);
}
