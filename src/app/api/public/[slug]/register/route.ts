import { publicRoute, readBody } from "@/http/handler";
import { register, registrationSchema } from "@/services/public";

export const POST = publicRoute(async ({ req, db, params }) => {
  await register(db, params.slug, await readBody(req, registrationSchema));
  return Response.json({ ok: true });
});
