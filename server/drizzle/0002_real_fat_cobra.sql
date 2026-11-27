ALTER TABLE "decision_records" ADD COLUMN "anchor_chain_id" integer;--> statement-breakpoint
ALTER TABLE "decision_records" ADD COLUMN "anchor_block_number" integer;--> statement-breakpoint
ALTER TABLE "decision_records" ADD COLUMN "anchored_by" varchar(42);--> statement-breakpoint
ALTER TABLE "decision_records" ADD COLUMN "anchored_at" timestamp with time zone;