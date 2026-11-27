import { createHmac, timingSafeEqual } from "node:crypto";
import { verifyMessage } from "viem";
import { generateSiweNonce, parseSiweMessage, validateSiweMessage } from "viem/siwe";

import { env } from "../config/env.js";
import { AppError } from "../utils/errors.js";

/* NONCES: single use, short lived, kept in memory (single API process). */

const NONCE_TTL_MS = 5 * 60 * 1000;
const MAX_NONCES = 10_000;
const nonces = new Map();

export function issueNonce() {
  const now = Date.now();
  for (const [n, exp] of nonces) if (exp <= now) nonces.delete(n);

  // Under attack, refuse new nonces instead of growing without bound.
  if (nonces.size >= MAX_NONCES) {
    throw new AppError(503, "RATE_LIMITED", "Too many sign-in attempts. Try again shortly.");
  }

  const nonce = generateSiweNonce();
  nonces.set(nonce, now + NONCE_TTL_MS);
  return { nonce, expiresAt: new Date(now + NONCE_TTL_MS).toISOString() };
}

function consumeNonce(nonce) {
  const exp = nonces.get(nonce);
  nonces.delete(nonce);
  return exp !== undefined && exp > Date.now();
}

/* SESSION TOKENS: compact HS256 JWT, no extra dependency. */

const b64 = (input) => Buffer.from(input).toString("base64url");
const sign = (data) => createHmac("sha256", env.SESSION_SECRET).update(data).digest("base64url");
const HEADER = b64(JSON.stringify({ alg: "HS256", typ: "JWT" }));

export function signSession(address) {
  const iat = Math.floor(Date.now() / 1000);
  const exp = iat + Math.floor(env.SESSION_TTL_HOURS * 3600);
  const body = `${HEADER}.${b64(JSON.stringify({ sub: address, iat, exp }))}`;
  return { token: `${body}.${sign(body)}`, expiresAt: new Date(exp * 1000).toISOString() };
}

export function verifySession(token) {
  const parts = typeof token === "string" ? token.split(".") : [];
  if (parts.length !== 3 || parts[0] !== HEADER) return null;

  const expected = Buffer.from(sign(`${parts[0]}.${parts[1]}`));
  const given = Buffer.from(parts[2]);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;

  try {
    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString());
    if (!/^0x[0-9a-f]{40}$/.test(payload.sub) || payload.exp * 1000 <= Date.now()) return null;
    return { address: payload.sub };
  } catch {
    return null;
  }
}

/**
 * Verifies a Sign-In with Ethereum message (EIP-4361) and its signature.
 * Smart contract wallets are not supported (plain EOA signatures only).
 */
export async function verifySignIn({ message, signature }) {
  const fail = (why) => new AppError(401, "UNAUTHORIZED", `Sign-in failed: ${why}`);

  const parsed = parseSiweMessage(message);
  if (!parsed.address || !parsed.nonce || !parsed.domain) throw fail("malformed message.");

  // Domain binding stops another site from replaying a signature made for it.
  if (!env.AUTH_ALLOWED_DOMAINS.includes(parsed.domain.toLowerCase())) {
    throw fail("this domain is not allowed.");
  }

  if (!validateSiweMessage({ message: parsed, domain: parsed.domain })) {
    throw fail("the message is expired or invalid.");
  }

  if (!consumeNonce(parsed.nonce)) throw fail("the nonce is unknown or already used.");

  let valid = false;
  try {
    valid = await verifyMessage({ address: parsed.address, message, signature });
  } catch {
    valid = false;
  }
  if (!valid) throw fail("the signature does not match the address.");

  return parsed.address.toLowerCase();
}
