import type { Evidence, Item, Letter, Result, Sentence } from './types';

// The sample decision. Every name, ticket and quote here is invented.
export const SAMPLE_LABEL = 'blast-radius-sample';

export const SAMPLE_SENTENCES: Sentence[] = [
  { id: 'A', topic: "one Postgres table", text: "We store all domain events in one Postgres table, partitioned by month." },
  { id: 'B', topic: "LISTEN/NOTIFY", text: "Consumers poll for new events, with LISTEN/NOTIFY as the wake-up." },
  { id: 'C', topic: "13 months", text: "We keep events for 13 months, then move them to cold storage." },
  { id: 'D', topic: "JSONB", text: "Payloads are JSONB and the application validates them." },
];

// key, title, status (null for a page), owner, impact, found by AI, reason, then letter and quote pairs
type Row = [string, string, string | null, string, 'a' | 'r', 0 | 1, string, ...string[]];
const ROWS: Row[] = [
  ["PAY-41", "Add a refunds partition to the events table", "In progress", "Jonas Weber", 'a', 0, "It builds on the table this sentence defines.", 'A', "Create the 2027 partitions on the events table before refunds go live."],
  ["OPS-19", "Alert on events table bloat", "To do", "Luca Rossi", 'a', 1, "The alert only makes sense while events live in Postgres.", 'A', "Page on-call when the events table passes 400 GB."],
  ["Runbook", "Restore the event store", null, "Sara Lindqvist", 'r', 0, "Both the store and the way consumers read it may change.", 'A', "Restore the nightly snapshot.", 'B', "Then restart every poller."],
  ["PAY-63", "Move payouts to the event consumer", "In progress", "Jonas Weber", 'a', 0, "It copies the polling pattern from this sentence.", 'B', "Subscribe with LISTEN and poll every five seconds."],
  ["LED-22", "Cut ledger lag below one second", "In progress", "Priya Nair", 'a', 1, "Its plan is to tune polling that would no longer exist.", 'B', "Lag comes from the polling interval.", 'C', "Rebuild the ledger from 13 months of events."],
  ["PAY-66", "Retry failed consumers", "To do", "Mai Tran", 'a', 1, "There is no NOTIFY to wait for if this changes.", 'B', "On failure, wait for the next NOTIFY."],
  ["OPS-33", "Raise the connection limit for listeners", "To do", "Luca Rossi", 'a', 1, "The limit is sized for this pattern.", 'B', "Each consumer holds one LISTEN connection."],
  ["Onboarding", "How services read events", null, "Sara Lindqvist", 'r', 0, "New joiners would learn the old pattern.", 'B', "New services start by polling the event store."],
  ["OPS-27", "Schedule the cold storage export", "In progress", "Luca Rossi", 'a', 0, "It depends on the limit and on the payload format.", 'C', "Export partitions older than 13 months.", 'D', "Keep the payload as JSONB."],
  ["DATA-9", "Yearly revenue report", "To do", "Kenji Mori", 'r', 1, "It still works if events are kept as long.", 'C', "The report reads 12 months of raw events."],
  ["PAY-70", "Validate refund payloads", "In progress", "Mai Tran", 'a', 0, "The check is written for a JSONB column.", 'D', "Check the JSONB payload in the service before insert."],
  ["DATA-4", "Copy events to the warehouse", "In progress", "Kenji Mori", 'a', 0, "It copies the table, and it unpacks the payload format.", 'A', "Read the events table every night.", 'D', "Flatten the JSONB payload into columns."],
  ["API-14", "Publish event schemas", "To do", "Ana Souza", 'r', 0, "Schemas may move into the new store.", 'D', "Generate the docs from the application validators."],
  ["PAY-58", "Backfill chargeback events", "In progress", "Mai Tran", 'a', 0, "It writes rows straight into this table.", 'A', "Insert the missing rows into last month."],
  ["PAY-72", "Index events by account", "To do", "Mai Tran", 'a', 0, "The index is added to this table.", 'A', "Add an index on account_id."],
  ["PAY-75", "Split settlement events", "To do", "Jonas Weber", 'a', 0, "It changes the rows this table stores.", 'A', "Write one event row per settlement line."],
  ["OPS-21", "Resize the primary database", "To do", "Luca Rossi", 'a', 0, "The disk is sized for this table.", 'A', "The events table fills 80% of the disk."],
  ["OPS-30", "Tune autovacuum for events", "In progress", "Luca Rossi", 'a', 0, "The tuning is for a Postgres table.", 'A', "Vacuum the current month more often."],
  ["LED-18", "Rebuild balances from events", "To do", "Priya Nair", 'a', 0, "It reads every event from this table.", 'A', "Replay every event from the table."],
  ["API-9", "Event history endpoint", "In progress", "Ana Souza", 'a', 0, "It reads the history from this table.", 'A', "Read the history straight from the events table."],
  ["DATA-12", "Daily event counts", "To do", "Kenji Mori", 'r', 0, "The count works on any store, but the query would change.", 'A', "Count rows in the events table by month."],
  ["LED-25", "Audit event ordering", "To do", "Priya Nair", 'r', 0, "The order comes from Postgres today.", 'A', "Order by the sequence column in Postgres."],
  ["API-17", "Cursor paging for events", "To do", "Ana Souza", 'r', 0, "The cursor may need another key.", 'A', "The cursor is the event row id."],
  ["SEC-8", "Encrypt events at rest", "To do", "Omar Haddad", 'r', 0, "Encryption is set up per database.", 'A', "Turn on disk encryption for the events database."],
  ["SEC-11", "Access review for events", "To do", "Omar Haddad", 'r', 0, "The access list would move with the events.", 'A', "List who can read the events table."],
  ["Diagram", "Payments architecture", null, "Sara Lindqvist", 'r', 0, "The picture would be out of date.", 'A', "All services write to one events table."],
  ["PAY-81", "Consumer health page", "To do", "Jonas Weber", 'r', 0, "The page shows poll times.", 'B', "Show the last poll time per consumer."],
  ["LED-27", "Move ledger to a worker", "To do", "Priya Nair", 'r', 0, "The worker would read events another way.", 'B', "The worker polls for new events."],
  ["LED-31", "Dead letter handling", "In progress", "Priya Nair", 'r', 0, "The limit counts polls.", 'B', "After five polls, park the event."],
  ["OPS-36", "Dashboard for consumer lag", "To do", "Luca Rossi", 'r', 0, "The chart assumes consumers poll.", 'B', "Plot the age of the oldest unread event."],
  ["API-20", "Webhook fan-out", "To do", "Ana Souza", 'r', 0, "The trigger may go away.", 'B', "Send webhooks when NOTIFY arrives."],
  ["Guide", "Writing a consumer", null, "Sara Lindqvist", 'r', 0, "New consumers would copy the old pattern.", 'B', "Start from the polling example."],
  ["DATA-15", "Restore an archived month", "To do", "Kenji Mori", 'r', 0, "The restore starts from cold storage.", 'C', "Load one month back from cold storage."],
  ["SEC-14", "Deletion requests in archives", "To do", "Omar Haddad", 'r', 0, "The exports may live somewhere else.", 'C', "Delete the person from old exports too."],
  ["FIN-6", "Seven-year audit export", "To do", "Omar Haddad", 'r', 0, "Auditors need more than 13 months either way.", 'C', "Auditors need seven years of events."],
  ["Policy", "Data retention", null, "Sara Lindqvist", 'r', 0, "The policy repeats this limit.", 'C', "Events are kept for 13 months."],
  ["Checklist", "Yearly audit", null, "Sara Lindqvist", 'r', 0, "The export may have another name.", 'C', "Ask for the export of last year."],
  ["PAY-77", "Reject unknown event types", "To do", "Jonas Weber", 'a', 0, "The check runs in the application.", 'D', "Return 400 when the type is unknown."],
  ["API-22", "Version the payload format", "To do", "Ana Souza", 'r', 0, "The version lives inside the payload.", 'D', "Add a version field to the JSON."],
  ["Naming", "Event naming rules", null, "Sara Lindqvist", 'r', 0, "Names would still apply to another format.", 'D', "Use the past tense, like payment_settled."],
];

