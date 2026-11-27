import {
  createPublicClient,
  decodeEventLog,
  http,
  parseAbi,
} from "viem";
import { baseSepolia, base } from "viem/chains";
import { eq } from "drizzle-orm";

import { db } from "../db/index.js";
import { decisionRecords } from "../db/schema.js";
import { env } from "../config/env.js";
import { AppError } from "../utils/errors.js";

export const REGISTRY_ABI = parseAbi([
  "function anchor(bytes32 evidenceHash)",
  "function getAnchor(bytes32 evidenceHash) view returns (address anchorer, uint64 timestamp, uint64 blockNumber)",
  "function isAnchored(bytes32 evidenceHash) view returns (bool)",
  "event Anchored(bytes32 indexed evidenceHash, address indexed anchorer, uint64 timestamp)",
]);

const ERC8021_MARKER = "80218021802180218021802180218021";
const CHAINS = { [baseSepolia.id]: baseSepolia, [base.id]: base };

const EXPLORERS = {
  84532: "https://sepolia.basescan.org",
  8453: "https://basescan.org",
};

export const anchorEnabled = () => Boolean(env.ANCHOR_REGISTRY_ADDRESS);

export function anchorConfig() {
  return {
    enabled: anchorEnabled(),
    chainId: env.ANCHOR_CHAIN_ID,
    chainName: CHAINS[env.ANCHOR_CHAIN_ID]?.name ?? `Chain ${env.ANCHOR_CHAIN_ID}`,
    registryAddress: env.ANCHOR_REGISTRY_ADDRESS ?? null,
    explorerBase: EXPLORERS[env.ANCHOR_CHAIN_ID] ?? null,
    builderCode: env.BUILDER_CODE ?? null,
  };
}

let client;
function publicClient() {
  if (!anchorEnabled()) {
    throw new AppError(
      503,
      "PROVIDER_ERROR",
      "Onchain anchoring is not configured (ANCHOR_REGISTRY_ADDRESS is not set)."
    );
  }
  client ??= createPublicClient({
    chain: CHAINS[env.ANCHOR_CHAIN_ID],
    transport: http(env.ANCHOR_RPC_URL, { timeout: 15000 }),
  });
  return client;
}

/** Read the first-anchor record for a hash straight from the registry. */
export async function readOnchainAnchor(hash) {
  const [anchorer, timestamp, blockNumber] = await publicClient().readContract({
    address: env.ANCHOR_REGISTRY_ADDRESS,
    abi: REGISTRY_ABI,
    functionName: "getAnchor",
    args: [hash],
  });

  if (/^0x0{40}$/.test(anchorer)) return null;
  return {
    anchorer: anchorer.toLowerCase(),
    timestamp: Number(timestamp),
    blockNumber: Number(blockNumber),
  };
}

/** ERC-8021: [codes][length][schemaId][16-byte marker] at the end of calldata. */
export function decodeBuilderCodes(input) {
  const hex = (input ?? "").replace(/^0x/, "").toLowerCase();
  if (!hex.endsWith(ERC8021_MARKER)) return [];

  const body = hex.slice(0, -ERC8021_MARKER.length);
  if (body.length < 4) return [];

  const length = parseInt(body.slice(-4, -2), 16);
  const codesHex = body.slice(-4 - length * 2, -4);
  if (codesHex.length !== length * 2) return [];

  try {
    return Buffer.from(codesHex, "hex").toString("ascii").split(",");
  } catch {
    return [];
  }
}

/**
 * Confirms an anchor onchain and records it. The browser only tells us which
 * transaction to look at: everything stored comes from the chain itself, so a
 * client cannot mark a record as anchored without a real Anchored event.
 */
export async function confirmAnchor(record, txHash) {
  const pc = publicClient();
  const registry = env.ANCHOR_REGISTRY_ADDRESS.toLowerCase();

  let onchain = null;
  let resolvedTx = txHash ?? null;
  let builderCodes = [];

  if (txHash) {
    let receipt;
    try {
      receipt = await pc.getTransactionReceipt({ hash: txHash });
    } catch {
      throw new AppError(
        409,
        "NOT_CONFIRMED",
        "That transaction is not confirmed yet. Try again in a few seconds."
      );
    }

    if (receipt.status !== "success") {
      throw new AppError(422, "ANCHOR_FAILED", "That transaction reverted onchain.");
    }

    const event = receipt.logs
      .filter((l) => l.address.toLowerCase() === registry)
      .map((l) => {
        try {
          return decodeEventLog({ abi: REGISTRY_ABI, data: l.data, topics: l.topics });
        } catch {
          return null;
        }
      })
      .find(
        (e) =>
          e?.eventName === "Anchored" &&
          e.args.evidenceHash.toLowerCase() === record.evidenceHash.toLowerCase()
      );

    if (!event) {
      throw new AppError(
        422,
        "ANCHOR_MISMATCH",
        "That transaction did not anchor this record's evidence hash on the registry."
      );
    }

    const tx = await pc.getTransaction({ hash: txHash });
    builderCodes = decodeBuilderCodes(tx.input);

    onchain = {
      anchorer: event.args.anchorer.toLowerCase(),
      timestamp: Number(event.args.timestamp),
      blockNumber: Number(receipt.blockNumber),
    };
  } else {
    // No tx given: trust only what the registry itself says, and look up the
    // transaction from the Anchored event in that block.
    const found = await readOnchainAnchor(record.evidenceHash);
    if (!found) {
      throw new AppError(404, "RESOURCE_NOT_FOUND", "This hash is not anchored onchain yet.");
    }
    onchain = found;

    const logs = await pc.getLogs({
      address: env.ANCHOR_REGISTRY_ADDRESS,
      event: REGISTRY_ABI.find((i) => i.name === "Anchored"),
      args: { evidenceHash: record.evidenceHash },
      fromBlock: BigInt(found.blockNumber),
      toBlock: BigInt(found.blockNumber),
    });
    resolvedTx = logs[0]?.transactionHash ?? null;
  }

  const [row] = await db
    .update(decisionRecords)
    .set({
      verifiedOnChain: true,
      transactionHash: resolvedTx,
      anchorChainId: env.ANCHOR_CHAIN_ID,
      anchorBlockNumber: onchain.blockNumber,
      anchoredBy: onchain.anchorer,
      anchoredAt: new Date(onchain.timestamp * 1000),
    })
    .where(eq(decisionRecords.id, record.id))
    .returning();

  return { record: row, builderCodes };
}
