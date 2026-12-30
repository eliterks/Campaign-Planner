import { z } from "zod";
import { idParam, plannerRoute, readBody } from "@/http/handler";
import { regenerateAsset } from "@/services/assets";

export const POST = plannerRoute(async ({ req, db, user, params }) => {
  const { version } = await readBody(req, z.strictObject({ version: z.number().int() }));
  await regenerateAsset(db, user, idParam(params.id), version);
});
