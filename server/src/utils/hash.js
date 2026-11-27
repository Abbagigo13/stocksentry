import { createHash } from "node:crypto";

/** Deterministic JSON: object keys sorted recursively so equal data hashes equally. */
export function canonicalize(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalize).join(",")}]`;

  if (value && typeof value === "object") {
    return `{${Object.keys(value)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${canonicalize(value[k])}`)
      .join(",")}}`;
  }

  return JSON.stringify(value ?? null);
}

/** SHA-256 evidence hash, `0x`-prefixed so it can later be anchored onchain. */
export function evidenceHash(value) {
  // Normalise through JSON first so what we hash at write time (Date objects,
  // undefined fields) equals what comes back from the jsonb column later.
  const normalised = JSON.parse(JSON.stringify(value ?? null));
  return `0x${createHash("sha256").update(canonicalize(normalised)).digest("hex")}`;
}
