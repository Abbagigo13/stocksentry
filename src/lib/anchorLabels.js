export const STEP_LABELS = {
  connect: "Connecting wallet...",
  switch: "Switching network...",
  sign: "Confirm in your wallet...",
  mining: "Waiting for the transaction...",
  recording: "Recording the anchor...",
};

/** Wallet errors are noisy; keep the first meaningful line. */
export function friendlyError(err) {
  if (err?.code === 4001 || /user rejected|denied/i.test(err?.message ?? "")) {
    return "You rejected the request in your wallet.";
  }
  if (/insufficient funds/i.test(err?.message ?? "")) {
    return "Your wallet has no Base Sepolia ETH for gas. Get some from a Base Sepolia faucet and try again.";
  }
  return (err?.shortMessage ?? err?.message ?? "Something went wrong.").split("\n")[0];
}
