import { plannerRoute } from "@/http/handler";
import { listAudit } from "@/services/audit";

export const GET = plannerRoute(async ({ db }) => listAudit(db));
