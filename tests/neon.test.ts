import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, afterEach, describe, expect, it } from "vitest";
import { createToken, readToken } from "@/auth/session";
import { createDb, DEMO_USERS, type Db } from "@/db";

/** Read key=value pairs from .env.local without mutating process.env globally. */
function readEnvLocal(): Record<string, string> {
  const envPath = join(process.cwd(), ".env.local");
  if (!existsSync(envPath)) return {};
  const out: Record<string, string> = {};
  for (const rawLine of readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    const val = line.slice(eq + 1).trim().replace(/^(['"])(.*)\1$/, "$2");
    if (val) out[key] = val;
  }
  return out;
}

const localEnv = readEnvLocal();
const databaseUrl = process.env.DATABASE_URL || localEnv.DATABASE_URL;
const configuredSecret = process.env.SESSION_SECRET || localEnv.SESSION_SECRET;

describe.skipIf(!databaseUrl)("Neon Postgres instance", () => {
  let db: Db | undefined;

  afterAll(async () => {
    await db?.close();
  });

  it("connects, initializes schema, and queries demo users", async () => {
    db = await createDb({ url: databaseUrl });
    const [info] = await db.query<{ db: string }>("SELECT current_database() AS db");
    expect(info.db).toBeTruthy();

    const users = await db.query<{ email: string; role: string }>(
      "SELECT email, role FROM users ORDER BY email",
    );
    const expectedEmails = DEMO_USERS.map((u) => u.email).sort();
    expect(users.map((u) => u.email)).toEqual(expect.arrayContaining(expectedEmails));
  });

  it("rolls back failed transactions without persisting changes", async () => {
    if (!db) db = await createDb({ url: databaseUrl });
    const probeEmail = `rollback-probe-${Date.now()}@example.edu`;

    await expect(
      db.transaction(async (tx) => {
        await tx.query(
          "INSERT INTO users (email, name, role, password_hash) VALUES ($1, $2, $3, $4)",
          [probeEmail, "Probe", "marketing", "unused"],
        );
        throw new Error("intentional rollback");
      }),
    ).rejects.toThrow("intentional rollback");

    const found = await db.query<{ email: string }>("SELECT email FROM users WHERE email = $1", [probeEmail]);
    expect(found).toHaveLength(0);
  });
});

describe("SESSION_SECRET configuration", () => {
  const prevSecret = process.env.SESSION_SECRET;
  const prevNodeEnv = process.env.NODE_ENV;

  afterEach(() => {
    if (prevSecret === undefined) delete process.env.SESSION_SECRET;
    else process.env.SESSION_SECRET = prevSecret;

    if (prevNodeEnv === undefined) delete (process.env as Record<string, string | undefined>).NODE_ENV;
    else (process.env as Record<string, string | undefined>).NODE_ENV = prevNodeEnv;
  });

  it("is configured with sufficient length", () => {
    expect(configuredSecret, "SESSION_SECRET should be set in env or .env.local").toBeTruthy();
    expect(configuredSecret!.length).toBeGreaterThanOrEqual(32);
  });

  it("signs and verifies session tokens using SESSION_SECRET", () => {
    process.env.SESSION_SECRET = configuredSecret;
    const token = createToken(42);
    expect(readToken(token)).toBe(42);

    // Changing the secret invalidates tokens signed by the previous secret.
    process.env.SESSION_SECRET = "a-completely-different-secret-value-for-test";
    expect(readToken(token)).toBeNull();
  });

  it("throws in production if SESSION_SECRET is missing", () => {
    delete process.env.SESSION_SECRET;
    (process.env as Record<string, string | undefined>).NODE_ENV = "production";
    expect(() => createToken(1)).toThrow("Set SESSION_SECRET");
  });
});
