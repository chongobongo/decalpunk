CREATE TYPE "public"."order_source" AS ENUM('online', 'admin');--> statement-breakpoint
CREATE TYPE "public"."payment_status" AS ENUM('unpaid', 'paid', 'comped', 'refunded');--> statement-breakpoint
ALTER TYPE "public"."order_status" ADD VALUE 'open';--> statement-breakpoint
ALTER TABLE "orders" ALTER COLUMN "user_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "source" "order_source" DEFAULT 'online' NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "payment_status" "payment_status" DEFAULT 'unpaid' NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "payment_method" varchar;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "payment_reference" varchar;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "due_date" date;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "comp_reason" text;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "quoted_cents" integer;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "created_by" uuid;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "customer_name" varchar;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "customer_email" varchar;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "customer_phone" varchar;--> statement-breakpoint
ALTER TABLE "orders" ADD CONSTRAINT "orders_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
UPDATE "orders" SET "payment_status" = 'paid', "payment_method" = 'stripe' WHERE "status" IN ('paid', 'in_production', 'shipped', 'completed');--> statement-breakpoint
UPDATE "orders" SET "payment_status" = 'refunded', "payment_method" = 'stripe' WHERE "status" = 'refunded';