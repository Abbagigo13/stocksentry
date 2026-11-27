import { Router } from "express";
import { z } from "zod";
import { isNull } from "drizzle-orm";

import { db } from "../db/index.js";
import {
  agentRuns,
  decisionRecords,
  portfolios,
  researchReports,
} from "../db/schema.js";
import { env } from "../config/env.js";
import { AppError } from "../utils/errors.js";
import { validate } from "../utils/validate.js";
import { requireAuth } from "../middleware/auth.js";
import { issueNonce, signSession, verifySignIn } from "../services/auth.js";

const router = Router();

const verifyBody = z.object({
  message: z.string().min(20).max(2000),
  signature: z.string().regex(/^0x[0-9a-fA-F]{130,}$/, "Invalid signature"),
});

router.get("/nonce", (req, res) => {
  res.json({ success: true, data: issueNonce() });
});

router.post("/verify", validate({ body: verifyBody }), async (req, res) => {
  const address = await verifySignIn(req.valid.body);
  res.json({ success: true, data: { address, ...signSession(address) } });
});

router.get("/me", requireAuth, (req, res) => {
  res.json({
    success: true,
    data: { address: req.user.address, legacyClaimAvailable: env.ALLOW_LEGACY_CLAIM },
  });
});

/**
 * Development helper: assigns data created before sign-in existed (no owner)
 * to the caller. Disabled unless ALLOW_LEGACY_CLAIM=true.
 */
router.post("/claim-legacy", requireAuth, async (req, res) => {
  if (!env.ALLOW_LEGACY_CLAIM) {
    throw new AppError(403, "FORBIDDEN", "Claiming legacy data is disabled on this server.");
  }

  const owner = req.user.address;
  const claimed = {};

  for (const [name, table] of Object.entries({
    portfolios,
    research: researchReports,
    agentRuns,
    ledger: decisionRecords,
  })) {
    const rows = await db
      .update(table)
      .set({ ownerAddress: owner })
      .where(isNull(table.ownerAddress))
      .returning({ id: table.id });
    claimed[name] = rows.length;
  }

  res.json({ success: true, data: { claimed } });
});

export default router;
