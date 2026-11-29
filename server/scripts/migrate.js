// Applies the SQL migrations in ./drizzle. Used by `npm run db:migrate` locally and in the Render build.
// Unlike the drizzle-kit CLI it prints the real connection error, which matters on hosted builds.
import "dotenv/config";
import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL is not set.");
  process.exit(1);
}

let host = "unknown host";
try {
  const parsed = new URL(url);
  host = `${parsed.hostname}:${parsed.port || "5432"} as ${decodeURIComponent(parsed.username)}`;
} catch {
  console.error("DATABASE_URL is not a valid URL. Check for unencoded special characters in the password.");
  process.exit(1);
}

const sql = postgres(url, {
  max: 1,
  ssl: process.env.DATABASE_SSL === "true" ? "require" : false,
  connect_timeout: 20,
  onnotice: () => {},
});

try {
  console.log(`Applying migrations to ${host} ...`);
  await migrate(drizzle(sql), { migrationsFolder: fileURLToPath(new URL("../drizzle", import.meta.url)) });
  console.log("Migrations applied.");
  await sql.end();
} catch (error) {
  console.error(`Migration failed: ${error.code ?? ""} ${error.message}`.trim());
  if (error.cause) console.error(`Cause: ${error.cause.message ?? error.cause}`);
  await sql.end({ timeout: 1 }).catch(() => {});
  process.exit(1);
}
