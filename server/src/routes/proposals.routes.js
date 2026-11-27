import { Router } from "express";
import { z } from "zod";
import { and, count, desc, eq } from "drizzle-orm";

import { db } from "../db/index.js";
import {
  holdings,
  portfolioProposals,
  portfolios,
  tokenizedStocks,
} from "../db/schema.js";
import { AppError, notFound } from "../utils/errors.js";
import { requireAuth } from "../middleware/auth.js";
import { validate, idParams, pageQuery, pageMeta } from "../utils/validate.js";
import { recordDecision } from "../services/ledger.js";
import {
  PROPOSAL_TTL_MINUTES,
  holdingsBasisHash,
} from "../services/portfolioAgent.js";

const router = Router();
router.use(requireAuth);

/** 404 unless the proposal belongs to a portfolio the caller owns. */
async function requireOwnedProposal(id, owner) {
  const [row] = await db
    .select({ id: portfolioProposals.id })
    .from(portfolioProposals)
    .innerJoin(portfolios, eq(portfolioProposals.portfolioId, portfolios.id))
    .where(and(eq(portfolioProposals.id, id), eq(portfolios.ownerAddress, owner)));
  if (!row) throw notFound("Proposal");
}

const listQuery = pageQuery.extend({
  portfolioId: z.string().uuid().optional(),
  status: z.enum(["pending", "approved", "rejected"]).optional(),
});

const decisionBody = z.object({
  note: z.string().trim().max(500).optional(),
});

/** Adds the derived `expired` flag (pending and older than the TTL). */
export function presentProposal(p) {
  const ageMs = Date.now() - new Date(p.createdAt).getTime();
  const expired = p.status === "pending" && ageMs > PROPOSAL_TTL_MINUTES * 60_000;
  return {
    ...p,
    expired,
    canApprove: p.status === "pending" && !expired && p.policyPassed,
    expiresAt: new Date(new Date(p.createdAt).getTime() + PROPOSAL_TTL_MINUTES * 60_000),
  };
}

const num = (v) => Number(v);
const fix = (n, dp) => Number(n.toFixed(dp));

/**
 * Applies approved trades to the tracked holdings (a simulation: nothing is
 * placed anywhere). Runs inside the caller's transaction.
 */
async function applyTrades(tx, proposal, rows) {
  const bySymbol = new Map(
    rows.map((h) => [h.contractAddress?.toLowerCase() ?? h.symbol, h])
  );

  for (const t of proposal.trades) {
    const key = t.contractAddress?.toLowerCase() ?? t.symbol;
    const row = bySymbol.get(key);

    if (t.action === "sell") {
      if (!row || num(row.quantity) + 1e-9 < t.quantity) {
        throw new AppError(
          409,
          "STALE_PROPOSAL",
          `${t.symbol} no longer has enough quantity to sell.`
        );
      }
      const left = fix(num(row.quantity) - t.quantity, 8);
      if (left <= 1e-8) {
        await tx.delete(holdings).where(eq(holdings.id, row.id));
      } else {
        await tx
          .update(holdings)
          .set({ quantity: String(left), updatedAt: new Date() })
          .where(eq(holdings.id, row.id));
      }
      continue;
    }

    // buy
    if (row) {
      const q0 = num(row.quantity);
      const newQty = fix(q0 + t.quantity, 8);
      const avg = fix((q0 * num(row.averageCost) + t.quantity * t.navPrice) / newQty, 6);
      await tx
        .update(holdings)
        .set({ quantity: String(newQty), averageCost: String(avg), updatedAt: new Date() })
        .where(eq(holdings.id, row.id));
    } else {
      const [stock] = await tx
        .select()
        .from(tokenizedStocks)
        .where(eq(tokenizedStocks.contractAddress, t.contractAddress.toLowerCase()));

      await tx.insert(holdings).values({
        portfolioId: proposal.portfolioId,
        symbol: t.symbol,
        contractAddress: t.contractAddress.toLowerCase(),
        companyName: stock?.name ?? null,
        quantity: String(fix(t.quantity, 8)),
        averageCost: String(fix(t.navPrice, 6)),
      });
    }
  }
}

