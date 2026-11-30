import { findStock } from "./tokenizedStocks.js";

// Coinbase serves these logos as binary/octet-stream with `nosniff`, so a browser refuses to
// draw them when a page links to them directly. The API fetches each logo once, checks it really
// is a bitmap image, and serves it with the right type.
const ALLOWED_HOST = "metadata.coinbase.com";
const MAX_BYTES = 512 * 1024;
const FRESH_MS = 24 * 60 * 60 * 1000;
const MISS_MS = 10 * 60 * 1000;
const MAX_ENTRIES = 800;

const cache = new Map();

/** Bitmap formats only. SVG is refused because it can carry script. */
export function sniffImageType(bytes) {
  if (bytes.length > 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length > 12 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  if (bytes.length > 6 && bytes.toString("ascii", 0, 3) === "GIF") return "image/gif";
  return null;
}

function remember(key, value) {
  if (cache.size >= MAX_ENTRIES) cache.delete(cache.keys().next().value);
  cache.set(key, { ...value, at: Date.now() });
}

/** Returns { buffer, type } for a token's logo, or null when it has none. */
export async function getTokenIcon(address) {
  const key = address.toLowerCase();
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < (hit.buffer ? FRESH_MS : MISS_MS)) {
    return hit.buffer ? hit : null;
  }

  const stock = await findStock(key);
  let url;
  try {
    url = stock?.iconUrl ? new URL(stock.iconUrl) : null;
  } catch {
    url = null;
  }
  if (!url || url.protocol !== "https:" || url.hostname !== ALLOWED_HOST) {
    remember(key, { buffer: null });
    return null;
  }

  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8000), redirect: "error" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const buffer = Buffer.from(await res.arrayBuffer());
    const type = buffer.length <= MAX_BYTES ? sniffImageType(buffer) : null;
    if (!type) throw new Error("not a supported image");
    remember(key, { buffer, type });
    return { buffer, type };
  } catch {
    remember(key, { buffer: null });
    return null;
  }
}
