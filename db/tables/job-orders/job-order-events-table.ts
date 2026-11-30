// db/tables/job-orders/job-order-events-table.ts
// An audit trail of every stage move, QC result, close and reopen.

import { index, pgTable, text, uuid, varchar } from "drizzle-orm/pg-core"
import { relations } from "drizzle-orm"
import { id, created_at } from "@/db/schemaHelpers"
import { UsersTable } from "../user-table"
import { JobOrdersTable } from "./job-orders-table"
import { JobOrderProcessingTable } from "./job-order-processing-table"

export const JobOrderEventsTable = pgTable(
    "job_order_events",
    {
        id,
        job_order_id: uuid().notNull().references(() => JobOrdersTable.id, { onDelete: "cascade" }),
        processing_id: uuid().references(() => JobOrderProcessingTable.id, { onDelete: "set null" }),
        actor_id: uuid().references(() => UsersTable.id, { onDelete: "set null" }),

        // e.g. "stage", "qc_pass", "qc_fail", "hold", "resume", "job_closed", "job_reopened"
        event_type: varchar().notNull(),
        from_status: varchar(),
        to_status: varchar(),
        note: text(),

        created_at,
    },
    t => [index("job_order_events_job_idx").on(t.job_order_id, t.created_at)],
)

export const JobOrderEventsRelations = relations(JobOrderEventsTable, ({ one }) => ({
    jobOrder: one(JobOrdersTable, { fields: [JobOrderEventsTable.job_order_id], references: [JobOrdersTable.id] }),
    processing: one(JobOrderProcessingTable, { fields: [JobOrderEventsTable.processing_id], references: [JobOrderProcessingTable.id] }),
    actor: one(UsersTable, { fields: [JobOrderEventsTable.actor_id], references: [UsersTable.id] }),
}))
