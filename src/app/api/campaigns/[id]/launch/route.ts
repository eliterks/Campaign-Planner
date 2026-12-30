import { z } from "zod";
import { idParam, plannerRoute, readBody } from "@/http/handler";
import { launchCampaign } from "@/services/launch";

const input = z.strictObject({
  confirm: z.boolean(),
  seen: z.array(z.strictObject({ id: z.number().int(), version: z.number().int() })).max(50),
});

export const POST = plannerRoute(async ({ req, db, user, params }) => launchCampaign(db, user, idParam(params.id), await readBody(req, input)));
