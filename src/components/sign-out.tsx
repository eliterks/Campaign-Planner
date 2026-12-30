"use client";

import { api } from "@/client/api";

export function SignOut() {
  return (
    <button
      className="link"
      onClick={async () => {
        await api("DELETE", "/api/session");
        // Full page load, so nothing rendered for this user stays cached.
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.assign("/login");
      }}
    >
      Sign out
    </button>
  );
}
