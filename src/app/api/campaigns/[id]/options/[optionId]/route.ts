import { z } from "zod";
import { idParam, plannerRoute, readBody } from "@/http/handler";
import { updateOption } from "@/services/campaigns";

const change = z.strictObject({
  version: z.number().int(),
  selected: z.boolean().optional(),
  budgetCents: z.number().int().min(0).max(100_000_000).optional(),
});

export const PATCH = plannerRoute(async ({ req, db, user, params }) => {
  const { version, ...fields } = await readBody(req, change);
  await updateOption(db, user, idParam(params.id), idParam(params.optionId), version, fields);
});
