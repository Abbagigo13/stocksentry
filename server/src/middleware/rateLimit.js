import { ipKeyGenerator, rateLimit } from "express-rate-limit";

const body = (code, message) => ({ success: false, error: { code, message } });

const base = {
  standardHeaders: "draft-7",
  legacyHeaders: false,
};

/** Every API call, per IP. */
export const generalLimiter = rateLimit({
  ...base,
  windowMs: 15 * 60 * 1000,
  limit: 600,
  skip: (req) => req.path.startsWith("/v1/health") || req.path.startsWith("/v1/market/icons/"),
  message: body("RATE_LIMITED", "Too many requests. Slow down and try again shortly."),
});

/** Sign-in endpoints, per IP. Makes nonce flooding and signature guessing impractical. */
export const authLimiter = rateLimit({
  ...base,
  windowMs: 15 * 60 * 1000,
  limit: 40,
  message: body("RATE_LIMITED", "Too many sign-in attempts. Try again in a few minutes."),
});

/**
 * Agent runs call a paid model, so they are limited per signed-in wallet
 * (and per IP as a fallback), not just per IP.
 */
export const agentRunLimiter = rateLimit({
  ...base,
  windowMs: 60 * 60 * 1000,
  limit: 30,
  keyGenerator: (req) => req.user?.address ?? ipKeyGenerator(req.ip),
  message: body("RATE_LIMITED", "Agent run limit reached for this hour. Try again later."),
});

/** Catalog sync hits an external API; allow a few per hour per wallet. */
export const syncLimiter = rateLimit({
  ...base,
  windowMs: 60 * 60 * 1000,
  limit: 6,
  keyGenerator: (req) => req.user?.address ?? ipKeyGenerator(req.ip),
  message: body("RATE_LIMITED", "Catalog sync limit reached for this hour."),
});
