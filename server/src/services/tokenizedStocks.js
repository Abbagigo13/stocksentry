import { eq, ilike, max, or, sql } from "drizzle-orm";

import { db } from "../db/index.js";
import { tokenizedStocks } from "../db/schema.js";
import { env } from "../config/env.js";
import { AppError } from "../utils/errors.js";

const ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/;

/**
 * Pulls every record from the public Tokenized Stocks API (read-only, no key)
 * and upserts it. Pagination follows `next_page_token` until it is omitted.
 */
export async function syncTokenizedStocks() {
  const tokens = [];
  let pageToken;

  do {
    const url = new URL(env.TOKENIZED_STOCKS_API_URL);
    url.searchParams.set("page_size", "500");
    if (pageToken) url.searchParams.set("page_token", pageToken);

    let res;
    try {
      res = await fetch(url, { signal: AbortSignal.timeout(15000) });
    } catch (err) {
      throw new AppError(
        503,
        "PROVIDER_ERROR",
        `Tokenized Stocks API is unreachable: ${err.message}`
      );
    }

    if (!res.ok) {
      throw new AppError(
        503,
        "PROVIDER_ERROR",
        `Tokenized Stocks API returned HTTP ${res.status}.`
      );
    }

    const body = await res.json();
    tokens.push(...(body.tokens ?? []));
    pageToken = body.next_page_token;
  } while (pageToken);

  const now = new Date();
  const rows = tokens.map((t) => ({
    contractAddress: t.contract_address.toLowerCase(),
    symbol: t.symbol,
    name: t.name,
    description: t.description ?? null,
    decimals: t.decimals,
    isin: t.isin ?? null,
    adgmIsin: t.adgm_isin ?? null,
    multiplier: String(t.multiplier ?? 1),
    totalSupply: t.total_supply === undefined ? null : String(t.total_supply),
    navPrice: t.nav_price === undefined ? null : String(t.nav_price),
    navPriceUpdatedAt: t.nav_price_updated_at
      ? new Date(t.nav_price_updated_at)
      : null,
    iconUrl: t.icon_url ?? null,
    firstMintDate: t.first_mint_date ? new Date(t.first_mint_date) : null,
    syncedAt: now,
  }));

  for (let i = 0; i < rows.length; i += 100) {
    await db
      .insert(tokenizedStocks)
      .values(rows.slice(i, i + 100))
      .onConflictDoUpdate({
        target: tokenizedStocks.contractAddress,
        set: {
          symbol: sql`excluded.symbol`,
          name: sql`excluded.name`,
          description: sql`excluded.description`,
          decimals: sql`excluded.decimals`,
          isin: sql`excluded.isin`,
          adgmIsin: sql`excluded.adgm_isin`,
          multiplier: sql`excluded.multiplier`,
          totalSupply: sql`excluded.total_supply`,
          navPrice: sql`excluded.nav_price`,
          navPriceUpdatedAt: sql`excluded.nav_price_updated_at`,
          iconUrl: sql`excluded.icon_url`,
          firstMintDate: sql`excluded.first_mint_date`,
          syncedAt: sql`excluded.synced_at`,
        },
      });
  }

  return { synced: rows.length, withNav: rows.filter((r) => r.navPrice).length };
}

/** Resolve by contract address (preferred) or by symbol / ticker. */
export async function findStock(ref) {
  const value = String(ref).trim();

  if (ADDRESS_RE.test(value)) {
    const [row] = await db
      .select()
      .from(tokenizedStocks)
      .where(eq(tokenizedStocks.contractAddress, value.toLowerCase()));
    return row ?? null;
  }

  // "NVDA" and "NVDAc" both resolve to the Coinbase tokenized NVDA.
  const [row] = await db
    .select()
    .from(tokenizedStocks)
    .where(
      or(
        ilike(tokenizedStocks.symbol, value),
        ilike(tokenizedStocks.symbol, `${value}c`)
      )
    )
    .limit(1);

  return row ?? null;
}

export async function requireStock(ref) {
  const stock = await findStock(ref);
  if (!stock) {
    throw new AppError(
      404,
      "RESOURCE_NOT_FOUND",
      `No tokenized stock matches "${ref}". Run POST /api/v1/market/sync if the catalog is empty.`
    );
  }
  return stock;
}

/** NAV freshness. NAV only updates on deviation or heartbeat, so age matters. */
export function navFreshness(stock, now = Date.now()) {
  if (stock.navPrice == null || !stock.navPriceUpdatedAt) {
    return { hasNav: false, stale: null, ageSeconds: null };
  }

  const ageSeconds = Math.max(
    0,
    Math.floor((now - new Date(stock.navPriceUpdatedAt).getTime()) / 1000)
  );

  return {
    hasNav: true,
    ageSeconds,
    stale: ageSeconds > env.NAV_STALE_HOURS * 3600,
  };
}

/** Public shape of a stock (no long description unless asked). */
export function presentStock(stock, { withDescription = false } = {}) {
  const { description, ...rest } = stock;
  return {
    ...rest,
    ...(withDescription ? { description } : {}),
    nav: navFreshness(stock),
  };
}

/**
 * Keeps the catalog (and its NAV prices) fresh without anyone pressing sync:
 * refreshes at startup when the data is missing or old, then on an interval.
 * A failed refresh keeps the previous data and is retried on the next tick.
 */
export function startCatalogRefresh({ intervalMs = 5 * 60 * 1000 } = {}) {
  const refresh = async (reason) => {
    try {
      const [{ syncedAt }] = await db.select({ syncedAt: max(tokenizedStocks.syncedAt) }).from(tokenizedStocks);
      const age = syncedAt ? Date.now() - new Date(syncedAt).getTime() : Infinity;
      if (reason === "startup" && age < intervalMs) return;

      const result = await syncTokenizedStocks();
      console.log(`Catalog refreshed: ${result.synced} tokens, ${result.withNav} with NAV.`);
    } catch (err) {
      console.error("Catalog refresh failed:", err.message);
    }
  };

  refresh("startup");
  const timer = setInterval(() => refresh("interval"), intervalMs);
  timer.unref();
  return () => clearInterval(timer);
}