router.get("/", validate({ query: listQuery }), async (req, res) => {
  const { page, limit, portfolioId, status } = req.valid.query;
  const where = and(
    eq(portfolios.ownerAddress, req.user.address),
    portfolioId ? eq(portfolioProposals.portfolioId, portfolioId) : undefined,
    status ? eq(portfolioProposals.status, status) : undefined
  );

  const [rows, [{ total }]] = await Promise.all([
    db
      .select({ p: portfolioProposals })
      .from(portfolioProposals)
      .innerJoin(portfolios, eq(portfolioProposals.portfolioId, portfolios.id))
      .where(where)
      .orderBy(desc(portfolioProposals.createdAt))
      .limit(limit)
      .offset((page - 1) * limit),
    db
      .select({ total: count() })
      .from(portfolioProposals)
      .innerJoin(portfolios, eq(portfolioProposals.portfolioId, portfolios.id))
      .where(where),
  ]);

  res.json({
    success: true,
    data: rows.map((r) => presentProposal(r.p)),
    meta: pageMeta({ page, limit }, total),
  });
});

router.get("/:id", validate({ params: idParams }), async (req, res) => {
  await requireOwnedProposal(req.valid.params.id, req.user.address);
  const [row] = await db
    .select()
    .from(portfolioProposals)
    .where(eq(portfolioProposals.id, req.valid.params.id));

  if (!row) throw notFound("Proposal");
  res.json({ success: true, data: presentProposal(row) });
});

router.post(
  "/:id/approve",
  validate({ params: idParams, body: decisionBody }),
  async (req, res) => {
    const { note } = req.valid.body;
    await requireOwnedProposal(req.valid.params.id, req.user.address);

    const result = await db.transaction(async (tx) => {
      const [p] = await tx
        .select()
        .from(portfolioProposals)
        .where(eq(portfolioProposals.id, req.valid.params.id))
        .for("update");

      if (!p) throw notFound("Proposal");

      if (p.status !== "pending") {
        throw new AppError(409, "CONFLICT", `This proposal was already ${p.status}.`);
      }
      if (!presentProposal(p).canApprove) {
        throw new AppError(
          422,
          p.policyPassed ? "PROPOSAL_EXPIRED" : "POLICY_FAILED",
          p.policyPassed
            ? `This proposal is older than ${PROPOSAL_TTL_MINUTES} minutes. Run the Portfolio Agent again.`
            : "This proposal does not pass the risk policy, so it cannot be approved."
        );
      }

      const rows = await tx
        .select()
        .from(holdings)
        .where(eq(holdings.portfolioId, p.portfolioId))
        .for("update");

      if (holdingsBasisHash(rows) !== p.basisHash) {
        throw new AppError(
          409,
          "STALE_PROPOSAL",
          "The portfolio changed after this proposal was made. Run the Portfolio Agent again."
        );
      }

      await applyTrades(tx, p, rows);

      const decision = await recordDecision(
        {
          recordType: "portfolio",
          title: "Rebalance approved",
          description: note ?? "Approved by the portfolio owner.",
          agentName: null,
          ownerAddress: req.user.address,
          payload: {
            proposalId: p.id,
            portfolioId: p.portfolioId,
            decision: "approved",
            note: note ?? null,
            trades: p.trades,
            proposalLedgerRecordId: p.ledgerRecordId,
            simulation: true,
          },
        },
        tx
      );

      const [updated] = await tx
        .update(portfolioProposals)
        .set({
          status: "approved",
          decisionNote: note ?? null,
          decidedAt: new Date(),
          decisionRecordId: decision.id,
        })
        .where(eq(portfolioProposals.id, p.id))
        .returning();

      return updated;
    });

    res.json({ success: true, data: presentProposal(result) });
  }
);

router.post(
  "/:id/reject",
  validate({ params: idParams, body: decisionBody }),
  async (req, res) => {
    const { note } = req.valid.body;
    await requireOwnedProposal(req.valid.params.id, req.user.address);

    const result = await db.transaction(async (tx) => {
      const [p] = await tx
        .select()
        .from(portfolioProposals)
        .where(eq(portfolioProposals.id, req.valid.params.id))
        .for("update");

      if (!p) throw notFound("Proposal");
      if (p.status !== "pending") {
        throw new AppError(409, "CONFLICT", `This proposal was already ${p.status}.`);
      }

      const decision = await recordDecision(
        {
          recordType: "portfolio",
          title: "Rebalance rejected",
          description: note ?? "Rejected by the portfolio owner.",
          ownerAddress: req.user.address,
          payload: {
            proposalId: p.id,
            portfolioId: p.portfolioId,
            decision: "rejected",
            note: note ?? null,
            proposalLedgerRecordId: p.ledgerRecordId,
          },
        },
        tx
      );

      const [updated] = await tx
        .update(portfolioProposals)
        .set({
          status: "rejected",
          decisionNote: note ?? null,
          decidedAt: new Date(),
          decisionRecordId: decision.id,
        })
        .where(eq(portfolioProposals.id, p.id))
        .returning();

      return updated;
    });

    res.json({ success: true, data: presentProposal(result) });
  }
);

export default router;
