
import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(4000),
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),
  FRONTEND_URL: z.string().url().default("http://localhost:5173"),
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  MODEL_API_KEY: z.string().optional(),
  MODEL_API_BASE_URL: z.string().url().default("https://api.meta.ai/v1"),
  MODEL_NAME: z.string().default("muse-spark-1.3"),
  // Fallback providers, tried in MODEL_PROVIDER_ORDER. A provider without a key is skipped.
  MODEL_PROVIDER_ORDER: z.string().default("meta,qwen,gemini"),
  QWEN_API_KEY: z.string().optional(),
  QWEN_API_BASE_URL: z
    .string()
    .url()
    .default("https://dashscope-intl.aliyuncs.com/compatible-mode/v1"),
  QWEN_MODEL_NAME: z.string().default("qwen-plus"),
  GEMINI_API_KEY: z.string().optional(),
  GEMINI_API_BASE_URL: z
    .string()
    .url()
    .default("https://generativelanguage.googleapis.com/v1beta/openai"),
  GEMINI_MODEL_NAME: z.string().default("gemini-3.5-flash-lite"),
  TOKENIZED_STOCKS_API_URL: z
    .string()
    .url()
    .default("https://api.coinbase.com/v1/tokenized-stocks"),
  NAV_STALE_HOURS: z.coerce.number().positive().default(24),
  ANCHOR_REGISTRY_ADDRESS: z
    .string()
    .regex(/^0x[0-9a-fA-F]{40}$/)
    .optional()
    .or(z.literal("").transform(() => undefined)),
  ANCHOR_CHAIN_ID: z.coerce.number().int().positive().default(84532),
  ANCHOR_RPC_URL: z.string().url().default("https://sepolia.base.org"),
  BUILDER_CODE: z
    .string()
    .regex(/^bc_[a-z0-9]+$/)
    .optional()
    .or(z.literal("").transform(() => undefined)),
  SESSION_SECRET: z
    .string()
    .min(32, "SESSION_SECRET must be at least 32 characters (use `openssl rand -hex 32`)"),
  SESSION_TTL_HOURS: z.coerce.number().positive().max(24 * 30).default(24),
  AUTH_ALLOWED_DOMAINS: z
    .string()
    .default("localhost:5173")
    .transform((v) => v.split(",").map((d) => d.trim().toLowerCase()).filter(Boolean)),
  ALLOW_LEGACY_CLAIM: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  DATABASE_SSL: z.enum(["true", "false"]).default("false"),
});

const result = envSchema.safeParse(process.env);

if (!result.success) {
  console.error("Invalid environment configuration:");
  console.error(result.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = result.data;
