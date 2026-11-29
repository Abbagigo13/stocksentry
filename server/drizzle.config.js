
import "dotenv/config";
import { defineConfig } from "drizzle-kit";

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL is required for Drizzle migrations.");
}

// Hosted databases (Supabase, Neon) require TLS. Add it to the URL when DATABASE_SSL is on.
const url = new URL(process.env.DATABASE_URL);
if (process.env.DATABASE_SSL === "true" && !url.searchParams.has("sslmode")) {
  url.searchParams.set("sslmode", "require");
}

export default defineConfig({
  schema: "./src/db/schema.js",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url: url.toString(),
  },
  strict: true,
  verbose: true,
});