export const SAMPLE_ITEMS: Item[] = ROWS.map(([key, title, status, owner, impact, found, reason, ...pairs], i) => {
  const kind = status === null ? 'page' : 'jira';
  const evidence: Evidence[] = [];
  for (let p = 0; p < pairs.length; p += 2) evidence.push({ sentence: pairs[p] as Letter, quote: pairs[p + 1]! });
  return {
    id: `${kind}:${10000 + i}`,
    kind,
    key,
    title,
    url: `https://example.atlassian.net/${kind === 'jira' ? 'browse' : 'wiki'}/${key}`,
    owner,
    status,
    source: found ? 'found' : 'linked',
    state: 'checked',
    impact: impact === 'a' ? 'affected' : 'review',
    confidence: impact === 'a' ? 'high' : 'medium',
    evidence,
    reason,
    answer: null,
  };
});

export const SAMPLE_RESULT: Result = {
  decision: {
    pageId: 'sample',
    title: 'Postgres for the event store',
    url: 'https://example.atlassian.net/wiki/sample',
    meta: 'ADR-012, accepted March 2025',
    version: 1,
    isSample: true,
  },
  sentences: SAMPLE_SENTENCES,
  items: SAMPLE_ITEMS,
  notAffected: 0,
  found: SAMPLE_ITEMS.length,
  checked: SAMPLE_ITEMS.length,
  savedAnswer: true,
  generatedAt: '2026-12-19T08:00:00.000Z',
};
