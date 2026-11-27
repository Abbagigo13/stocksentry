import { Router } from "express";
import { z } from "zod";
import { and, count, desc, eq } from "drizzle-orm";

import { db } from "../db/index.js";
import { decisionRecords } from "../db/schema.js";
import { notFound } from "../utils/errors.js";
import {
  validate,
  idParams,
  pageQuery,
  pageMeta,
  symbolSchema,
} from "../utils/validate.js";
import { evidenceHash } from "../utils/hash.js";
import { recordDecision } from "../services/ledger.js";
import { requireAuth } from "../middleware/auth.js";
import {
  anchorConfig,
  anchorEnabled,
  confirmAnchor,
  readOnchainAnchor,
} from "../services/anchor.js";

const router = Router();

/** Public chain settings the browser needs to anchor a record. */
router.get("/anchor-config", (req, res) => {
  res.json({ success: true, data: anchorConfig() });
});

router.use(requireAuth);

const recordTypes = [
  "research",
  "risk_assessment",
  "portfolio",
  "quant_analysis",
  "agent_action",
];

const listQuery = pageQuery.extend({
  recordType: z.enum(recordTypes).optional(),
  symbol: symbolSchema.optional(),
});

const createRecord = z.object({
  recordType: z.enum(recordTypes),
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(5000).optional(),
  symbol: symbolSchema.optional(),
  agentName: z.string().trim().max(100).optional(),
  payload: z.record(z.string(), z.unknown()).optional(),
});

function recomputeHash(row) {
  return evidenceHash({
    recordType: row.recordType,
    title: row.title,
    symbol: row.symbol,
    agentName: row.agentName,
    payload: row.payload,
  });
}

router.get("/", validate({ query: listQuery }), async (req, res) => {
  const { page, limit, recordType, symbol } = req.valid.query;
  const where = and(
    eq(decisionRecords.ownerAddress, req.user.address),
    recordType ? eq(decisionRecords.recordType, recordType) : undefined,
    symbol ? eq(decisionRecords.symbol, symbol) : undefined
  );

  const [rows, [{ total }]] = await Promise.all([
    db
      .select()
      .from(decisionRecords)
      .where(where)
      .orderBy(desc(decisionRecords.createdAt))
      .limit(limit)
      .offset((page - 1) * limit),
    db.select({ total: count() }).from(decisionRecords).where(where),
  ]);

  res.json({
    success: true,
    data: rows,
    meta: pageMeta({ page, limit }, total),
  });
});

router.post("/", validate({ body: createRecord }), async (req, res) => {
  const row = await recordDecision({
    ...req.valid.body,
    ownerAddress: req.user.address,
  });
  res.status(201).json({ success: true, data: row });
});

const confirmBody = z.object({
  txHash: z
    .string()
    .regex(/^0x[0-9a-fA-F]{64}$/, "Invalid transaction hash")
    .optional(),
});

/**
 * Records an anchor after the browser sent the transaction. Everything stored
 * is read back from the chain; with no txHash it reconciles from the registry.
 */
router.post(
  "/:id/anchor/confirm",
  validate({ params: idParams, body: confirmBody }),
  async (req, res) => {
    const [row] = await db
      .select()
      .from(decisionRecords)
      .where(
      and(
        eq(decisionRecords.id, req.valid.params.id),
        eq(decisionRecords.ownerAddress, req.user.address)
      )
    );

    if (!row) throw notFound("Decision record");

    if (row.verifiedOnChain) {
      return res.json({ success: true, data: { record: row, alreadyAnchored: true } });
    }

    const { record, builderCodes } = await confirmAnchor(row, req.valid.body.txHash);
    res.json({ success: true, data: { record, builderCodes } });
  }
);

router.get("/:id", validate({ params: idParams }), async (req, res) => {
  const [row] = await db
    .select()
    .from(decisionRecords)
    .where(
      and(
        eq(decisionRecords.id, req.valid.params.id),
        eq(decisionRecords.ownerAddress, req.user.address)
      )
    );

  if (!row) throw notFound("Decision record");

  res.json({
    success: true,
    data: { ...row, integrity: { hashMatches: recomputeHash(row) === row.evidenceHash } },
  });
});

router.get("/:id/verify", validate({ params: idParams }), async (req, res) => {
  const [row] = await db
    .select()
    .from(decisionRecords)
    .where(
      and(
        eq(decisionRecords.id, req.valid.params.id),
        eq(decisionRecords.ownerAddress, req.user.address)
      )
    );

  if (!row) throw notFound("Decision record");

  const recomputed = recomputeHash(row);

  // Ask the registry directly, so this does not rely on our own database.
  let onchain = { checked: false };
  if (anchorEnabled()) {
    try {
      const found = await readOnchainAnchor(row.evidenceHash);
      onchain = { checked: true, anchored: Boolean(found), ...(found ?? {}) };
    } catch {
      onchain = { checked: false, error: "Could not reach the chain RPC." };
    }
  }

  res.json({
    success: true,
    data: {
      id: row.id,
      onchain,
      storedHash: row.evidenceHash,
      recomputedHash: recomputed,
      hashMatches: recomputed === row.evidenceHash,
      verifiedOnChain: row.verifiedOnChain,
      transactionHash: row.transactionHash,
    },
  });
});

export default router;
