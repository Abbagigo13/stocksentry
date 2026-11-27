import { Router } from "express";
import { z } from "zod";
import { count, desc, eq, and } from "drizzle-orm";

import { db } from "../db/index.js";
import { researchReports } from "../db/schema.js";
import { notFound } from "../utils/errors.js";
import { requireAuth } from "../middleware/auth.js";
import {
  validate,
  idParams,
  pageQuery,
  pageMeta,
  symbolSchema,
} from "../utils/validate.js";
import { recordDecision } from "../services/ledger.js";

const router = Router();
router.use(requireAuth);

const listQuery = pageQuery.extend({
  symbol: symbolSchema.optional(),
  status: z.enum(["pending", "processing", "completed", "failed"]).optional(),
});

const createReport = z.object({
  symbol: symbolSchema,
  companyName: z.string().trim().max(200).optional(),
  summary: z.string().trim().max(5000).optional(),
  thesis: z.string().trim().max(20000).optional(),
  analysis: z.record(z.string(), z.unknown()).optional(),
  sources: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(300),
        url: z.string().url().optional(),
        publishedAt: z.string().optional(),
      })
    )
    .max(50)
    .optional(),
  overallScore: z.coerce.number().min(0).max(100).optional(),
});

router.get("/", validate({ query: listQuery }), async (req, res) => {
  const { page, limit, symbol, status } = req.valid.query;
  const where = and(
    eq(researchReports.ownerAddress, req.user.address),
    symbol ? eq(researchReports.symbol, symbol) : undefined,
    status ? eq(researchReports.status, status) : undefined
  );

  const [rows, [{ total }]] = await Promise.all([
    db
      .select()
      .from(researchReports)
      .where(where)
      .orderBy(desc(researchReports.createdAt))
      .limit(limit)
      .offset((page - 1) * limit),
    db.select({ total: count() }).from(researchReports).where(where),
  ]);

  res.json({
    success: true,
    data: rows,
    meta: pageMeta({ page, limit }, total),
  });
});

/**
 * Creates a research report. A report that arrives with a thesis or summary
 * is stored as `completed` and written to the Decision Ledger; otherwise it is
 * `pending` until a research agent (not connected yet) fills it in.
 */
router.post("/", validate({ body: createReport }), async (req, res) => {
  const { overallScore, ...body } = req.valid.body;
  const completed = Boolean(body.thesis || body.summary);

  const [row] = await db
    .insert(researchReports)
    .values({
      ...body,
      ownerAddress: req.user.address,
      overallScore: overallScore === undefined ? null : String(overallScore),
      status: completed ? "completed" : "pending",
      completedAt: completed ? new Date() : null,
    })
    .returning();

  if (completed) {
    await recordDecision({
      recordType: "research",
      title: `Research report: ${row.symbol}`,
      description: row.summary,
      symbol: row.symbol,
      ownerAddress: req.user.address,
      payload: {
        reportId: row.id,
        thesis: row.thesis,
        summary: row.summary,
        sources: row.sources,
        overallScore: row.overallScore,
      },
    });
  }

  res.status(201).json({ success: true, data: row });
});

router.get("/:id", validate({ params: idParams }), async (req, res) => {
  const [row] = await db
    .select()
    .from(researchReports)
    .where(
      and(
        eq(researchReports.id, req.valid.params.id),
        eq(researchReports.ownerAddress, req.user.address)
      )
    );

  if (!row) throw notFound("Research report");
  res.json({ success: true, data: row });
});

export default router;
