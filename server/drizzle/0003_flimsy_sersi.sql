CREATE TYPE "public"."proposal_status" AS ENUM('pending', 'approved', 'rejected');--> statement-breakpoint
CREATE TABLE "portfolio_proposals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"portfolio_id" uuid NOT NULL,
	"status" "proposal_status" DEFAULT 'pending' NOT NULL,
	"trades" jsonb NOT NULL,
	"before" jsonb NOT NULL,
	"after" jsonb NOT NULL,
	"rationale" jsonb NOT NULL,
	"assumptions" jsonb NOT NULL,
	"policy_passed" boolean NOT NULL,
	"basis_hash" varchar(80) NOT NULL,
	"model" varchar(80),
	"ledger_record_id" uuid,
	"decision_record_id" uuid,
	"decision_note" text,
	"decided_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "portfolio_proposals" ADD CONSTRAINT "portfolio_proposals_portfolio_id_portfolios_id_fk" FOREIGN KEY ("portfolio_id") REFERENCES "public"."portfolios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "proposals_portfolio_idx" ON "portfolio_proposals" USING btree ("portfolio_id");--> statement-breakpoint
CREATE INDEX "proposals_status_idx" ON "portfolio_proposals" USING btree ("status");--> statement-breakpoint
CREATE INDEX "proposals_created_at_idx" ON "portfolio_proposals" USING btree ("created_at");