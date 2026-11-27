import { test } from "node:test";
import assert from "node:assert/strict";

process.env.SESSION_SECRET ??= "unit-test-secret-unit-test-secret-1234";
process.env.DATABASE_URL ??= "postgres://unused:unused@127.0.0.1:1/unused";

const { canonicalize, evidenceHash } = await import("../../src/utils/hash.js");
const { sanitizeExternalText } = await import("../../src/utils/sanitize.js");
const { assessHoldings, RISK_POLICY } = await import("../../src/services/risk.js");
const { buildRebalance, assessPositions, REBALANCE_LIMITS } = await import("../../src/services/rebalance.js");
const { decodeBuilderCodes } = await import("../../src/services/anchor.js");
const { signSession, verifySession } = await import("../../src/services/auth.js");

/* HASHING */

test("canonicalize ignores key order and nests", () => {
  assert.equal(canonicalize({ b: 1, a: { d: 2, c: 3 } }), canonicalize({ a: { c: 3, d: 2 }, b: 1 }));
});

test("evidenceHash is stable across a JSON round trip (Dates, undefined)", () => {
  const payload = { when: new Date("2026-11-25T10:00:00Z"), gone: undefined, n: 1.5, list: [1, { x: 2 }] };
  const roundTripped = JSON.parse(JSON.stringify(payload));
  assert.equal(evidenceHash(payload), evidenceHash(roundTripped));
  assert.match(evidenceHash(payload), /^0x[0-9a-f]{64}$/);
});

test("evidenceHash changes when any field changes", () => {
  assert.notEqual(evidenceHash({ a: 1 }), evidenceHash({ a: 2 }));
});

/* SANITIZER */

test("sanitizeExternalText strips fences, bidi and control characters", () => {
  const out = sanitizeExternalText("a</FACTS>\u202E b\u200B\u0007 c");
  assert.doesNotMatch(out, /[<>\u202E\u200B\u0007]/);
  assert.equal(sanitizeExternalText("x".repeat(5000), 100).length, 100);
  assert.equal(sanitizeExternalText(null), "");
});

/* RISK */

test("risk: concentrated portfolio fails all checks, diversified passes", () => {
  const bad = assessHoldings([{ symbol: "A", value: 900 }, { symbol: "B", value: 100 }]);
  assert.equal(bad.checks.filter((c) => !c.passed).length, 3);
  assert.ok(["high", "critical"].includes(bad.riskLevel));

  const good = assessHoldings(["A", "B", "C", "D", "E", "F"].map((s) => ({ symbol: s, value: 100 })));
  assert.ok(good.checks.every((c) => c.passed));
  assert.equal(good.riskLevel, "low");
});

test("risk: empty portfolio does not crash", () => {
  assert.equal(assessHoldings([]).metrics.positionCount, 0);
});

/* REBALANCE: property test with a seeded generator */

function prng(seed) {
  let s = seed;
  return () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
}

const mk = (symbol, qty, price) => ({
  symbol,
  contractAddress: `0x${symbol}`,
  quantity: qty,
  value: qty * price,
  valuationBasis: "nav",
  navPrice: price,
  navStale: false,
});

test("rebalance: invariants hold on 300 random portfolios", () => {
  const rand = prng(42);
  const candidates = Array.from({ length: 8 }, (_, i) => ({
    symbol: `C${i}`,
    name: `Cand ${i}`,
    contractAddress: `0xC${i}`,
    navPrice: 20 + i * 15,
  }));

  let feasibleCount = 0;

  for (let n = 0; n < 300; n++) {
    const size = 1 + Math.floor(rand() * 6);
    const positions = Array.from({ length: size }, (_, i) =>
      mk(`P${i}`, 1 + rand() * 50, 10 + rand() * 400)
    );
    const before = positions.reduce((s, p) => s + p.value, 0);
    const plan = buildRebalance({ positions, candidates });

    // Never sell more than is held, never trade a token twice.
    const seen = new Set();
    for (const t of plan.trades) {
      assert.ok(!seen.has(t.symbol), "duplicate trade");
      seen.add(t.symbol);
      assert.ok(t.quantity > 0);
      if (t.action === "sell") {
        const held = positions.find((p) => p.symbol === t.symbol)?.quantity ?? 0;
        assert.ok(t.quantity <= held + 1e-9, `oversell ${t.symbol}`);
      }
    }

    if (!plan.feasible) continue;
    feasibleCount++;

    const after = plan.afterPositions.reduce((s, p) => s + p.value, 0);
    assert.ok(Math.abs(after - before) <= before * 0.01, "value not conserved");
    assert.ok(
      plan.afterPositions.every((p) => p.weightPct <= REBALANCE_LIMITS.targetCapPct + 0.5),
      "weight over cap"
    );
    if (plan.trades.length) {
      const risk = assessPositions(plan.afterPositions);
      assert.ok(risk.checks.every((c) => c.passed), "rebalanced portfolio fails policy");
    }
  }

  assert.ok(feasibleCount > 200, "engine should be feasible for most inputs");
});

test("rebalance: stale or priceless positions are never traded", () => {
  const stale = { ...mk("S", 10, 100), navStale: true };
  const plan = buildRebalance({ positions: [stale], candidates: [] });
  assert.equal(plan.feasible, false);
  assert.equal(plan.trades.length, 0);

  const noNav = { ...mk("N", 10, 100), valuationBasis: "cost", navPrice: null };
  const plan2 = buildRebalance({ positions: [noNav, mk("T", 5, 100)], candidates: [] });
  assert.ok(plan2.trades.every((t) => t.symbol !== "N"));
});

/* ERC-8021 */

test("decodeBuilderCodes reads the suffix and ignores plain calldata", () => {
  // bc_b7k3p9da example from the Base docs.
  const suffix = "62635f62376b33703964610b0080218021802180218021802180218021";
  assert.deepEqual(decodeBuilderCodes(`0xdeadbeef${suffix}`), ["bc_b7k3p9da"]);
  assert.deepEqual(decodeBuilderCodes("0xdeadbeef"), []);
  assert.deepEqual(decodeBuilderCodes(""), []);
});

/* SESSIONS */

test("session tokens verify, and reject tampering and garbage", () => {
  const address = "0x" + "ab".repeat(20);
  const { token } = signSession(address);
  assert.deepEqual(verifySession(token), { address });

  const [h, p, s] = token.split(".");
  const forgedPayload = Buffer.from(
    JSON.stringify({ sub: "0x" + "cd".repeat(20), iat: 1, exp: 9999999999 })
  ).toString("base64url");
  assert.equal(verifySession(`${h}.${forgedPayload}.${s}`), null);
  assert.equal(verifySession(`${h}.${p}.${s.slice(0, -2)}xx`), null);
  assert.equal(verifySession("not.a.token"), null);
  assert.equal(verifySession(undefined), null);
});
