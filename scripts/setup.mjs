// Creates .env with a fresh session secret. Tables and demo users are created on first start.
import { randomBytes } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";

if (existsSync(".env")) {
  console.log(".env already exists, leaving it unchanged.");
} else {
  writeFileSync(".env", `SESSION_SECRET=${randomBytes(32).toString("hex")}\n# DATABASE_URL=\n# ANTHROPIC_API_KEY=\n`);
  console.log("Created .env. Start the app with: npm run dev");
}
