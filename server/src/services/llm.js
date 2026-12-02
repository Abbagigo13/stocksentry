import { env } from "../config/env.js";
import { AppError } from "../utils/errors.js";

/** Pull the first JSON object out of a model reply (handles ``` fences and prose). */
function extractJson(text) {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end <= start) throw new Error("No JSON object in reply.");
  return JSON.parse(text.slice(start, end + 1));
}

async function chat(messages, { effort, timeoutMs }) {
  if (!env.MODEL_API_KEY) {
    throw new AppError(
      503,
      "PROVIDER_ERROR",
      "MODEL_API_KEY is not set in server/.env, so AI agents are unavailable."
    );
  }

  const url = `${env.MODEL_API_BASE_URL}/chat/completions`;
  // TEMPORARY DIAGNOSTIC: remove once the production 404 is understood. Never log the key.
  console.log(`[model] POST ${url} model=${env.MODEL_NAME} effort=${effort}`);

  let res;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.MODEL_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: env.MODEL_NAME,
        reasoning_effort: effort,
        messages,
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    throw new AppError(
      503,
      "PROVIDER_ERROR",
      `Model API request failed: ${err.name === "TimeoutError" ? "timed out" : err.message}`
    );
  }

  if (!res.ok) {
    // TEMPORARY DIAGNOSTIC: the provider's own explanation goes to the server log only.
    const providerBody = await res.text().catch((e) => `(could not read body: ${e.message})`);
    console.error(`[model] HTTP ${res.status} from ${url}: ${providerBody}`);

    // The message returned to the browser never includes the response body.
    const hint =
      res.status === 401
        ? "The API key was rejected."
        : res.status === 429
          ? "Rate limited by the model provider."
          : "The provider returned an error.";
    throw new AppError(503, "PROVIDER_ERROR", `Model API HTTP ${res.status}. ${hint}`);
  }

  const body = await res.json();
  const content = body.choices?.[0]?.message?.content;
  if (!content) throw new AppError(502, "PROVIDER_ERROR", "Model API returned an empty reply.");

  return { content, model: body.model ?? env.MODEL_NAME };
}

/**
 * Ask the model for JSON and validate it with a Zod schema. If the first reply
 * is malformed or fails validation, retry once with the validation error.
 */
export async function chatJson({
  system,
  user,
  schema,
  effort = "low",
  timeoutMs = 120000,
}) {
  const messages = [
    { role: "system", content: system },
    { role: "user", content: user },
  ];

  let lastError;

  for (let attempt = 0; attempt < 2; attempt++) {
    const { content, model } = await chat(messages, { effort, timeoutMs });

    try {
      const parsed = schema.safeParse(extractJson(content));
      if (parsed.success) return { data: parsed.data, model };

      lastError = parsed.error.issues
        .map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`)
        .join("; ");
    } catch (err) {
      lastError = err.message;
    }

    messages.push(
      { role: "assistant", content },
      {
        role: "user",
        content: `Your reply was not valid. Problem: ${lastError}. Reply again with only the corrected JSON object.`,
      }
    );
  }

  throw new AppError(
    502,
    "PROVIDER_ERROR",
    `The model did not return a valid report: ${lastError}`
  );
}

// ---------------------------------------------------------------------------------------------
// TEMPORARY DIAGNOSTICS: remove once the production model_not_found is understood.
// Runs once at startup, logs with the [diag] prefix, and never logs the full key.
// ---------------------------------------------------------------------------------------------
async function runModelDiagnostics() {
  const raw = process.env.MODEL_API_KEY; // read before any trimming
  const base = env.MODEL_API_BASE_URL;

  try {
    console.log(
      `[diag] defined in process.env: MODEL_API_KEY=${raw !== undefined} MODEL_API_BASE_URL=${process.env.MODEL_API_BASE_URL !== undefined} MODEL_NAME=${process.env.MODEL_NAME !== undefined}`
    );
    console.log(`[diag] effective base=${base} model=${env.MODEL_NAME}`);

    if (!raw) {
      console.log("[diag] MODEL_API_KEY is empty or undefined; skipping the provider calls");
      return;
    }

    const printable = (c) => (c === "\n" ? "\\n" : c === "\r" ? "\\r" : c === "\t" ? "\\t" : c);
    console.log(
      `[diag] key fingerprint: length=${raw.length} first4=${JSON.stringify(raw.slice(0, 4))} last4=${JSON.stringify(raw.slice(-4))}` +
        ` leadingWhitespace=${/^\s/.test(raw)} trailingWhitespace=${/\s$/.test(raw)}` +
        ` startsWithQuote=${/^["'`]/.test(raw)} endsWithQuote=${/["'`]$/.test(raw)}` +
        ` containsNewline=${/[\r\n]/.test(raw)} containsInternalWhitespace=${/\S\s+\S/.test(raw)}` +
        ` nonAscii=${/[^\x20-\x7e]/.test(raw)}` +
        (/\s$|^\s/.test(raw) ? ` edgeChars=${JSON.stringify([raw[0], raw[raw.length - 1]].map(printable))}` : "")
    );

    try {
      const ip = await fetch("https://api.ipify.org", { signal: AbortSignal.timeout(10000) }).then((r) => r.text());
      console.log(`[diag] public egress IP: ${ip.trim()}`);
    } catch (err) {
      console.log(`[diag] egress IP lookup failed: ${err.message}`);
    }

    // The key exactly as the real call sends it.
    const headers = { Authorization: `Bearer ${env.MODEL_API_KEY}` };

    try {
      const res = await fetch(`${base}/models`, { headers, signal: AbortSignal.timeout(15000) });
      const text = await res.text();
      let detail = text.slice(0, 500);
      try {
        const ids = JSON.parse(text).data?.map((m) => m.id);
        if (Array.isArray(ids)) detail = `models=[${ids.join(", ")}]`;
      } catch {
        /* keep the raw text */
      }
      console.log(`[diag] GET ${base}/models -> HTTP ${res.status} ${detail}`);
    } catch (err) {
      console.log(`[diag] GET ${base}/models failed: ${err.message}`);
    }

    try {
      const res = await fetch(`${base}/chat/completions`, {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "muse-spark-1.3",
          reasoning_effort: "low",
          messages: [{ role: "user", content: "hi" }],
        }),
        signal: AbortSignal.timeout(60000),
      });
      const text = await res.text();
      console.log(`[diag] POST ${base}/chat/completions -> HTTP ${res.status} ${text.slice(0, 200)}`);
    } catch (err) {
      console.log(`[diag] POST ${base}/chat/completions failed: ${err.message}`);
    }
  } catch (err) {
    console.log(`[diag] diagnostics crashed: ${err.message}`);
  }
}

if (env.NODE_ENV !== "test") {
  setTimeout(() => void runModelDiagnostics(), 3000);
}
