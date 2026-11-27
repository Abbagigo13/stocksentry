ALTER TABLE "agent_runs" ADD COLUMN "owner_address" varchar(42);--> statement-breakpoint
ALTER TABLE "decision_records" ADD COLUMN "owner_address" varchar(42);--> statement-breakpoint
ALTER TABLE "portfolios" ADD COLUMN "owner_address" varchar(42);--> statement-breakpoint
ALTER TABLE "research_reports" ADD COLUMN "owner_address" varchar(42);--> statement-breakpoint
CREATE INDEX "agent_runs_owner_idx" ON "agent_runs" USING btree ("owner_address");--> statement-breakpoint
CREATE INDEX "decision_owner_idx" ON "decision_records" USING btree ("owner_address");--> statement-breakpoint
CREATE INDEX "portfolios_owner_idx" ON "portfolios" USING btree ("owner_address");--> statement-breakpoint
CREATE INDEX "research_owner_idx" ON "research_reports" USING btree ("owner_address");