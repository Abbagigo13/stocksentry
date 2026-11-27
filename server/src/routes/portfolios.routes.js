import { Router } from "express";
import { z } from "zod";
import { and, asc, count, desc, eq } from "drizzle-orm";
import { requireAuth } from "../middleware/auth.js";
import { requireOwnedPortfolio } from "../services/access.js";

import { db } from "../db/index.js";
import { portfolios, holdings } from "../db/schema.js";
import { notFound, conflict } from "../utils/errors.js";
import { requireStock, findStock } from "../services/tokenizedStocks.js";
import { valueHoldings } from "../services/valuation.js";
import {
  validate,
  idParams,
  pageQuery,
  pageMeta,
  symbolSchema,
} from "../utils/validate.js";

const router = Router();
router.use(requireAuth);

const createPortfolio = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(2000).optional(),
  currency: z.string().trim().toUpperCase().length(3).default("USD"),
});

const updatePortfolio = createPortfolio
  .partial()
  .extend({ status: z.enum(["active", "archived"]).optional() })
  .refine((v) => Object.keys(v).length > 0, "Provide at least one field.");

const createHolding = z
  .object({
  symbol: symbolSchema.optional(),
  contractAddress: z
    .string()
    .regex(/^0x[0-9a-fA-F]{40}$/, "Invalid contract address")
    .optional(),
  companyName: z.string().trim().max(200).optional(),
  quantity: z.coerce.number().positive().max(1e12),
  averageCost: z.coerce.number().min(0).max(1e9),
  })
  .refine((v) => v.symbol || v.contractAddress, {
    message: "Provide a symbol or a contractAddress.",
  });

const listQuery = pageQuery.extend({
  status: z.enum(["active", "archived"]).optional(),
});

const requirePortfolio = requireOwnedPortfolio;

/* PORTFOLIOS */

router.get("/", validate({ query: listQuery }), async (req, res) => {
  const { page, limit, status } = req.valid.query;
  const where = and(
    eq(portfolios.ownerAddress, req.user.address),
    status ? eq(portfolios.status, status) : undefined
  );

  const [rows, [{ total }]] = await Promise.all([
    db
      .select()
      .from(portfolios)
      .where(where)
      .orderBy(desc(portfolios.createdAt))
      .limit(limit)
      .offset((page - 1) * limit),
    db.select({ total: count() }).from(portfolios).where(where),
  ]);

  res.json({
    success: true,
    data: rows,
    meta: pageMeta({ page, limit }, total),
  });
});

router.post("/", validate({ body: createPortfolio }), async (req, res) => {
  const [row] = await db
    .insert(portfolios)
    .values({ ...req.valid.body, ownerAddress: req.user.address })
    .returning();
  res.status(201).json({ success: true, data: row });
});

router.get("/:id", validate({ params: idParams }), async (req, res) => {
  const portfolio = await requirePortfolio(req.valid.params.id, req.user.address);
  const rows = await db
    .select()
    .from(holdings)
    .where(eq(holdings.portfolioId, portfolio.id))
    .orderBy(asc(holdings.symbol));
  const { positions, totals } = await valueHoldings(rows);

  res.json({
    success: true,
    data: { ...portfolio, holdings: positions, valuation: totals },
  });
});

router.patch(
  "/:id",
  validate({ params: idParams, body: updatePortfolio }),
  async (req, res) => {
    const [row] = await db
      .update(portfolios)
      .set({ ...req.valid.body, updatedAt: new Date() })
      .where(
        and(
          eq(portfolios.id, req.valid.params.id),
          eq(portfolios.ownerAddress, req.user.address)
        )
      )
      .returning();

    if (!row) throw notFound("Portfolio");
    res.json({ success: true, data: row });
  }
);

router.delete("/:id", validate({ params: idParams }), async (req, res) => {
  const [row] = await db
    .delete(portfolios)
    .where(
      and(
        eq(portfolios.id, req.valid.params.id),
        eq(portfolios.ownerAddress, req.user.address)
      )
    )
    .returning({ id: portfolios.id });

  if (!row) throw notFound("Portfolio");
  res.json({ success: true, data: { id: row.id, deleted: true } });
});

/* HOLDINGS (nested) */

router.get(
  "/:id/holdings",
  validate({ params: idParams }),
  async (req, res) => {
    await requirePortfolio(req.valid.params.id, req.user.address);
    const rows = await db
      .select()
      .from(holdings)
      .where(eq(holdings.portfolioId, req.valid.params.id))
      .orderBy(asc(holdings.symbol));

    res.json({ success: true, data: rows });
  }
);

router.post(
  "/:id/holdings",
  validate({ params: idParams, body: createHolding }),
  async (req, res) => {
    const portfolioId = req.valid.params.id;
    await requirePortfolio(portfolioId, req.user.address);

    const { quantity, averageCost, contractAddress, ...rest } = req.valid.body;

    // Linking a tokenized stock fills in symbol/name and enables NAV valuation.
    // An explicit address must exist; a bare ticker links on a best-effort basis.
    const stock = contractAddress
      ? await requireStock(contractAddress)
      : await findStock(rest.symbol);
    const linked = stock
      ? {
          contractAddress: stock.contractAddress,
          symbol: stock.symbol,
          companyName: rest.companyName ?? stock.name,
        }
      : {};
    Object.assign(rest, linked);

    const [existing] = await db
      .select({ id: holdings.id })
      .from(holdings)
      .where(
        and(
          eq(holdings.portfolioId, portfolioId),
          eq(holdings.symbol, rest.symbol)
        )
      );

    if (existing) {
      throw conflict(
        `${rest.symbol} is already in this portfolio. Use PATCH /api/v1/holdings/${existing.id}.`
      );
    }

    const [row] = await db
      .insert(holdings)
      .values({
        portfolioId,
        ...rest,
        quantity: String(quantity),
        averageCost: String(averageCost),
      })
      .returning();

    res.status(201).json({ success: true, data: row });
  }
);

export default router;
