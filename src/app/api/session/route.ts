import { z } from "zod";
import { verifyPassword } from "@/auth/password";
import { createToken, SESSION_COOKIE, SESSION_SECONDS } from "@/auth/session";
import { publicRoute, readBody } from "@/http/handler";
import { writeAudit } from "@/services/audit";
import { AppError } from "@/services/errors";

const credentials = z.strictObject({ email: z.string().trim().toLowerCase().max(200), password: z.string().max(200) });

function cookie(req: Request, value: string, maxAge: number) {
  // Hosts terminate TLS in front of the app and report it in this header.
  const secure = req.headers.get("x-forwarded-proto")?.startsWith("https") ? "; Secure" : "";
  return `${SESSION_COOKIE}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

export const POST = publicRoute(async ({ req, db }) => {
  const { email, password } = await readBody(req, credentials);
  const [user] = await db.query<{ id: number; hash: string }>("SELECT id, password_hash AS hash FROM users WHERE email = $1", [email]);
  if (!user || !verifyPassword(password, user.hash)) {
    throw new AppError(401, "Wrong email or password", undefined, { action: "login.failed", entity: "session", details: { email } });
  }
  await writeAudit(db, user.id, { action: "login", entity: "session" });
  return Response.json({ ok: true }, { headers: { "set-cookie": cookie(req, createToken(user.id), SESSION_SECONDS) } });
});

export const DELETE = publicRoute(async ({ req }) => Response.json({ ok: true }, { headers: { "set-cookie": cookie(req, "", 0) } }));
