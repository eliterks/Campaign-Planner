import type { Issue } from "@/domain/types";

export type AuditRef = { action: string; entity: string; entityId?: number; campaignId?: number; details?: object };

/** An expected refusal. `audit`, when set, records the attempt after any rollback. */
export class AppError extends Error {
  constructor(
    public status: number,
    message: string,
    public issues?: Issue[],
    public audit?: AuditRef,
  ) {
    super(message);
  }
}
