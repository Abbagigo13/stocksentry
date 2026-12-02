import { env } from "../config/env.js";
import { AppError } from "../utils/errors.js";

/** Pull the first JSON object out of a model reply (handles ``` fences, prose and <think> blocks). */
function extractJson(text) {
  // Some providers put their reasoning in <think> tags, and that text can contain braces.
  const cleaned = text.replace(/<think>[\s\S]*?<\/think>/gi, "");
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end <= start) throw new Error("No JSON object in reply.");
  return JSON.parse(cleaned.slice(start, end + 1));
}

/** Providers that speak POST <base>/chat/completions with a Bearer key. */
const PROVIDERS = {
  meta: {
    label: "meta",
    key: () => env.MODEL_API_KEY,
    baseUrl: () => env.MODEL_API_BASE_URL,
    model: () => env.MODEL_NAME,
    sendsReasoningEffort: true,
  },
  qwen: {
    label: "qwen",
    key: () => env.QWEN_API_KEY,
    baseUrl: () => env.QWEN_API_BASE_URL,
    model: () => env.QWEN_MODEL_NAME,
    sendsReasoningEffort: false,
  },
  gemini: {
    label: "gemini",
    key: () => env.GEMINI_API_KEY,
    baseUrl: () => env.GEMINI_API_BASE_URL,
    model: () => env.GEMINI_MODEL_NAME,
    sendsReasoningEffort: false,
  },
};

/** Providers to try, in order, skipping unknown names and any without a key. */
function configuredProviders() {
  return env.MODEL_PROVIDER_ORDER.split(",")
    .map((name) => name.trim().toLowerCase())
    .filter((name, index, all) => PROVIDERS[name] && all.indexOf(name) === index)
    .map((name) => PROVIDERS[name])
    .filter((provider) => Boolean(provider.key()?.trim()));
}

/** Statuses that mean "this provider cannot help right now, try the next one". */
function shouldFallBack(status) {
  return [401, 403, 404, 429].includes(status) || status >= 500;
}

function failureHint(status) {
  return status === 401
    ? "The API key was rejected."
    : status === 429
      ? "Rate limited by the model provider."
      : "The provider returned an error.";
}

/** Logged text never contains a configured key, even if a provider echoes one back. */
function redact(text) {
  let out = String(text);
  for (const provider of Object.values(PROVIDERS)) {
    const key = provider.key()?.trim();
    if (key) out = out.split(key).join("[redacted]");
  }
  return out;
}

/** One attempt against one provider. Returns { ok: true, ... } or { ok: false, fallBack, error }. */
async function callProvider(provider, messages, { effort, timeoutMs }) {
  const url = `${provider.baseUrl()}/chat/completions`;
  const model = provider.model();

  const payload = { model, messages };
  // Only Meta understands this field. Other providers can reject unknown parameters.
  if (provider.sendsReasoningEffort) payload.reasoning_effort = effort;

  let res;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${provider.key().trim()}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    const timedOut = err.name === "TimeoutError";
    console.error(
      redact(`[model] provider=${provider.label} failed status=${timedOut ? "timeout" : "network"} ${err.message}`).slice(0, 260)
    );
    return {
      ok: false,
      fallBack: true,
      error: new AppError(
        503,
        "PROVIDER_ERROR",
        `Model API request failed: ${timedOut ? "timed out" : err.message}`
      ),
    };
  }

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    console.error(
      redact(`[model] provider=${provider.label} failed status=${res.status} ${text.slice(0, 200)}`)
    );
    return {
      ok: false,
      fallBack: shouldFallBack(res.status),
      // The browser only ever sees the status and a short hint, never the response body.
      error: new AppError(503, "PROVIDER_ERROR", `Model API HTTP ${res.status}. ${failureHint(res.status)}`),
    };
  }

  let body;
  try {
    body = await res.json();
  } catch {
    console.error(`[model] provider=${provider.label} failed status=${res.status} reply was not JSON`);
    return {
      ok: false,
      fallBack: true,
      error: new AppError(502, "PROVIDER_ERROR", "Model API returned an empty reply."),
    };
  }

  const raw = body.choices?.[0]?.message?.content;
  // A few providers return the text as a list of parts.
  const content = Array.isArray(raw) ? raw.map((part) => part?.text ?? "").join("") : raw;
  if (!content) {
    console.error(`[model] provider=${provider.label} failed status=${res.status} empty reply`);
    return {
      ok: false,
      fallBack: true,
      error: new AppError(502, "PROVIDER_ERROR", "Model API returned an empty reply."),
    };
  }

  const answeredBy = body.model ?? model;
  console.log(`[model] provider=${provider.label} model=${answeredBy} status=${res.status}`);
  return { ok: true, content, model: answeredBy, provider: provider.label };
}

async function chat(messages, { effort, timeoutMs }) {
  const providers = configuredProviders();

  if (providers.length === 0) {
    throw new AppError(
      503,
      "PROVIDER_ERROR",
      "MODEL_API_KEY is not set in server/.env, so AI agents are unavailable."
    );
  }

  let lastError;
  for (const provider of providers) {
    const result = await callProvider(provider, messages, { effort, timeoutMs });
    if (result.ok) return result;

    lastError = result.error;
    // Other client errors (for example a 400) are not fixed by asking someone else.
    if (!result.fallBack) break;
  }

  throw lastError;
}

/**
 * Ask the model for JSON and validate it with a Zod schema. If the first reply
 * is malformed or fails validation, retry once with the validation error.
 * `timeoutMs` applies to each provider separately.
 */
export async function chatJson({
  system,
  user,
  schema,
  effort = "low",
  timeoutMs = 30000,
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
