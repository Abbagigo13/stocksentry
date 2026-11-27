
import {
  pgTable,
  pgEnum,
  uuid,
  varchar,
  text,
  numeric,
  integer,
  boolean,
  jsonb,
  timestamp,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";

/* ENUMS */

export const portfolioStatusEnum = pgEnum("portfolio_status", [
  "active",
  "archived",
]);

export const researchStatusEnum = pgEnum("research_status", [
  "pending",
  "processing",
  "completed",
  "failed",
]);

export const agentStatusEnum = pgEnum("agent_status", [
  "idle",
  "running",
  "completed",
  "failed",
]);

export const riskLevelEnum = pgEnum("risk_level", [
  "low",
  "moderate",
  "high",
  "critical",
]);

export const decisionTypeEnum = pgEnum("decision_type", [
  "research",
  "risk_assessment",
  "portfolio",
  "quant_analysis",
  "agent_action",
]);

export const proposalStatusEnum = pgEnum("proposal_status", [
  "pending",
  "approved",
  "rejected",
]);

/* PORTFOLIOS */

export const portfolios = pgTable(
  "portfolios",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    // Wallet address (lowercase) that owns this portfolio.
    ownerAddress: varchar("owner_address", { length: 42 }),
    name: varchar("name", { length: 120 }).notNull(),
    description: text("description"),
    currency: varchar("currency", { length: 3 }).notNull().default("USD"),
    status: portfolioStatusEnum("status").notNull().default("active"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("portfolios_status_idx").on(table.status),
    index("portfolios_owner_idx").on(table.ownerAddress),
  ]
);

/* HOLDINGS */

export const holdings = pgTable(
  "holdings",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    portfolioId: uuid("portfolio_id")
      .notNull()
      .references(() => portfolios.id, { onDelete: "cascade" }),
    symbol: varchar("symbol", { length: 20 }).notNull(),
    // Base token contract address (tokens are identified by address, not ticker).
    contractAddress: varchar("contract_address", { length: 42 }),
    companyName: varchar("company_name", { length: 200 }),
    quantity: numeric("quantity", { precision: 24, scale: 8 })
      .notNull()
      .default("0"),
    averageCost: numeric("average_cost", { precision: 20, scale: 6 })
      .notNull()
      .default("0"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("holdings_portfolio_idx").on(table.portfolioId),
    uniqueIndex("holdings_portfolio_symbol_unique").on(
      table.portfolioId,
      table.symbol
    ),
  ]
);

/* TOKENIZED STOCKS (synced from the Coinbase Tokenized Stocks API on Base) */

export const tokenizedStocks = pgTable(
  "tokenized_stocks",
  {
    contractAddress: varchar("contract_address", { length: 42 }).primaryKey(),
    symbol: varchar("symbol", { length: 20 }).notNull(),
    name: varchar("name", { length: 200 }).notNull(),
    description: text("description"),
    decimals: integer("decimals").notNull(),
    isin: varchar("isin", { length: 20 }),
    adgmIsin: varchar("adgm_isin", { length: 20 }),
    multiplier: numeric("multiplier", { precision: 30, scale: 18 })
      .notNull()
      .default("1"),
    totalSupply: numeric("total_supply", { precision: 30, scale: 8 }),
    navPrice: numeric("nav_price", { precision: 20, scale: 6 }),
    navPriceUpdatedAt: timestamp("nav_price_updated_at", {
      withTimezone: true,
    }),
    iconUrl: text("icon_url"),
    firstMintDate: timestamp("first_mint_date", { withTimezone: true }),
    syncedAt: timestamp("synced_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [index("tokenized_stocks_symbol_idx").on(table.symbol)]
);

/* RESEARCH REPORTS */

export const researchReports = pgTable(
  "research_reports",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerAddress: varchar("owner_address", { length: 42 }),
    symbol: varchar("symbol", { length: 20 }).notNull(),
    companyName: varchar("company_name", { length: 200 }),
    status: researchStatusEnum("status").notNull().default("pending"),
    summary: text("summary"),
    thesis: text("thesis"),
    analysis: jsonb("analysis"),
    sources: jsonb("sources"),
    overallScore: numeric("overall_score", { precision: 6, scale: 2 }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    completedAt: timestamp("completed_at", { withTimezone: true }),
  },
  (table) => [
    index("research_symbol_idx").on(table.symbol),
    index("research_owner_idx").on(table.ownerAddress),
    index("research_status_idx").on(table.status),
    index("research_created_at_idx").on(table.createdAt),
  ]
);

/* AGENT RUNS */

export const agentRuns = pgTable(
  "agent_runs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerAddress: varchar("owner_address", { length: 42 }),
    agentName: varchar("agent_name", { length: 100 }).notNull(),
    task: text("task").notNull(),
    status: agentStatusEnum("status").notNull().default("idle"),
    input: jsonb("input"),
    output: jsonb("output"),
    error: text("error"),
    startedAt: timestamp("started_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("agent_runs_name_idx").on(table.agentName),
    index("agent_runs_owner_idx").on(table.ownerAddress),
    index("agent_runs_status_idx").on(table.status),
    index("agent_runs_created_at_idx").on(table.createdAt),
  ]
);

/* RISK ASSESSMENTS */

export const riskAssessments = pgTable(
  "risk_assessments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    portfolioId: uuid("portfolio_id").references(() => portfolios.id, {
      onDelete: "set null",
    }),
    riskScore: numeric("risk_score", { precision: 6, scale: 2 }),
    riskLevel: riskLevelEnum("risk_level").notNull(),
    summary: text("summary"),
    metrics: jsonb("metrics"),
    checks: jsonb("checks"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("risk_portfolio_idx").on(table.portfolioId),
    index("risk_created_at_idx").on(table.createdAt),
  ]
);

/* DECISION LEDGER */

export const decisionRecords = pgTable(
  "decision_records",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerAddress: varchar("owner_address", { length: 42 }),
    recordType: decisionTypeEnum("record_type").notNull(),
    title: varchar("title", { length: 200 }).notNull(),
    description: text("description"),
    symbol: varchar("symbol", { length: 20 }),
    agentName: varchar("agent_name", { length: 100 }),
    status: varchar("status", { length: 40 }).notNull().default("recorded"),
    payload: jsonb("payload"),
    evidenceHash: varchar("evidence_hash", { length: 128 }),
    transactionHash: varchar("transaction_hash", { length: 128 }),
    verifiedOnChain: boolean("verified_on_chain").notNull().default(false),
    anchorChainId: integer("anchor_chain_id"),
    anchorBlockNumber: integer("anchor_block_number"),
    anchoredBy: varchar("anchored_by", { length: 42 }),
    anchoredAt: timestamp("anchored_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("decision_type_idx").on(table.recordType),
    index("decision_owner_idx").on(table.ownerAddress),
    index("decision_symbol_idx").on(table.symbol),
    index("decision_created_at_idx").on(table.createdAt),
  ]
);

/* REBALANCE PROPOSALS (Portfolio Agent) */

export const portfolioProposals = pgTable(
  "portfolio_proposals",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    portfolioId: uuid("portfolio_id")
      .notNull()
      .references(() => portfolios.id, { onDelete: "cascade" }),
    status: proposalStatusEnum("status").notNull().default("pending"),
    // Engine output: trades, before/after risk, assumptions.
    trades: jsonb("trades").notNull(),
    before: jsonb("before").notNull(),
    after: jsonb("after").notNull(),
    rationale: jsonb("rationale").notNull(),
    assumptions: jsonb("assumptions").notNull(),
    policyPassed: boolean("policy_passed").notNull(),
    // Hash of the holdings the proposal was built from; apply refuses if they changed.
    basisHash: varchar("basis_hash", { length: 80 }).notNull(),
    model: varchar("model", { length: 80 }),
    ledgerRecordId: uuid("ledger_record_id"),
    decisionRecordId: uuid("decision_record_id"),
    decisionNote: text("decision_note"),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    index("proposals_portfolio_idx").on(table.portfolioId),
    index("proposals_status_idx").on(table.status),
    index("proposals_created_at_idx").on(table.createdAt),
  ]
);
