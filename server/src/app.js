
import express from "express";
import cors from "cors";
import helmet from "helmet";

import { env } from "./config/env.js";
import healthRoutes from "./routes/health.routes.js";
import portfolioRoutes from "./routes/portfolios.routes.js";
import holdingRoutes from "./routes/holdings.routes.js";
import researchRoutes from "./routes/research.routes.js";
import riskRoutes from "./routes/risk.routes.js";
import ledgerRoutes from "./routes/ledger.routes.js";
import agentRoutes from "./routes/agents.routes.js";
import proposalRoutes from "./routes/proposals.routes.js";
import marketRoutes from "./routes/market.routes.js";
import authRoutes from "./routes/auth.routes.js";
import { AppError } from "./utils/errors.js";
import { generalLimiter, authLimiter } from "./middleware/rateLimit.js";

const app = express();

app.disable("x-powered-by");
// Set TRUST_PROXY=1 when the API sits behind one reverse proxy, so rate limits see real client IPs.
if (env.TRUST_PROXY) app.set("trust proxy", env.TRUST_PROXY);

app.use(helmet());

app.use(
  cors({
    origin: env.FRONTEND_URL,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

app.use(express.json({ limit: "256kb" }));
app.use("/api/", generalLimiter);

app.get("/", (req, res) => {
  res.json({
    name: "StockSentry API",
    version: "1.0.0",
    documentation: "See Docs/api.md",
  });
});

app.use("/api/v1/health", healthRoutes);
app.use("/api/v1/auth", authLimiter, authRoutes);
app.use("/api/v1/portfolios", portfolioRoutes);
app.use("/api/v1/holdings", holdingRoutes);
app.use("/api/v1/research", researchRoutes);
app.use("/api/v1/risk", riskRoutes);
app.use("/api/v1/ledger", ledgerRoutes);
app.use("/api/v1/agents", agentRoutes);
app.use("/api/v1/proposals", proposalRoutes);
app.use("/api/v1/market", marketRoutes);

app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: {
      code: "ROUTE_NOT_FOUND",
      message: `Cannot ${req.method} ${req.originalUrl}`,
    },
  });
});

app.use((err, req, res, next) => {
  if (err instanceof AppError) {
    return res.status(err.status).json({
      success: false,
      error: {
        code: err.code,
        message: err.message,
        ...(err.details ? { details: err.details } : {}),
      },
    });
  }

  // Malformed JSON and oversized bodies from express.json()
  if (err.type === "entity.parse.failed" || err.type === "entity.too.large") {
    return res.status(err.status || 400).json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message:
          err.type === "entity.too.large"
            ? "Request body is too large."
            : "Request body is not valid JSON.",
      },
    });
  }

  console.error("API error:", err);

  res.status(500).json({
    success: false,
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message:
        env.NODE_ENV === "production"
          ? "An unexpected server error occurred."
          : err.message,
    },
  });
});

export default app;
