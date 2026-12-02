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
