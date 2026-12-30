import { briefSchema } from "@/domain/brief";
import { plannerRoute, readBody } from "@/http/handler";
import { createCampaign, listCampaigns } from "@/services/campaigns";

export const GET = plannerRoute(async ({ db, user }) => listCampaigns(db, user));
export const POST = plannerRoute(async ({ req, db, user }) => createCampaign(db, user, await readBody(req, briefSchema)));
