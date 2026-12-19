import type { Evidence, Item } from './types';

// What claude-sonnet-5-5 answered for the sample on the demo site on 19 December 2026. Recorded from the app's log, not edited.
export const RECORDED_AT = '2026-12-19T12:41:47.072Z';
export const RECORDED_TOPICS = ["Events table", "Consumer polling", "Event retention", "JSONB payloads"];

type Row = [Item['impact'], Item['confidence'], string, ...string[]];
/** In the order of the sample items: impact, confidence, reason, then letter and quote pairs. */
const ROWS: Row[] = [
  // Add a refunds partition to the events table
  ["affected", "high", "Creates partitions on the monthly-partitioned events table.", "A", "Create the 2027 partitions on the events table before refunds go live."],
  // Alert on events table bloat
  ["affected", "high", "Alert is built on a single events table in Postgres.", "A", "Page on-call when the events table passes 400 GB."],
  // Restore the event store
  ["affected", "medium", "Restore procedure assumes Postgres event store and polling consumers.", "B", "Then restart every poller.", "A", "Restore the nightly snapshot."],
  // Move payouts to the event consumer
  ["affected", "high", "Consumer built on polling with LISTEN/NOTIFY wake-up.", "B", "Subscribe with LISTEN and poll every five seconds."],
  // Cut ledger lag below one second
  ["affected", "high", "Ticket work depends on polling and LISTEN/NOTIFY and the 13-month retention.", "B", "Lag comes from the polling interval.", "C", "Rebuild the ledger from 13 months of events."],
  // Retry failed consumers
  ["affected", "high", "Retry logic depends on LISTEN/NOTIFY wake-ups for consumers.", "B", "On failure, wait for the next NOTIFY."],
  // Raise the connection limit for listeners
  ["affected", "high", "Connection limit is sized for per-consumer LISTEN connections.", "B", "Each consumer holds one LISTEN connection."],
  // How services read events
  ["review", "medium", "Guide describes the polling and LISTEN/NOTIFY mechanism; wording may need updating.", "B", "Consumers are woken up with LISTEN/NOTIFY."],
  // Schedule the cold storage export
  ["affected", "high", "Export job depends on 13-month retention and partitions with JSONB payloads.", "C", "Export partitions older than 13 months.", "D", "Keep the payload as JSONB."],
  // Yearly revenue report
  ["affected", "medium", "Report reads raw events that exist only within the retention window.", "C", "The report reads 12 months of raw events."],
  // Validate refund payloads
  ["affected", "high", "Application-side validation of JSONB payloads is the decision itself.", "D", "Check the JSONB payload in the service before insert."],
  // Copy events to the warehouse
  ["affected", "high", "Nightly job reads the Postgres events table and flattens JSONB.", "A", "Read the events table every night.", "D", "Flatten the JSONB payload into columns."],
  // Publish event schemas
  ["review", "medium", "Docs describe payload schemas validated by the application.", "D", "Generate the docs from the application validators."],
  // Backfill chargeback events
  ["affected", "medium", "Inserts rows into the monthly partitioned Postgres events table.", "A", "Insert the missing rows into last month."],
  // Index events by account
  ["affected", "medium", "Index is built on the Postgres events table, which is partitioned.", "A", "Add an index on account_id."],
  // Split settlement events
  ["affected", "medium", "Writes event rows into the Postgres events table.", "A", "Write one event row per settlement line."],
  // Resize the primary database
  ["review", "medium", "Disk sizing depends on events being stored in primary Postgres; check if that changes.", "A", "The events table fills 80% of the disk."],
  // Tune autovacuum for events
  ["affected", "high", "Autovacuum tuning targets the current monthly partition of the Postgres table.", "A", "Vacuum the current month more often."],
  // Rebuild balances from events
  ["affected", "medium", "Replay reads all events from the Postgres table, and retention affects completeness.", "A", "Replay every event from the table."],
  // Event history endpoint
  ["affected", "high", "Endpoint reads directly from the single Postgres events table.", "A", "Read the history straight from the events table."],
  // Daily event counts
  ["affected", "high", "Query counts rows in the single events table, which is partitioned by month.", "A", "Count rows in the events table by month."],
  // Audit event ordering
  ["affected", "medium", "Ordering relies on events being in a Postgres table with a sequence column.", "A", "Order by the sequence column in Postgres."],
  // Cursor paging for events
  ["affected", "medium", "Cursor depends on the row id in the single partitioned Postgres table.", "A", "The cursor is the event row id."],
  // Encrypt events at rest
  ["affected", "medium", "Disk encryption setting is tied to events living in Postgres.", "A", "Turn on disk encryption for the events database."],
  // Access review for events
  ["review", "medium", "Access audit covers the events table, which the decision defines.", "A", "List who can read the events table."],
  // Payments architecture
  ["review", "medium", "Architecture page describes the single Postgres events table.", "A", "All services write to one events table."],
  // Consumer health page
  ["review", "medium", "Page displays poll times; it would mostly survive but should be checked.", "B", "Show the last poll time per consumer."],
  // Move ledger to a worker
  ["affected", "high", "The worker is built on polling the event table with NOTIFY wake-up.", "B", "The worker polls for new events."],
  // Dead letter handling
  ["affected", "medium", "Dead-letter logic counts polls, which depends on the polling consumer model.", "B", "After five polls, park the event."],
  // Dashboard for consumer lag
  ["review", "medium", "Dashboard reports lag from polled events; it likely survives but needs checking.", "B", "Plot the age of the oldest unread event."],
  // Webhook fan-out
  ["affected", "high", "Webhook sending is triggered by LISTEN/NOTIFY wake-ups, which the decision defines.", "B", "Send webhooks when NOTIFY arrives."],
  // Writing a consumer
  ["review", "medium", "Guide describes consumer polling and wake-up approach.", "B", "Consumers are woken up with LISTEN/NOTIFY."],
  // Restore an archived month
  ["affected", "medium", "Restore job relies on monthly archives in cold storage after 13 months.", "C", "Load one month back from cold storage."],
  // Deletion requests in archives
  ["review", "medium", "Deletion handling covers archives created by the retention move.", "C", "Delete the person from old exports too."],
  // Seven-year audit export
  ["review", "medium", "Audit need conflicts with 13-month retention; owner should check.", "C", "Auditors need seven years of events."],
  // Data retention
  ["review", "high", "Retention document states the 13-month policy.", "C", "Events are kept for 13 months."],
  // Yearly audit
  ["review", "medium", "Audit relies on the 13-month retention window for exports.", "C", "We keep 13 months of events."],
  // Reject unknown event types
  ["affected", "medium", "Application-side validation of payloads is what rejects unknown types.", "D", "Return 400 when the type is unknown."],
  // Version the payload format
  ["affected", "medium", "Versioning field is built on JSON payloads validated by the application.", "D", "Add a version field to the JSON."],
  // Event naming rules
  ["review", "medium", "Naming rules document mentions JSONB payloads.", "D", "Event payloads are JSONB."],
];

export const RECORDED_ANSWERS = ROWS.map(([impact, confidence, reason, ...pairs]) => ({
  impact,
  confidence,
  reason,
  evidence: pairs.flatMap((sentence, i): Evidence[] => (i % 2 ? [] : [{ sentence: sentence as Evidence['sentence'], quote: pairs[i + 1]! }])),
}));
