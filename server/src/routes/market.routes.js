import { Router } from "express";
import { z } from "zod";
import { and, asc, count, desc, ilike, isNotNull, max, or, sql } from "drizzle-orm";

import { db } from "../db/index.js";
import { tokenizedStocks } from "../db/schema.js";
import { AppError } from "../utils/errors.js";
import { requireAuth } from "../middleware/auth.js";
import { syncLimiter } from "../middleware/rateLimit.js";
import { getTokenIcon } from "../services/tokenIcons.js";
import { validate, pageQuery, pageMeta } from "../utils/validate.js";
import {
  syncTokenizedStocks,
  requireStock,
  navFreshness,
  presentStock,
} from "../services/tokenizedStocks.js";

const router = Router();

const refParams = z.object({ ref: z.string().trim().min(1).max(60) });

const listQuery = pageQuery.extend({
  limit: z.coerce.number().int().min(1).max(500).default(50),
  // supply: most tokens issued first. nav: priced tokens first. name: A to Z.
  sort: z.enum(["supply", "nav", "name"]).default("nav"),
  q: z.string().trim().max(60).optional(),
  hasNav: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
});

/** Re-sync the catalog from the Tokenized Stocks API. */
router.post("/sync", requireAuth, syncLimiter, async (req, res) => {
  const result = await syncTokenizedStocks();
  res.json({ success: true, data: result });
});

const bySupply = sql`${tokenizedStocks.totalSupply} desc nulls last`;

function orderFor(sort) {
  if (sort === "name") return [asc(tokenizedStocks.name)];
  if (sort === "supply") return [bySupply, asc(tokenizedStocks.symbol)];
  return [desc(isNotNull(tokenizedStocks.navPrice)), bySupply, asc(tokenizedStocks.symbol)];
}

/** Catalog totals for landing pages and dashboards. */
router.get("/summary", async (req, res) => {
  const [row] = await db
    .select({
      tokens: count(),
      withNav: count(tokenizedStocks.navPrice),
      withSupply: sql`count(*) filter (where ${tokenizedStocks.totalSupply} > 0)`.mapWith(Number),
      navUpdatedAt: max(tokenizedStocks.navPriceUpdatedAt),
      syncedAt: max(tokenizedStocks.syncedAt),
    })
    .from(tokenizedStocks);

  res.json({ success: true, data: row });
});

router.get("/stocks", validate({ query: listQuery }), async (req, res) => {
  const { page, limit, q, hasNav, sort } = req.valid.query;

  const where = and(
    q
      ? or(
          ilike(tokenizedStocks.symbol, `%${q}%`),
          ilike(tokenizedStocks.name, `%${q}%`)
        )
      : undefined,
    hasNav ? isNotNull(tokenizedStocks.navPrice) : undefined
  );

  const [rows, [{ total }]] = await Promise.all([
    db
      .select()
      .from(tokenizedStocks)
      .where(where)
      .orderBy(...orderFor(sort))
      .limit(limit)
      .offset((page - 1) * limit),
    db.select({ total: count() }).from(tokenizedStocks).where(where),
  ]);

  res.json({
    success: true,
    data: rows.map((r) => presentStock(r)),
    meta: pageMeta({ page, limit }, total),
  });
});

/** Stock by contract address (preferred) or ticker. Includes description. */
/** Token logo, served from this API so browsers will draw it. Public and cacheable. */
router.get("/icons/:address", async (req, res) => {
  const address = String(req.params.address);
  if (!/^0x[0-9a-fA-F]{40}$/.test(address)) throw new AppError(404, "NOT_FOUND", "No icon for this token.");
  const icon = await getTokenIcon(address);
  if (!icon) throw new AppError(404, "NOT_FOUND", "No icon for this token.");
  res.set({
    "Content-Type": icon.type,
    "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
    "Cross-Origin-Resource-Policy": "cross-origin",
    "Content-Security-Policy": "default-src 'none'; sandbox",
  });
  res.send(icon.buffer);
});

router.get("/stocks/:ref", validate({ params: refParams }), async (req, res) => {
  const stock = await requireStock(req.valid.params.ref);
  res.json({
    success: true,
    data: presentStock(stock, { withDescription: true }),
  });
});

/**
 * NAV reference quote. This is a Chainlink-based NAV/reference value, not a
 * live bid/ask, and it holds its last value outside market hours.
 */
router.get("/quote/:ref", validate({ params: refParams }), async (req, res) => {
  const stock = await requireStock(req.valid.params.ref);
  const nav = navFreshness(stock);

  if (!nav.hasNav) {
    throw new AppError(
      404,
      "RESOURCE_NOT_FOUND",
      `${stock.symbol} has no published NAV price.`
    );
  }

  res.json({
    success: true,
    data: {
      contractAddress: stock.contractAddress,
      symbol: stock.symbol,
      name: stock.name,
      navPrice: Number(stock.navPrice),
      updatedAt: stock.navPriceUpdatedAt,
      ageSeconds: nav.ageSeconds,
      stale: nav.stale,
      multiplier: Number(stock.multiplier),
      kind: "nav_reference",
      note: "NAV reference value, not an execution price.",
    },
  });
});

router.get("/company/:ref", validate({ params: refParams }), async (req, res) => {
  const stock = await requireStock(req.valid.params.ref);
  res.json({
    success: true,
    data: {
      contractAddress: stock.contractAddress,
      symbol: stock.symbol,
      name: stock.name,
      description: stock.description,
      isin: stock.isin,
      adgmIsin: stock.adgmIsin,
      iconUrl: stock.iconUrl,
      firstMintDate: stock.firstMintDate,
    },
  });
});

router.get("/history/:ref", validate({ params: refParams }), () => {
  throw new AppError(
    501,
    "NOT_IMPLEMENTED",
    "Price history is not available: the Tokenized Stocks API publishes only the latest NAV."
  );
});

export default router;
