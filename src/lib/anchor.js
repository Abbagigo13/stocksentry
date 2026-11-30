import {
  createPublicClient,
  createWalletClient,
  custom,
  parseAbi,
} from "viem";
import { base, baseSepolia } from "viem/chains";
import { Attribution } from "ox/erc8021";

import { api, ApiError } from "./api.js";
import { getProvider } from "./wallet.js";

const CHAINS = { [baseSepolia.id]: baseSepolia, [base.id]: base };
const ABI = parseAbi(["function anchor(bytes32 evidenceHash)"]);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Anchors a ledger record's evidence hash in the EvidenceRegistry from the
 * user's own wallet, so they sign and pay gas themselves. The Base Builder
 * Code is appended to the calldata (ERC-8021) by the wallet client.
 *
 * The backend then re-reads the transaction from the chain before it marks the
 * record as anchored.
 */
export async function anchorRecord(record, config, onStep = () => {}) {
  const chain = CHAINS[config.chainId];
  if (!config.enabled || !chain) {
    throw new ApiError("Onchain anchoring is not configured on the server.");
  }
  const provider = await getProvider();
  if (!provider) {
    throw new ApiError("No wallet found. Sign in again and choose a wallet.");
  }

  // If someone already anchored this hash, record that instead of sending a
  // transaction that would revert.
  const check = (await api.get(`/ledger/${record.id}/verify`)).data;
  if (check.onchain?.anchored) {
    return (await api.post(`/ledger/${record.id}/anchor/confirm`, {})).data;
  }

  const suffix = config.builderCode
    ? Attribution.toDataSuffix({ codes: [config.builderCode] })
    : undefined;

  const wallet = createWalletClient({
    chain,
    transport: custom(provider),
    dataSuffix: suffix,
  });

  onStep("connect");
  const [account] = await wallet.requestAddresses();

  onStep("switch");
  if ((await wallet.getChainId()) !== chain.id) {
    try {
      await wallet.switchChain({ id: chain.id });
    } catch (err) {
      // 4902: the wallet does not know this network yet.
      if (err?.code === 4902 || /unrecognized chain/i.test(err?.message ?? "")) {
        await wallet.addChain({ chain });
        await wallet.switchChain({ id: chain.id });
      } else {
        throw err;
      }
    }
  }

  onStep("sign");
  const hash = await wallet.writeContract({
    account,
    address: config.registryAddress,
    abi: ABI,
    functionName: "anchor",
    args: [record.evidenceHash],
  });

  onStep("mining");
  const publicClient = createPublicClient({
    chain,
    transport: custom(provider),
  });
  await publicClient.waitForTransactionReceipt({ hash });

  onStep("recording");
  for (let attempt = 0; ; attempt++) {
    try {
      return (await api.post(`/ledger/${record.id}/anchor/confirm`, { txHash: hash })).data;
    } catch (err) {
      // The API's RPC node can lag the wallet's by a block or two.
      if (err.code === "NOT_CONFIRMED" && attempt < 6) {
        await sleep(2000);
        continue;
      }
      throw err;
    }
  }
}
