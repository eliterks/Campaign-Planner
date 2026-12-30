import { idParam, plannerRoute } from "@/http/handler";
import { listAudit } from "@/services/audit";

export const GET = plannerRoute(async ({ db, params }) => listAudit(db, idParam(params.id)));
