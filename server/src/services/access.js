import { and, eq } from "drizzle-orm";

import { db } from "../db/index.js";
import { portfolios } from "../db/schema.js";
import { notFound } from "../utils/errors.js";

/**
 * Loads a portfolio only if `owner` owns it. A portfolio that exists but
 * belongs to someone else is reported as not found, so ids cannot be probed.
 */
export async function requireOwnedPortfolio(id, owner) {
  const [row] = await db
    .select()
    .from(portfolios)
    .where(and(eq(portfolios.id, id), eq(portfolios.ownerAddress, owner)));

  if (!row) throw notFound("Portfolio");
  return row;
}
