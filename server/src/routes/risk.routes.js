import { Router } from "express";
import { z } from "zod";
import { and, count, desc, eq } from "drizzle-orm";
import { notFound } from "../utils/errors.js";

import { db } from "../db/index.js";
import { holdings, portfolios, riskAssessments } from "../db/schema.js";
import { requireAuth } from "../middleware/auth.js";
import { requireOwnedPortfolio } from "../services/access.js";
import {
  validate,
  idParams,
  pageQuery,
  pageMeta,
} from "../utils/validate.js";
import { assessHoldings, RISK_POLICY } from "../services/risk.js";
import { valueHoldings } from "../services/valuation.js";
import { recordDecision } from "../services/ledger.js";

const router = Router();
router.use(requireAuth);

const listQuery = pageQuery.extend({ portfolioId: z.string().uuid().optional() });
const createAssessment = z.object({ portfolioId: z.string().uuid() });

/** Runs an assessment, stores it and writes it to the ledger. Shared with the agent runner. */
export async function runRiskAssessment(portfolioId, agentName = null, owner) {
  const portfolio = await requireOwnedPortfolio(portfolioId, owner);

  const rows = await db
    .select()
    .from(holdings)
    .where(eq(holdings.portfolioId, portfolioId));

  const { positions, totals } = await valueHoldings(rows);
  const result = assessHoldings(positions, totals.valuationBasis);

  const [assessment] = await db
    .insert(riskAssessments)
    .values({
      portfolioId,
      riskScore: String(result.riskScore),
      riskLevel: result.riskLevel,
      summary: result.summary,
      metrics: result.metrics,
      checks: result.checks,
    })
    .returning();

  const decision = await recordDecision({
    recordType: "risk_assessment",
    title: `Risk assessment: ${portfolio.name}`,
    description: result.summary,
    agentName,
    ownerAddress: owner,
    payload: {
      assessmentId: assessment.id,
      portfolioId,
      riskScore: result.riskScore,
      riskLevel: result.riskLevel,
      metrics: result.metrics,
      checks: result.checks,
      policy: RISK_POLICY,
    },
  });

  return { assessment, decision };
}

router.get("/policy", (req, res) => {
  res.json({ success: true, data: RISK_POLICY });
});

router.get("/", validate({ query: listQuery }), async (req, res) => {
  const { page, limit, portfolioId } = req.valid.query;
  const where = and(
    eq(portfolios.ownerAddress, req.user.address),
    portfolioId ? eq(riskAssessments.portfolioId, portfolioId) : undefined
  );

  const [rows, [{ total }]] = await Promise.all([
    db
      .select({ a: riskAssessments })
      .from(riskAssessments)
      .innerJoin(portfolios, eq(riskAssessments.portfolioId, portfolios.id))
      .where(where)
      .orderBy(desc(riskAssessments.createdAt))
      .limit(limit)
      .offset((page - 1) * limit),
    db
      .select({ total: count() })
      .from(riskAssessments)
      .innerJoin(portfolios, eq(riskAssessments.portfolioId, portfolios.id))
      .where(where),
  ]);

  res.json({
    success: true,
    data: rows.map((r) => r.a),
    meta: pageMeta({ page, limit }, total),
  });
});

router.post(
  "/assessments",
  validate({ body: createAssessment }),
  async (req, res) => {
    const { assessment, decision } = await runRiskAssessment(
      req.valid.body.portfolioId,
      null,
      req.user.address
    );

    res.status(201).json({
      success: true,
      data: { ...assessment, ledgerRecordId: decision.id },
    });
  }
);

router.get(
  "/assessments/:id",
  validate({ params: idParams }),
  async (req, res) => {
    const [row] = await db
      .select({ a: riskAssessments })
      .from(riskAssessments)
      .innerJoin(portfolios, eq(riskAssessments.portfolioId, portfolios.id))
      .where(
        and(
          eq(riskAssessments.id, req.valid.params.id),
          eq(portfolios.ownerAddress, req.user.address)
        )
      );

    if (!row) throw notFound("Risk assessment");
    res.json({ success: true, data: row.a });
  }
);

export default router;
