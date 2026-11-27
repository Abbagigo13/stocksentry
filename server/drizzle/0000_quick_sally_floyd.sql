CREATE TYPE "public"."agent_status" AS ENUM('idle', 'running', 'completed', 'failed');--> statement-breakpoint
CREATE TYPE "public"."decision_type" AS ENUM('research', 'risk_assessment', 'portfolio', 'quant_analysis', 'agent_action');--> statement-breakpoint
CREATE TYPE "public"."portfolio_status" AS ENUM('active', 'archived');--> statement-breakpoint
CREATE TYPE "public"."research_status" AS ENUM('pending', 'processing', 'completed', 'failed');--> statement-breakpoint
CREATE TYPE "public"."risk_level" AS ENUM('low', 'moderate', 'high', 'critical');--> statement-breakpoint
CREATE TABLE "agent_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"agent_name" varchar(100) NOT NULL,
	"task" text NOT NULL,
	"status" "agent_status" DEFAULT 'idle' NOT NULL,
	"input" jsonb,
	"output" jsonb,
	"error" text,
	"started_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "decision_records" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"record_type" "decision_type" NOT NULL,
	"title" varchar(200) NOT NULL,
	"description" text,
	"symbol" varchar(20),
	"agent_name" varchar(100),
	"status" varchar(40) DEFAULT 'recorded' NOT NULL,
	"payload" jsonb,
	"evidence_hash" varchar(128),
	"transaction_hash" varchar(128),
	"verified_on_chain" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "holdings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"portfolio_id" uuid NOT NULL,
	"symbol" varchar(20) NOT NULL,
	"company_name" varchar(200),
	"quantity" numeric(24, 8) DEFAULT '0' NOT NULL,
	"average_cost" numeric(20, 6) DEFAULT '0' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "portfolios" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(120) NOT NULL,
	"description" text,
	"currency" varchar(3) DEFAULT 'USD' NOT NULL,
	"status" "portfolio_status" DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "research_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"symbol" varchar(20) NOT NULL,
	"company_name" varchar(200),
	"status" "research_status" DEFAULT 'pending' NOT NULL,
	"summary" text,
	"thesis" text,
	"analysis" jsonb,
	"sources" jsonb,
	"overall_score" numeric(6, 2),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "risk_assessments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"portfolio_id" uuid,
	"risk_score" numeric(6, 2),
	"risk_level" "risk_level" NOT NULL,
	"summary" text,
	"metrics" jsonb,
	"checks" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "holdings" ADD CONSTRAINT "holdings_portfolio_id_portfolios_id_fk" FOREIGN KEY ("portfolio_id") REFERENCES "public"."portfolios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "risk_assessments" ADD CONSTRAINT "risk_assessments_portfolio_id_portfolios_id_fk" FOREIGN KEY ("portfolio_id") REFERENCES "public"."portfolios"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "agent_runs_name_idx" ON "agent_runs" USING btree ("agent_name");--> statement-breakpoint
CREATE INDEX "agent_runs_status_idx" ON "agent_runs" USING btree ("status");--> statement-breakpoint
CREATE INDEX "agent_runs_created_at_idx" ON "agent_runs" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "decision_type_idx" ON "decision_records" USING btree ("record_type");--> statement-breakpoint
CREATE INDEX "decision_symbol_idx" ON "decision_records" USING btree ("symbol");--> statement-breakpoint
CREATE INDEX "decision_created_at_idx" ON "decision_records" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "holdings_portfolio_idx" ON "holdings" USING btree ("portfolio_id");--> statement-breakpoint
CREATE UNIQUE INDEX "holdings_portfolio_symbol_unique" ON "holdings" USING btree ("portfolio_id","symbol");--> statement-breakpoint
CREATE INDEX "portfolios_status_idx" ON "portfolios" USING btree ("status");--> statement-breakpoint
CREATE INDEX "research_symbol_idx" ON "research_reports" USING btree ("symbol");--> statement-breakpoint
CREATE INDEX "research_status_idx" ON "research_reports" USING btree ("status");--> statement-breakpoint
CREATE INDEX "research_created_at_idx" ON "research_reports" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "risk_portfolio_idx" ON "risk_assessments" USING btree ("portfolio_id");--> statement-breakpoint
CREATE INDEX "risk_created_at_idx" ON "risk_assessments" USING btree ("created_at");