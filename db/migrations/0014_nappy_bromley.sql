CREATE TYPE "public"."job_order_fulfillment" AS ENUM('ship', 'pickup');--> statement-breakpoint
CREATE TABLE "job_order_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"job_order_id" uuid NOT NULL,
	"processing_id" uuid,
	"actor_id" uuid,
	"event_type" varchar NOT NULL,
	"from_status" varchar,
	"to_status" varchar,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "job_orders" ADD COLUMN "completed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "job_orders" ADD COLUMN "completed_by" uuid;--> statement-breakpoint
ALTER TABLE "job_orders" ADD COLUMN "fulfillment_method" "job_order_fulfillment";--> statement-breakpoint
ALTER TABLE "job_orders" ADD COLUMN "carrier" varchar;--> statement-breakpoint
ALTER TABLE "job_orders" ADD COLUMN "tracking_number" varchar;--> statement-breakpoint
ALTER TABLE "job_orders" ADD COLUMN "shipped_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "job_orders" ADD COLUMN "pickup_date" date;--> statement-breakpoint
ALTER TABLE "job_orders" ADD COLUMN "close_notes" text;--> statement-breakpoint
ALTER TABLE "job_order_processing" ADD COLUMN "quantity_produced" integer;--> statement-breakpoint
ALTER TABLE "job_order_processing" ADD COLUMN "qc_passed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "job_order_processing" ADD COLUMN "qc_passed_by" uuid;--> statement-breakpoint
ALTER TABLE "job_order_events" ADD CONSTRAINT "job_order_events_job_order_id_job_orders_id_fk" FOREIGN KEY ("job_order_id") REFERENCES "public"."job_orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_order_events" ADD CONSTRAINT "job_order_events_processing_id_job_order_processing_id_fk" FOREIGN KEY ("processing_id") REFERENCES "public"."job_order_processing"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_order_events" ADD CONSTRAINT "job_order_events_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "job_order_events_job_idx" ON "job_order_events" USING btree ("job_order_id","created_at");--> statement-breakpoint
ALTER TABLE "job_orders" ADD CONSTRAINT "job_orders_completed_by_users_id_fk" FOREIGN KEY ("completed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_order_processing" ADD CONSTRAINT "job_order_processing_qc_passed_by_users_id_fk" FOREIGN KEY ("qc_passed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_order_processing" ADD CONSTRAINT "job_order_processing_produced_nonnegative" CHECK ("job_order_processing"."quantity_produced" IS NULL OR "job_order_processing"."quantity_produced" >= 0);