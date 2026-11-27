import { db } from "../db/index.js";
import { decisionRecords } from "../db/schema.js";
import { evidenceHash } from "../utils/hash.js";

/**
 * Append a record to the Decision Ledger. The evidence hash covers the record
 * type, title, symbol, agent and payload, so any later edit is detectable.
 * Records are append-only: there is no update or delete path.
 */
export async function recordDecision(
  {
    recordType,
    title,
    description = null,
    symbol = null,
    agentName = null,
    payload = null,
    ownerAddress = null,
  },
  executor = db
) {
  const hash = evidenceHash({
    recordType,
    title,
    symbol,
    agentName,
    payload,
  });

  const [row] = await executor
    .insert(decisionRecords)
    .values({
      ownerAddress,
      recordType,
      title,
      description,
      symbol,
      agentName,
      payload,
      evidenceHash: hash,
    })
    .returning();

  return row;
}
