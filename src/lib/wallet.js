// Wallet discovery and the currently chosen wallet. Kept free of heavy imports so it can load on
// every page; WalletConnect is only imported when someone picks it.

const STORAGE_KEY = "stocksentry.wallet";
const WALLETCONNECT_PROJECT_ID = import.meta.env.VITE_WALLETCONNECT_PROJECT_ID;

/** WalletConnect needs a free project id from https://cloud.reown.com. Without one, the option is hidden. */
export const walletConnectEnabled = Boolean(WALLETCONNECT_PROJECT_ID);

export const WALLET_DOWNLOADS = [
  { name: "MetaMask", url: "https://metamask.io/download" },
  { name: "Coinbase Wallet", url: "https://www.coinbase.com/wallet/downloads" },
];

let current = null;

/**
 * Finds installed wallets using EIP-6963, so several extensions can sit side by side without
 * fighting over window.ethereum. Falls back to window.ethereum for older wallets.
 */
export function discoverWallets({ wait = 300 } = {}) {
  return new Promise((resolve) => {
    const found = new Map();

    const onAnnounce = (event) => {
      const { info, provider } = event.detail ?? {};
      if (info?.rdns && provider && !found.has(info.rdns)) {
        found.set(info.rdns, { id: info.rdns, name: info.name, icon: info.icon, provider });
      }
    };

    window.addEventListener("eip6963:announceProvider", onAnnounce);
    window.dispatchEvent(new Event("eip6963:requestProvider"));

    setTimeout(() => {
      window.removeEventListener("eip6963:announceProvider", onAnnounce);
      const wallets = [...found.values()].sort((a, b) => a.name.localeCompare(b.name));
      if (wallets.length === 0 && window.ethereum) {
        wallets.push({
          id: "injected",
          name: window.ethereum.isMetaMask ? "MetaMask" : "Browser wallet",
          icon: null,
          provider: window.ethereum,
        });
      }
      resolve(wallets);
    }, wait);
  });
}

async function initWalletConnect({ connect }) {
  const { EthereumProvider } = await import("@walletconnect/ethereum-provider");
  const provider = await EthereumProvider.init({
    projectId: WALLETCONNECT_PROJECT_ID,
    // Ethereum is the one network almost every wallet supports. The Base networks are optional,
    // and anchoring asks the wallet to switch to Base Sepolia when it is needed.
    chains: [1],
    optionalChains: [84532, 8453],
    showQrModal: true,
    metadata: {
      name: "StockSentry",
      description: "Research, risk and proof for tokenized stocks on Base",
      url: window.location.origin,
      icons: [],
    },
  });
  if (connect) await provider.connect();
  return provider;
}

export async function connectWalletConnect() {
  if (!walletConnectEnabled) throw new Error("WalletConnect is not configured.");
  const provider = await initWalletConnect({ connect: true });
  return { id: "walletconnect", name: "WalletConnect", icon: null, provider };
}

export function rememberWallet(wallet) {
  current = wallet;
  try {
    localStorage.setItem(STORAGE_KEY, wallet.id);
  } catch {
    /* storage can be unavailable; the wallet then lasts for this page visit only */
  }
}

export function forgetWallet() {
  const wallet = current;
  current = null;
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* nothing to clear */
  }
  // End a WalletConnect session so the phone wallet is released too.
  wallet?.provider?.disconnect?.().catch?.(() => {});
}

/** The wallet chosen at sign-in, restored after a page reload. */
export async function getProvider() {
  if (current) return current.provider;

  let id = null;
  try {
    id = localStorage.getItem(STORAGE_KEY);
  } catch {
    id = null;
  }

  if (id === "walletconnect" && walletConnectEnabled) {
    const provider = await initWalletConnect({ connect: false });
    if (provider.session) {
      current = { id, name: "WalletConnect", icon: null, provider };
      return provider;
    }
  }

  const wallets = await discoverWallets();
  const match = wallets.find((wallet) => wallet.id === id) ?? wallets[0];
  if (match) {
    current = match;
    return match.provider;
  }
  return null;
}
