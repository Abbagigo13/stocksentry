import { Router } from "express";
import { sql } from "../db/index.js";

const router = Router();

router.get("/", async (req, res) => {
  let database = "connected";

  try {
    await sql`select 1`;
  } catch {
    database = "unreachable";
  }

  res.status(database === "connected" ? 200 : 503).json({
    success: database === "connected",
    service: "StockSentry API",
    status: database === "connected" ? "operational" : "degraded",
    environment: process.env.NODE_ENV || "development",
    timestamp: new Date().toISOString(),
    uptime: Math.floor(process.uptime()),
    database,
  });
});

export default router;
