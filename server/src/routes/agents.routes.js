import { Router } from "express";
import { z } from "zod";
import { count, desc, eq, and } from "drizzle-orm";

import { db } from "../db/index.js";
import { agentRuns } from "../db/schema.js";
import { AppError, notFound } from "../utils/errors.js";
import { requireAuth } from "../middleware/auth.js";
import { agentRunLimiter } from "../middleware/rateLimit.js";
import { validate, idParams, pageQuery, pageMeta } from "../utils/validate.js";
import { runRiskAssessment } from "./risk.routes.js";
import { runResearchAgent } from "../services/researchAgent.js";
import { runPortfolioAgent } from "../services/portfolioAgent.js";

const router = Router();
router.use(requireAuth);

/**
 * Agent registry. `runnable` marks agents with a working implementation.
 * Research, Quant and Portfolio agents need a market data / AI provider and
 * are registered but not yet runnable.
 */
const AGENTS = [
  {
    name: "research_agent",
    label: "Research Agent",
    description:
      "Drafts a structured research report for a tokenized stock from Tokenized Stocks data.",
    runnable: true,
    requires: "A model API key (MODEL_API_KEY, QWEN_API_KEY or GEMINI_API_KEY)",
  },
  {
    name: "quant_agent",
    label: "Quant Agent",
    description: "Evaluates market signals and financial metrics.",
    runnable: false,
    requires: "Historical price data (the Tokenized Stocks API publishes only the latest NAV)",
  },
  {
    name: "portfolio_agent",
    label: "Portfolio Agent",
    description:
      "Proposes a simulated rebalance for a concentrated portfolio. A deterministic engine sizes the trades and Risk Guardian's rules re-check the result.",
    runnable: true,
    requires: "A model API key (optional: falls back to a plain candidate order)",
  },
  {
    name: "risk_guardian",
    label: "Risk Guardian",
    description:
      "Runs concentration and diversification policy checks on a portfolio.",
    runnable: true,
    requires: null,
  },
];

const riskInput = z.object({ portfolioId: z.string().uuid() });
const researchInput = z.object({ symbol: z.string().trim().min(1).max(60) });
const nameParams = z.object({ name: z.enum(AGENTS.map((a) => a.name)) });
const listQuery = pageQuery.extend({
  agentName: z.string().max(100).optional(),
  status: z.enum(["idle", "running", "completed", "failed"]).optional(),
});

router.get("/", async (req, res) => {
  const lastRuns = await Promise.all(
    AGENTS.map(async (a) => {
      const [run] = await db
        .select({
          id: agentRuns.id,
          status: agentRuns.status,
          completedAt: agentRuns.completedAt,
        })
        .from(agentRuns)
        .where(
          and(
            eq(agentRuns.agentName, a.name),
            eq(agentRuns.ownerAddress, req.user.address)
          )
        )
        .orderBy(desc(agentRuns.createdAt))
        .limit(1);
      return run ?? null;
    })
  );

  res.json({
    success: true,
    data: AGENTS.map((a, i) => ({ ...a, lastRun: lastRuns[i] })),
  });
});

router.get("/runs", validate({ query: listQuery }), async (req, res) => {
  const { page, limit, agentName, status } = req.valid.query;
  const where = and(
    eq(agentRuns.ownerAddress, req.user.address),
    agentName ? eq(agentRuns.agentName, agentName) : undefined,
    status ? eq(agentRuns.status, status) : undefined
  );

  const [rows, [{ total }]] = await Promise.all([
    db
      .select()
      .from(agentRuns)
      .where(where)
      .orderBy(desc(agentRuns.createdAt))
      .limit(limit)
      .offset((page - 1) * limit),
    db.select({ total: count() }).from(agentRuns).where(where),
  ]);

  res.json({
    success: true,
    data: rows,
    meta: pageMeta({ page, limit }, total),
  });
});

router.get("/runs/:id", validate({ params: idParams }), async (req, res) => {
  const [row] = await db
    .select()
    .from(agentRuns)
    .where(
      and(
        eq(agentRuns.id, req.valid.params.id),
        eq(agentRuns.ownerAddress, req.user.address)
      )
    );

  if (!row) throw notFound("Agent run");
  res.json({ success: true, data: row });
});

/** Per-agent runners: validate input, do the work, return the output summary. */
const RUNNERS = {
  risk_guardian: {
    task: "Assess portfolio concentration and policy compliance",
    input: riskInput,
    async run({ portfolioId }, agentName, owner) {
      const { assessment, decision } = await runRiskAssessment(portfolioId, agentName, owner);
      return {
        assessmentId: assessment.id,
        ledgerRecordId: decision.id,
        riskScore: assessment.riskScore,
        riskLevel: assessment.riskLevel,
        summary: assessment.summary,
      };
    },
  },
  portfolio_agent: {
    task: "Propose a rebalance for a portfolio",
    input: riskInput,
    async run({ portfolioId }, agentName, owner) {
      const r = await runPortfolioAgent({ portfolioId, agentName, ownerAddress: owner });
      if (!r.proposal) return { noChange: true, summary: r.message };
      return {
        proposalId: r.proposal.id,
        ledgerRecordId: r.ledgerRecord.id,
        policyPassed: r.proposal.policyPassed,
        trades: r.proposal.trades.length,
        riskBefore: r.before.riskScore,
        riskAfter: r.after.riskScore,
        summary: r.proposal.rationale.summary,
      };
    },
  },
  research_agent: {
    task: "Generate a research report for a tokenized stock",
    input: researchInput,
    async run({ symbol }, agentName, owner) {
      const { report, decision } = await runResearchAgent({
        ref: symbol,
        agentName,
        ownerAddress: owner,
      });
      return {
        reportId: report.id,
        ledgerRecordId: decision.id,
        symbol: report.symbol,
        score: report.overallScore,
        signal: report.analysis?.signal,
        confidence: report.analysis?.confidence,
        summary: report.summary,
      };
    },
  },
};

router.post(
  "/:name/run",
  agentRunLimiter,
  validate({ params: nameParams }),
  async (req, res) => {
    const agent = AGENTS.find((a) => a.name === req.valid.params.name);
    const runner = RUNNERS[agent.name];

    if (!agent.runnable || !runner) {
      throw new AppError(
        501,
        "AGENT_NOT_IMPLEMENTED",
        `${agent.label} is not available yet. It requires: ${agent.requires}.`
      );
    }

    const parsed = runner.input.safeParse(req.body ?? {});
    if (!parsed.success) {
      throw new AppError(
        400,
        "VALIDATION_ERROR",
        "The request contains invalid fields.",
        parsed.error.issues.map((i) => ({
          in: "body",
          path: i.path.join("."),
          message: i.message,
        }))
      );
    }

    const [run] = await db
      .insert(agentRuns)
      .values({
        ownerAddress: req.user.address,
        agentName: agent.name,
        task: runner.task,
        status: "running",
        input: parsed.data,
        startedAt: new Date(),
      })
      .returning();

    try {
      const output = await runner.run(parsed.data, agent.name, req.user.address);

      const [done] = await db
        .update(agentRuns)
        .set({ status: "completed", completedAt: new Date(), output })
        .where(eq(agentRuns.id, run.id))
        .returning();

      res.status(201).json({ success: true, data: done });
    } catch (err) {
      await db
        .update(agentRuns)
        .set({ status: "failed", completedAt: new Date(), error: err.message })
        .where(eq(agentRuns.id, run.id));

      throw err;
    }
  }
);

export default router;
