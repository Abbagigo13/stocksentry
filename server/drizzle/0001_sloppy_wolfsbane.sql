CREATE TABLE "tokenized_stocks" (
	"contract_address" varchar(42) PRIMARY KEY NOT NULL,
	"symbol" varchar(20) NOT NULL,
	"name" varchar(200) NOT NULL,
	"description" text,
	"decimals" integer NOT NULL,
	"isin" varchar(20),
	"adgm_isin" varchar(20),
	"multiplier" numeric(30, 18) DEFAULT '1' NOT NULL,
	"total_supply" numeric(30, 8),
	"nav_price" numeric(20, 6),
	"nav_price_updated_at" timestamp with time zone,
	"icon_url" text,
	"first_mint_date" timestamp with time zone,
	"synced_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "holdings" ADD COLUMN "contract_address" varchar(42);--> statement-breakpoint
CREATE INDEX "tokenized_stocks_symbol_idx" ON "tokenized_stocks" USING btree ("symbol");