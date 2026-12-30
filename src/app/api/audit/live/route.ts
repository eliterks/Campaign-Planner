import { plannerRoute } from "@/http/handler";
import { auditLiveQuery, getRealtimeServer, isRealtimeConfigured } from "@/realtime/server";
import { AppError } from "@/services/errors";

export const GET = plannerRoute(async () => {
  if (!isRealtimeConfigured()) {
    throw new AppError(503, "Neon Realtime is not configured");
  }
  const realtime = getRealtimeServer();
  return realtime.seal({ query: auditLiveQuery() });
});
