import assert from "node:assert/strict";
import http from "node:http";
import { after, before, beforeEach, test } from "node:test";

// Three local servers stand in for Meta, Qwen and Gemini.
const names = ["meta", "qwen", "gemini"];
const servers = {};
const seen = { meta: [], qwen: [], gemini: [] };
const behaviour = {};

const okReply = (content) => ({ status: 200, body: { model: "mock-model", choices: [{ message: { content } }] } });

function startMock(name) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let raw = "";
      req.on("data", (c) => (raw += c));
      req.on("end", async () => {
        seen[name].push({ url: req.url, auth: req.headers.authorization, body: JSON.parse(raw || "{}") });
        const b = behaviour[name];
        if (b.delayMs) await new Promise((r) => setTimeout(r, b.delayMs));
        res.writeHead(b.status, { "Content-Type": "application/json" });
        res.end(JSON.stringify(b.body));
      });
    });
    server.listen(0, "127.0.0.1", () => resolve(server));
  });
}

let chatJson, env, z, logs;

before(async () => {
  for (const name of names) servers[name] = await startMock(name);
  const url = (n) => `http://127.0.0.1:${servers[n].address().port}`;
  Object.assign(process.env, {
    NODE_ENV: "test",
    DATABASE_URL: "postgres://x:x@127.0.0.1:5432/x",
    SESSION_SECRET: "s".repeat(40),
    MODEL_API_KEY: "key-meta-SECRET",
    MODEL_API_BASE_URL: url("meta"),
    QWEN_API_KEY: "key-qwen-SECRET",
    QWEN_API_BASE_URL: url("qwen"),
    GEMINI_API_KEY: "key-gemini-SECRET",
    GEMINI_API_BASE_URL: url("gemini"),
  });
  ({ env } = await import("../../src/config/env.js"));
  ({ chatJson } = await import("../../src/services/llm.js"));
  ({ z } = await import("zod"));
});

after(() => names.forEach((n) => servers[n].close()));

beforeEach(() => {
  for (const n of names) {
    seen[n].length = 0;
    behaviour[n] = okReply('{"answer":"' + n + '"}');
  }
  env.MODEL_PROVIDER_ORDER = "meta,qwen,gemini";
  env.MODEL_API_KEY = "key-meta-SECRET";
  env.QWEN_API_KEY = "key-qwen-SECRET";
  env.GEMINI_API_KEY = "key-gemini-SECRET";
  logs = [];
  console.log = (...a) => logs.push(a.join(" "));
  console.error = (...a) => logs.push(a.join(" "));
});

const schema = () => z.object({ answer: z.string() });
const run = (opts = {}) => chatJson({ system: "s", user: "u", schema: schema(), timeoutMs: 400, ...opts });

test("the first provider answers when it works", async () => {
  const out = await run();
  assert.equal(out.data.answer, "meta");
  assert.equal(seen.qwen.length, 0);
  assert.ok(logs.some((l) => l.startsWith("[model] provider=meta model=mock-model status=200")));
});

for (const status of [401, 403, 404, 429, 500, 503]) {
  test(`HTTP ${status} from Meta falls back to Qwen`, async () => {
    behaviour.meta = { status, body: { error: { message: "nope" } } };
    const out = await run();
    assert.equal(out.data.answer, "qwen");
    assert.ok(logs.some((l) => l.startsWith(`[model] provider=meta failed status=${status}`)));
  });
}

test("a timeout falls back to the next provider", async () => {
  behaviour.meta = { ...okReply('{"answer":"meta"}'), delayMs: 1500 };
  const out = await run({ timeoutMs: 300 });
  assert.equal(out.data.answer, "qwen");
  assert.ok(logs.some((l) => l.includes("provider=meta failed status=timeout")));
});

test("a refused connection falls back", async () => {
  env.MODEL_API_BASE_URL = "http://127.0.0.1:1";
  const out = await run();
  assert.equal(out.data.answer, "qwen");
  env.MODEL_API_BASE_URL = `http://127.0.0.1:${servers.meta.address().port}`;
});

test("falls through to Gemini when Meta and Qwen both fail", async () => {
  behaviour.meta = { status: 404, body: {} };
  behaviour.qwen = { status: 429, body: {} };
  assert.equal((await run()).data.answer, "gemini");
});

test("only Meta receives reasoning_effort, and nobody gets tools or response_format", async () => {
  behaviour.meta = { status: 500, body: {} };
  behaviour.qwen = { status: 500, body: {} };
  await run({ effort: "low" });
  assert.equal(seen.meta[0].body.reasoning_effort, "low");
  assert.equal("reasoning_effort" in seen.qwen[0].body, false);
  assert.equal("reasoning_effort" in seen.gemini[0].body, false);
  for (const n of names) {
    assert.equal(seen[n][0].url, "/chat/completions");
    assert.equal("tools" in seen[n][0].body, false);
    assert.equal("response_format" in seen[n][0].body, false);
  }
  assert.equal(seen.meta[0].auth, "Bearer key-meta-SECRET");
  assert.equal(seen.qwen[0].auth, "Bearer key-qwen-SECRET");
  assert.equal(seen.gemini[0].auth, "Bearer key-gemini-SECRET");
});

test("when every provider fails the error is the usual one for the last status", async () => {
  for (const n of names) behaviour[n] = { status: 404, body: { error: "gone" } };
  await assert.rejects(run(), (e) => e.status === 503 && e.message === "Model API HTTP 404. The provider returned an error.");
  assert.equal(seen.meta.length + seen.qwen.length + seen.gemini.length, 3);
});

test("a 400 stops the chain instead of asking the next provider", async () => {
  behaviour.meta = { status: 400, body: {} };
  await assert.rejects(run(), (e) => e.message.startsWith("Model API HTTP 400"));
  assert.equal(seen.qwen.length, 0);
});

test("providers without a key are skipped, and the order is respected", async () => {
  env.MODEL_PROVIDER_ORDER = "gemini, meta ,qwen,unknown,gemini";
  env.GEMINI_API_KEY = undefined;
  env.MODEL_API_KEY = "   ";
  assert.equal((await run()).data.answer, "qwen");
  assert.equal(seen.meta.length + seen.gemini.length, 0);
});

test("with no key at all, the old message is returned", async () => {
  env.MODEL_API_KEY = undefined;
  env.QWEN_API_KEY = undefined;
  env.GEMINI_API_KEY = undefined;
  await assert.rejects(run(), (e) => e.status === 503 && /MODEL_API_KEY is not set/.test(e.message));
});

test("replies with code fences, prose or <think> blocks still parse", async () => {
  behaviour.meta = okReply('<think>maybe {"answer": "wrong"}</think>\nSure:\n```json\n{"answer":"fenced"}\n```');
  assert.equal((await run()).data.answer, "fenced");
  behaviour.meta = { status: 200, body: { choices: [{ message: { content: [{ text: '{"answer":' }, { text: '"parts"}' }] } }] } };
  assert.equal((await run()).data.answer, "parts");
});

test("API keys never appear in the logs", async () => {
  behaviour.meta = { status: 401, body: { error: "bad key-meta-SECRET" } };
  await run();
  assert.ok(logs.length > 0);
  assert.ok(!logs.join("\n").includes("key-meta-SECRET"));
  assert.ok(logs.join("\n").includes("[redacted]"));
  assert.ok(!logs.join("\n").includes("key-qwen-SECRET"));
  assert.ok(!logs.join("\n").includes("key-gemini-SECRET"));
});
