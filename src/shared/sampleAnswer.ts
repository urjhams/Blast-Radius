import type { Evidence, Item } from './types';

// What claude-sonnet-5-5 answered for the sample on the demo site on 19 December 2026. Recorded from the app's log, not edited.
export const RECORDED_AT = '2026-12-19T13:10:02.927Z';
export const RECORDED_TOPICS = ["Event table storage", "Consumer polling", "Event retention", "Payload format"];

type Row = [Item['impact'], Item['confidence'], string, ...string[]];
/** In the order of the sample items: impact, confidence, reason, then letter and quote pairs. */
const ROWS: Row[] = [
  // Add a refunds partition to the events table
  ["affected", "high", "Creating partitions depends on the single partitioned Postgres events table.", "A", "Create the 2027 partitions on the events table before refunds go live."],
  // Alert on events table bloat
  ["affected", "medium", "Alert threshold is tuned to the single events table and its partitioning.", "A", "Page on-call when the events table passes 400 GB."],
  // Restore the event store
  ["affected", "medium", "Restore runbook assumes Postgres event store and polling consumers.", "A", "Restore the nightly snapshot.", "B", "Then restart every poller."],
  // Move payouts to the event consumer
  ["affected", "high", "Consumer code is built on LISTEN/NOTIFY wake-up and polling.", "B", "Subscribe with LISTEN and poll every five seconds."],
  // Cut ledger lag below one second
  ["affected", "medium", "Work depends on the polling design and on retained event history.", "B", "Balances show up late because we only look for new work every few seconds.", "C", "The rebuild needs a full year of history to start from."],
  // Retry failed consumers
  ["affected", "high", "Retry logic depends on the wake-up signal consumer model.", "B", "On failure, go back to sleep until the next wake-up signal arrives."],
  // Raise the database connection limit
  ["affected", "medium", "Open connections exist because of LISTEN/NOTIFY wake-ups.", "B", "Each service keeps one connection open all day, just to be told about new work."],
  // How services read events
  ["review", "medium", "Guide describes polling and LISTEN/NOTIFY consumption, which may change.", "B", "New services start by polling the event store."],
  // Schedule the cold storage export
  ["affected", "high", "Export job is built on the 13-month retention and monthly partitions.", "C", "Export partitions older than 13 months.", "A", "We keep 13 months of events."],
  // Yearly revenue report
  ["review", "medium", "Report reads raw events that retention and storage layout govern.", "C", "The report reads 12 months of raw events.", "A", "The report reads 12 months of raw events."],
  // Validate refund payloads
  ["affected", "high", "Validation code relies on JSONB payloads validated by the application.", "D", "Check the JSONB payload in the service before insert."],
  // Copy events to the warehouse
  ["affected", "high", "Nightly job reads the Postgres table and flattens JSONB payloads.", "D", "Flatten the JSONB payload into columns.", "A", "Read the events table every night."],
  // Publish event schemas
  ["affected", "high", "Docs generation relies on application validators for payloads.", "D", "Generate the docs from the application validators."],
  // Backfill chargeback events
  ["affected", "high", "Backfill inserts into last month's partition of the events table.", "A", "Insert the missing rows into last month."],
  // Index events by account
  ["affected", "high", "Index is defined on the Postgres events table, across partitions.", "A", "Add an index on account_id."],
  // Split settlement events
  ["affected", "medium", "Writes event rows into the Postgres events table, with JSONB payloads.", "A", "Write one event row per settlement line."],
  // Resize the primary database
  ["affected", "medium", "Disk sizing depends on events being stored in primary Postgres, with retention.", "A", "The events table fills 80% of the disk."],
  // Tune autovacuum for events
  ["affected", "high", "Autovacuum tuning targets the current monthly partition of the events table.", "A", "Vacuum the current month more often."],
  // Rebuild balances from events
  ["affected", "high", "Replay job reads all events from the Postgres table.", "A", "Replay every event from the table."],
  // Event history endpoint
  ["affected", "high", "Endpoint queries the single Postgres events table directly.", "A", "Read the history straight from the events table."],
  // Daily event counts
  ["affected", "high", "Query counts rows in the single monthly-partitioned events table.", "A", "Count rows in the events table by month.", "C", "Our events live in Postgres today."],
  // Audit event ordering
  ["affected", "medium", "Ordering relies on a Postgres sequence column in the events table.", "A", "Order by the sequence column in Postgres."],
  // Cursor paging for events
  ["affected", "medium", "Cursor paging depends on row ids in the single Postgres table.", "A", "The cursor is the event row id."],
  // Encrypt events at rest
  ["review", "medium", "Encryption is set on the Postgres events database.", "A", "Turn on disk encryption for the events database."],
  // Access review for events
  ["review", "medium", "Access review covers the events table in Postgres; owner should check.", "A", "List who can read the events table."],
  // Payments architecture
  ["review", "medium", "Architecture page describes the single events table decision.", "A", "All services write to one events table."],
  // Consumer health page
  ["affected", "medium", "Page displays poll times, which depend on the polling model.", "B", "Show the last poll time per consumer."],
  // Move ledger to a worker
  ["affected", "high", "Worker is built on polling with LISTEN/NOTIFY wake-up.", "B", "The worker polls for new events."],
  // Dead letter handling
  ["affected", "high", "Dead letter logic relies on polling consumers woken by LISTEN/NOTIFY.", "B", "Consumers are woken up with LISTEN/NOTIFY."],
  // Dashboard for consumer lag
  ["review", "medium", "Lag dashboard measures consumers that poll and wake via NOTIFY.", "B", "Plot the age of the oldest unread event."],
  // Webhook fan-out
  ["affected", "high", "Webhook sending is triggered by LISTEN/NOTIFY wake-ups.", "B", "Send webhooks when NOTIFY arrives."],
  // Writing a consumer
  ["review", "medium", "Guide teaches consumers built on polling with LISTEN/NOTIFY.", "B", "Start from the polling example."],
  // Restore an archived month
  ["affected", "high", "Restore job relies on cold-storage archiving of monthly data.", "C", "Load one month back from cold storage."],
  // Deletion requests in archives
  ["review", "medium", "Deletion in archives depends on events moving to cold storage after 13 months.", "C", "Delete the person from old exports too."],
  // Seven-year audit export
  ["review", "medium", "Audit export needs longer history than the 13-month retention provides.", "C", "Auditors need seven years of events."],
  // Data retention
  ["review", "high", "Policy document restates the 13-month retention decision.", "C", "Events are kept for 13 months."],
  // Yearly audit
  ["review", "medium", "Audit relies on 13-month retention for exports of last year.", "C", "We keep 13 months of events."],
  // Reject unknown event types
  ["affected", "high", "Rejecting unknown types is application-level payload validation.", "D", "Return 400 when the type is unknown."],
  // Version the payload format
  ["affected", "medium", "Versioning change is built directly on JSONB payload format.", "D", "Add a version field to the JSON."],
  // Event naming rules
  ["review", "medium", "Naming guide states payloads are JSONB, which the decision sets.", "D", "Event payloads are JSONB."],
];

export const RECORDED_ANSWERS = ROWS.map(([impact, confidence, reason, ...pairs]) => ({
  impact,
  confidence,
  reason,
  evidence: pairs.flatMap((sentence, i): Evidence[] => (i % 2 ? [] : [{ sentence: sentence as Evidence['sentence'], quote: pairs[i + 1]! }])),
}));
