import Link from "next/link";
import type { ReactNode } from "react";
import type { User } from "@/domain/types";
import { SignOut } from "./sign-out";

export function Shell({ user, children }: { user: User; children: ReactNode }) {
  return (
    <>
      <header className="topbar">
        <Link href="/" className="brand">
          Connected University <span>Campaign Planner</span>
        </Link>
        {user.role === "marketing" && (
          <nav>
            <Link href="/">Campaigns</Link>
            <Link href="/assistant">Assistant</Link>
            <Link href="/activity">Activity</Link>
          </nav>
        )}
        <div className="who">
          {user.name}
          <SignOut />
        </div>
      </header>
      <main>{children}</main>
    </>
  );
}
