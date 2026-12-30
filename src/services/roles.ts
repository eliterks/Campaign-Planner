import type { User } from "@/domain/types";
import { AppError } from "./errors";

/** Checked in the HTTP wrapper and again in every service, so no caller can skip it. */
export function assertMarketing(user: User): void {
  if (user.role !== "marketing") {
    throw new AppError(403, "Your role does not have access to the campaign planner", undefined, {
      action: "access.denied", entity: "planner", details: { role: user.role },
    });
  }
}
