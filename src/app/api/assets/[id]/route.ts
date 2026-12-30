import { z } from "zod";
import { idParam, plannerRoute, readBody } from "@/http/handler";
import { editAsset } from "@/services/assets";

export const PATCH = plannerRoute(async ({ req, db, user, params }) => {
  const { version, content } = await readBody(req, z.strictObject({ version: z.number().int(), content: z.unknown() }));
  await editAsset(db, user, idParam(params.id), version, content);
});
