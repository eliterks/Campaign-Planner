import { z } from "zod";
import { briefSchema } from "@/domain/brief";
import { idParam, plannerRoute, readBody } from "@/http/handler";
import { getCampaign, updateBrief } from "@/services/campaigns";

const change = z.strictObject({ version: z.number().int(), brief: briefSchema });

export const GET = plannerRoute(async ({ db, user, params }) => getCampaign(db, user, idParam(params.id)));
export const PATCH = plannerRoute(async ({ req, db, user, params }) => {
  const { version, brief } = await readBody(req, change);
  await updateBrief(db, user, idParam(params.id), version, brief);
});
