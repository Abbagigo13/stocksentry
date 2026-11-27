import { Router } from "express";
import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { requireAuth } from "../middleware/auth.js";

import { db } from "../db/index.js";
import { holdings, portfolios } from "../db/schema.js";
import { notFound } from "../utils/errors.js";
import { validate, idParams } from "../utils/validate.js";

const router = Router();
router.use(requireAuth);

/** A holding is reachable only through a portfolio the caller owns. */
async function requireOwnedHolding(id, owner) {
  const [row] = await db
    .select({ id: holdings.id })
    .from(holdings)
    .innerJoin(portfolios, eq(holdings.portfolioId, portfolios.id))
    .where(and(eq(holdings.id, id), eq(portfolios.ownerAddress, owner)));
  if (!row) throw notFound("Holding");
}

const updateHolding = z
  .object({
    companyName: z.string().trim().max(200),
    quantity: z.coerce.number().positive().max(1e12),
    averageCost: z.coerce.number().min(0).max(1e9),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Provide at least one field.");

router.patch(
  "/:id",
  validate({ params: idParams, body: updateHolding }),
  async (req, res) => {
    await requireOwnedHolding(req.valid.params.id, req.user.address);
    const { quantity, averageCost, ...rest } = req.valid.body;

    const values = { ...rest, updatedAt: new Date() };
    if (quantity !== undefined) values.quantity = String(quantity);
    if (averageCost !== undefined) values.averageCost = String(averageCost);

    const [row] = await db
      .update(holdings)
      .set(values)
      .where(eq(holdings.id, req.valid.params.id))
      .returning();

    if (!row) throw notFound("Holding");
    res.json({ success: true, data: row });
  }
);

router.delete("/:id", validate({ params: idParams }), async (req, res) => {
  await requireOwnedHolding(req.valid.params.id, req.user.address);
  const [row] = await db
    .delete(holdings)
    .where(eq(holdings.id, req.valid.params.id))
    .returning({ id: holdings.id });

  if (!row) throw notFound("Holding");
  res.json({ success: true, data: { id: row.id, deleted: true } });
});

export default router;
