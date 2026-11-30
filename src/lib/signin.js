import { api, ApiError } from "./api.js";
import { setSession } from "./session.js";
import { rememberWallet } from "./wallet.js";

/**
 * Sign in with the wallet the visitor picked (EIP-4361). The wallet signs a message that
 * names this site and a one-time nonce from the server. No transaction is sent
 * and no gas is paid.
 */
export async function signInWithWallet(selected) {
  if (!selected?.provider) {
    throw new ApiError("Choose a wallet to continue.");
  }

  // viem is large, so it is loaded only when someone signs in.
  const [{ createWalletClient, custom }, { createSiweMessage }] = await Promise.all([
    import("viem"),
    import("viem/siwe"),
  ]);

  const wallet = createWalletClient({ transport: custom(selected.provider) });
  const [address] = await wallet.requestAddresses();
  const chainId = await wallet.getChainId();
  const { nonce } = (await api.get("/auth/nonce")).data;

  const message = createSiweMessage({
    address,
    chainId,
    domain: window.location.host,
    nonce,
    uri: window.location.origin,
    version: "1",
    statement: "Sign in to StockSentry. This does not send a transaction or cost gas.",
    expirationTime: new Date(Date.now() + 5 * 60_000),
  });

  const signature = await wallet.signMessage({ account: address, message });
  const session = (await api.post("/auth/verify", { message, signature })).data;

  rememberWallet(selected);
  setSession(session);
  return session;
}
