import { z } from "zod";
import { SESSION_COOKIE, userFromToken } from "@/auth/session";
import { getDb, type Db } from "@/db";
import type { User } from "@/domain/types";
import { writeAudit } from "@/services/audit";
import { AppError } from "@/services/errors";
import { assertMarketing } from "@/services/roles";

type RouteContext = { params: Promise<Record<string, string>> };
type Input = { req: Request; db: Db; params: Record<string, string> };

export function readCookie(req: Request, name: string): string | undefined {
  const pairs = (req.headers.get("cookie") ?? "").split(/;\s*/);
  return pairs.find((p) => p.startsWith(`${name}=`))?.slice(name.length + 1);
}

/** Blocks cross-site form posts; the session cookie is also SameSite=Lax. */
function assertSameOrigin(req: Request) {
  if (req.method === "GET") return;
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (origin && host && new URL(origin).host !== host) throw new AppError(403, "Cross-site request refused");
}

export async function readBody<T>(req: Request, schema: z.ZodType<T>): Promise<T> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    throw new AppError(400, "Send a JSON body");
  }
  return schema.parse(body);
}

export function idParam(value: string): number {
  if (!/^[1-9]\d{0,8}$/.test(value)) throw new AppError(404, "Not found");
  return Number(value);
}

async function toResponse(db: Db | null, userId: number | null, error: unknown): Promise<Response> {
  if (error instanceof z.ZodError) {
    const issues = error.issues.map((i) => ({ field: i.path.join("."), rule: "format", message: i.message }));
    return Response.json({ error: issues[0]?.message ?? "Invalid input", issues }, { status: 422 });
  }
  if (error instanceof AppError) {
    if (error.audit && db) await writeAudit(db, userId, error.audit);
    return Response.json({ error: error.message, issues: error.issues }, { status: error.status });
  }
  console.error(error);
  return Response.json({ error: "Something went wrong" }, { status: 500 });
}

/** For routes anyone may call. */
export function publicRoute(run: (input: Input) => Promise<Response>) {
  return async (req: Request, context: RouteContext): Promise<Response> => {
    let db: Db | null = null;
    try {
      assertSameOrigin(req);
      db = await getDb();
      return await run({ req, db, params: await context.params });
    } catch (error) {
      return toResponse(db, null, error);
    }
  };
}

/** For planner routes: 401 without a session, 403 unless the role is marketing. */
export function plannerRoute(run: (input: Input & { user: User }) => Promise<unknown>) {
  return async (req: Request, context: RouteContext): Promise<Response> => {
    let db: Db | null = null;
    let user: User | null = null;
    try {
      assertSameOrigin(req);
      db = await getDb();
      user = await userFromToken(db, readCookie(req, SESSION_COOKIE));
      if (!user) throw new AppError(401, "Sign in first");
      assertMarketing(user);
      const result = await run({ req, db, user, params: await context.params });
      return Response.json(result ?? { ok: true });
    } catch (error) {
      return toResponse(db, user?.id ?? null, error);
    }
  };
}
