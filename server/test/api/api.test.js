// API tests against a real PostgreSQL database (never your dev data).
//   TEST_DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5432/stocksentry_test npm run test:api
// The database must already be migrated: DATABASE_URL=<that url> npx drizzle-kit migrate
import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";

const dbUrl = process.env.TEST_DATABASE_URL;
const skip = dbUrl ? false : "TEST_DATABASE_URL is not set";

if (dbUrl) {
  process.env.DATABASE_URL = dbUrl;
  process.env.NODE_ENV = "test";
  process.env.SESSION_SECRET ??= "api-test-secret-api-test-secret-1234";
  process.env.AUTH_ALLOWED_DOMAINS = "localhost:5173";
  process.env.ALLOW_LEGACY_CLAIM = "false";
}

const { generatePrivateKey, privateKeyToAccount } = await import("viem/accounts");
const { createSiweMessage } = await import("viem/siwe");

let server;
let base;
let sql;

const alice = dbUrl ? privateKeyToAccount(generatePrivateKey()) : null;
const bob = dbUrl ? privateKeyToAccount(generatePrivateKey()) : null;

async function call(method, path, { token, body } = {}) {
  const res = await fetch(`${base}/api/v1${path}`, {
    method,
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, json: await res.json().catch(() => null) };
}

async function signIn(account, overrides = {}) {
  const { json } = await call("GET", "/auth/nonce");
  const message = createSiweMessage({
    address: account.address,
    chainId: 84532,
    domain: "localhost:5173",
    nonce: json.data.nonce,
    uri: "http://localhost:5173",
    version: "1",
    statement: "Sign in to StockSentry",
    expirationTime: new Date(Date.now() + 5 * 60_000),
    ...overrides,
  });
  const signature = await account.signMessage({ message });
  return { message, signature, ...(await call("POST", "/auth/verify", { body: { message, signature } })) };
}

describe("StockSentry API", { skip }, () => {
  let aliceToken;
  let bobToken;

  before(async () => {
    const { default: app } = await import("../../src/app.js");
    ({ sql } = await import("../../src/db/index.js"));
    await new Promise((resolve) => {
      server = app.listen(0, "127.0.0.1", resolve);
    });
    base = `http://127.0.0.1:${server.address().port}`;
  });

  after(async () => {
    await sql`delete from portfolios where owner_address in (${alice.address.toLowerCase()}, ${bob.address.toLowerCase()})`;
    await sql`delete from decision_records where owner_address in (${alice.address.toLowerCase()}, ${bob.address.toLowerCase()})`;
    await new Promise((r) => server.close(r));
    await sql.end();
  });

  describe("wallet sign-in", () => {
    test("valid signature returns a session for that address", async () => {
      const res = await signIn(alice);
      assert.equal(res.status, 200);
      assert.equal(res.json.data.address, alice.address.toLowerCase());
      aliceToken = res.json.data.token;

      const me = await call("GET", "/auth/me", { token: aliceToken });
      assert.equal(me.json.data.address, alice.address.toLowerCase());
      bobToken = (await signIn(bob)).json.data.token;
    });

    test("a nonce can only be used once", async () => {
      const first = await signIn(alice);
      const replay = await call("POST", "/auth/verify", {
        body: { message: first.message, signature: first.signature },
      });
      assert.equal(replay.status, 401);
    });

    test("a signature from another wallet is rejected", async () => {
      const { json } = await call("GET", "/auth/nonce");
      const message = createSiweMessage({
        address: alice.address, chainId: 84532, domain: "localhost:5173",
        nonce: json.data.nonce, uri: "http://localhost:5173", version: "1",
        expirationTime: new Date(Date.now() + 60_000),
      });
      const signature = await bob.signMessage({ message });
      const res = await call("POST", "/auth/verify", { body: { message, signature } });
      assert.equal(res.status, 401);
    });

    test("a message for another domain is rejected", async () => {
      const res = await signIn(alice, { domain: "evil.example", uri: "https://evil.example" });
      assert.equal(res.status, 401);
    });

    test("an expired message is rejected", async () => {
      const res = await signIn(alice, { expirationTime: new Date(Date.now() - 1000) });
      assert.equal(res.status, 401);
    });

    test("a forged or missing token is rejected", async () => {
      assert.equal((await call("GET", "/portfolios")).status, 401);
      assert.equal((await call("GET", "/portfolios", { token: "a.b.c" })).status, 401);
      const tampered = aliceToken.slice(0, -3) + "AAA";
      assert.equal((await call("GET", "/portfolios", { token: tampered })).status, 401);
    });
  });

  describe("data isolation between wallets", () => {
    let portfolioId;
    let holdingId;
    let ledgerId;

    before(async () => {
      const p = await call("POST", "/portfolios", { token: aliceToken, body: { name: "Alice only" } });
      assert.equal(p.status, 201);
      portfolioId = p.json.data.id;
      const h = await call("POST", `/portfolios/${portfolioId}/holdings`, {
        token: aliceToken,
        body: { symbol: "ZZTEST", quantity: 2, averageCost: 10 },
      });
      holdingId = h.json.data.id;
      const r = await call("POST", "/ledger", {
        token: aliceToken,
        body: { recordType: "agent_action", title: "alice record" },
      });
      ledgerId = r.json.data.id;
    });

    test("the owner sees their own data", async () => {
      const list = await call("GET", "/portfolios", { token: aliceToken });
      assert.ok(list.json.data.some((p) => p.id === portfolioId));
      const one = await call("GET", `/portfolios/${portfolioId}`, { token: aliceToken });
      assert.equal(one.json.data.holdings.length, 1);
    });

    test("another wallet gets 404 everywhere, not 403", async () => {
      const t = bobToken;
      const checks = [
        call("GET", `/portfolios/${portfolioId}`, { token: t }),
        call("PATCH", `/portfolios/${portfolioId}`, { token: t, body: { name: "stolen" } }),
        call("DELETE", `/portfolios/${portfolioId}`, { token: t }),
        call("GET", `/portfolios/${portfolioId}/holdings`, { token: t }),
        call("POST", `/portfolios/${portfolioId}/holdings`, { token: t, body: { symbol: "EVIL", quantity: 1, averageCost: 1 } }),
        call("PATCH", `/holdings/${holdingId}`, { token: t, body: { quantity: 999 } }),
        call("DELETE", `/holdings/${holdingId}`, { token: t }),
        call("POST", "/risk/assessments", { token: t, body: { portfolioId } }),
        call("POST", "/agents/risk_guardian/run", { token: t, body: { portfolioId } }),
        call("POST", "/agents/portfolio_agent/run", { token: t, body: { portfolioId } }),
        call("GET", `/ledger/${ledgerId}`, { token: t }),
        call("GET", `/ledger/${ledgerId}/verify`, { token: t }),
        call("POST", `/ledger/${ledgerId}/anchor/confirm`, { token: t, body: {} }),
      ];
      for (const res of await Promise.all(checks)) assert.equal(res.status, 404);
    });

    test("another wallet's lists are empty", async () => {
      assert.equal((await call("GET", "/portfolios", { token: bobToken })).json.data.length, 0);
      assert.equal((await call("GET", "/ledger", { token: bobToken })).json.data.length, 0);
      // Bob's own failed attempts are logged for Bob, but nothing of Alice's leaks.
      const runs = await call("GET", "/agents/runs", { token: bobToken });
      assert.ok(runs.json.data.every((r) => r.status === "failed"));
      assert.equal((await call("GET", "/proposals", { token: bobToken })).json.data.length, 0);
      assert.equal((await call("GET", "/research", { token: bobToken })).json.data.length, 0);
    });

    test("the data is untouched after the attempted attacks", async () => {
      const one = await call("GET", `/portfolios/${portfolioId}`, { token: aliceToken });
      assert.equal(one.json.data.name, "Alice only");
      assert.equal(one.json.data.holdings.length, 1);
      assert.equal(Number(one.json.data.holdings[0].quantity), 2);
    });
  });

  describe("behaviour", () => {
    test("risk assessment runs and its ledger record verifies", async () => {
      const p = await call("POST", "/portfolios", { token: aliceToken, body: { name: "Risk test" } });
      const id = p.json.data.id;
      await call("POST", `/portfolios/${id}/holdings`, { token: aliceToken, body: { symbol: "AA", quantity: 9, averageCost: 100 } });
      await call("POST", `/portfolios/${id}/holdings`, { token: aliceToken, body: { symbol: "BB", quantity: 1, averageCost: 100 } });

      const a = await call("POST", "/risk/assessments", { token: aliceToken, body: { portfolioId: id } });
      assert.equal(a.status, 201);
      assert.equal(a.json.data.riskLevel === "low", false);

      const v = await call("GET", `/ledger/${a.json.data.ledgerRecordId}/verify`, { token: aliceToken });
      assert.equal(v.json.data.hashMatches, true);
    });

    test("invalid input gets a 400 with field details", async () => {
      const res = await call("POST", "/portfolios", { token: aliceToken, body: { name: "" } });
      assert.equal(res.status, 400);
      assert.equal(res.json.error.code, "VALIDATION_ERROR");
      assert.ok(res.json.error.details.length > 0);
      assert.equal((await call("GET", "/portfolios/not-a-uuid", { token: aliceToken })).status, 400);
    });

    test("unknown agent runs and unconfigured agents are refused", async () => {
      const bad = await call("POST", "/agents/nope/run", { token: aliceToken, body: {} });
      assert.equal(bad.status, 400);
      const quant = await call("POST", "/agents/quant_agent/run", { token: aliceToken, body: { portfolioId: "00000000-0000-4000-8000-000000000000" } });
      assert.equal(quant.status, 501);
    });

    test("public endpoints stay public and unknown routes 404", async () => {
      assert.equal((await call("GET", "/health")).status, 200);
      assert.equal((await call("GET", "/ledger/anchor-config")).status, 200);
      assert.equal((await call("GET", "/nope")).status, 404);
    });

    test("an oversized body is rejected", async () => {
      const res = await fetch(`${base}/api/v1/portfolios`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${aliceToken}` },
        body: JSON.stringify({ name: "x", description: "y".repeat(300_000) }),
      });
      assert.equal(res.status, 413);
    });
  });
});
