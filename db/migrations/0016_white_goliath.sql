ALTER TABLE "orders" ADD COLUMN "fulfillment_method" "job_order_fulfillment";--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "shipping_name" varchar;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "shipping_line1" varchar;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "shipping_line2" varchar;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "shipping_city" varchar;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "shipping_state" varchar;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "shipping_postal_code" varchar;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "shipping_country" varchar;