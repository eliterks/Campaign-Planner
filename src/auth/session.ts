import { createHmac, timingSafeEqual } from "node:crypto";
import type { Db } from "@/db";
import type { User } from "@/domain/types";

export const SESSION_COOKIE = "planner_session";
export const SESSION_SECONDS = 8 * 60 * 60;

function secret(): string {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  if (process.env.NODE_ENV === "production") throw new Error("Set SESSION_SECRET (run `npm run setup` locally)");
  return "development-only-secret";
}

const sign = (payload: string) => createHmac("sha256", secret()).update(payload).digest("base64url");

export function createToken(userId: number, now = Date.now()): string {
  const payload = Buffer.from(JSON.stringify({ userId, expires: now + SESSION_SECONDS * 1000 })).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

export function readToken(token: string | undefined, now = Date.now()): number | null {
  const [payload, signature] = token?.split(".") ?? [];
  if (!payload || !signature) return null;
  const expected = Buffer.from(sign(payload));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  const { userId, expires } = JSON.parse(Buffer.from(payload, "base64url").toString());
  return expires > now ? userId : null;
}

/** The role is read from the database each time, never trusted from the cookie. */
export async function userFromToken(db: Db, token: string | undefined): Promise<User | null> {
  const id = readToken(token);
  if (!id) return null;
  const [user] = await db.query<User>("SELECT id, email, name, role FROM users WHERE id = $1", [id]);
  return user ?? null;
}
