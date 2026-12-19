import { RECORDED_ANSWERS, RECORDED_AT, RECORDED_TOPICS } from './sampleAnswer';
import type { Item, Letter, Result, Sentence } from './types';

// The sample decision. Every name, ticket and quote here is invented.
export const SAMPLE_LABEL = 'blast-radius-sample';

export const SAMPLE_SENTENCES: Sentence[] = [
  { id: 'A', topic: RECORDED_TOPICS[0]!, text: "We store all domain events in one Postgres table, partitioned by month." },
  { id: 'B', topic: RECORDED_TOPICS[1]!, text: "Consumers poll for new events, with LISTEN/NOTIFY as the wake-up." },
  { id: 'C', topic: RECORDED_TOPICS[2]!, text: "We keep events for 13 months, then move them to cold storage." },
  { id: 'D', topic: RECORDED_TOPICS[3]!, text: "Payloads are JSONB and the application validates them." },
];

// key, title, status (null for a page), owner, linked by nobody, then pairs of a letter and a line of its text
type Row = [string, string, string | null, string, 0 | 1, ...string[]];
const ROWS: Row[] = [
  ["PAY-41", "Add a refunds partition to the events table", "In progress", "Jonas Weber", 0, "A", "Create the 2027 partitions on the events table before refunds go live."],
  ["OPS-19", "Alert on events table bloat", "To do", "Luca Rossi", 1, "A", "Page on-call when the events table passes 400 GB."],
  ["Runbook", "Restore the event store", null, "Sara Lindqvist", 0, "A", "Restore the nightly snapshot.", "B", "Then restart every poller."],
  ["PAY-63", "Move payouts to the event consumer", "In progress", "Jonas Weber", 0, "B", "Subscribe with LISTEN and poll every five seconds."],
  ["LED-22", "Cut ledger lag below one second", "In progress", "Priya Nair", 1, "B", "Balances show up late because we only look for new work every few seconds.", "C", "The rebuild needs a full year of history to start from."],
  ["PAY-66", "Retry failed consumers", "To do", "Mai Tran", 1, "B", "On failure, go back to sleep until the next wake-up signal arrives."],
  ["OPS-33", "Raise the database connection limit", "To do", "Luca Rossi", 1, "B", "Each service keeps one connection open all day, just to be told about new work."],
  ["Onboarding", "How services read events", null, "Sara Lindqvist", 0, "B", "New services start by polling the event store."],
  ["OPS-27", "Schedule the cold storage export", "In progress", "Luca Rossi", 0, "C", "Export partitions older than 13 months.", "D", "Keep the payload as JSONB."],
  ["DATA-9", "Yearly revenue report", "To do", "Kenji Mori", 1, "C", "The report reads 12 months of raw events."],
  ["PAY-70", "Validate refund payloads", "In progress", "Mai Tran", 0, "D", "Check the JSONB payload in the service before insert."],
  ["DATA-4", "Copy events to the warehouse", "In progress", "Kenji Mori", 0, "A", "Read the events table every night.", "D", "Flatten the JSONB payload into columns."],
  ["API-14", "Publish event schemas", "To do", "Ana Souza", 0, "D", "Generate the docs from the application validators."],
  ["PAY-58", "Backfill chargeback events", "In progress", "Mai Tran", 0, "A", "Insert the missing rows into last month."],
  ["PAY-72", "Index events by account", "To do", "Mai Tran", 0, "A", "Add an index on account_id."],
  ["PAY-75", "Split settlement events", "To do", "Jonas Weber", 0, "A", "Write one event row per settlement line."],
  ["OPS-21", "Resize the primary database", "To do", "Luca Rossi", 0, "A", "The events table fills 80% of the disk."],
  ["OPS-30", "Tune autovacuum for events", "In progress", "Luca Rossi", 0, "A", "Vacuum the current month more often."],
  ["LED-18", "Rebuild balances from events", "To do", "Priya Nair", 0, "A", "Replay every event from the table."],
  ["API-9", "Event history endpoint", "In progress", "Ana Souza", 0, "A", "Read the history straight from the events table."],
  ["DATA-12", "Daily event counts", "To do", "Kenji Mori", 0, "A", "Count rows in the events table by month."],
  ["LED-25", "Audit event ordering", "To do", "Priya Nair", 0, "A", "Order by the sequence column in Postgres."],
  ["API-17", "Cursor paging for events", "To do", "Ana Souza", 0, "A", "The cursor is the event row id."],
  ["SEC-8", "Encrypt events at rest", "To do", "Omar Haddad", 0, "A", "Turn on disk encryption for the events database."],
  ["SEC-11", "Access review for events", "To do", "Omar Haddad", 0, "A", "List who can read the events table."],
  ["Diagram", "Payments architecture", null, "Sara Lindqvist", 0, "A", "All services write to one events table."],
  ["PAY-81", "Consumer health page", "To do", "Jonas Weber", 0, "B", "Show the last poll time per consumer."],
  ["LED-27", "Move ledger to a worker", "To do", "Priya Nair", 0, "B", "The worker polls for new events."],
  ["LED-31", "Dead letter handling", "In progress", "Priya Nair", 0, "B", "After five polls, park the event."],
  ["OPS-36", "Dashboard for consumer lag", "To do", "Luca Rossi", 0, "B", "Plot the age of the oldest unread event."],
  ["API-20", "Webhook fan-out", "To do", "Ana Souza", 0, "B", "Send webhooks when NOTIFY arrives."],
  ["Guide", "Writing a consumer", null, "Sara Lindqvist", 0, "B", "Start from the polling example."],
  ["DATA-15", "Restore an archived month", "To do", "Kenji Mori", 0, "C", "Load one month back from cold storage."],
  ["SEC-14", "Deletion requests in archives", "To do", "Omar Haddad", 0, "C", "Delete the person from old exports too."],
  ["FIN-6", "Seven-year audit export", "To do", "Omar Haddad", 0, "C", "Auditors need seven years of events."],
  ["Policy", "Data retention", null, "Sara Lindqvist", 0, "C", "Events are kept for 13 months."],
  ["Checklist", "Yearly audit", null, "Sara Lindqvist", 0, "C", "Ask for the export of last year."],
  ["PAY-77", "Reject unknown event types", "To do", "Jonas Weber", 0, "D", "Return 400 when the type is unknown."],
  ["API-22", "Version the payload format", "To do", "Ana Souza", 0, "D", "Add a version field to the JSON."],
  ["Naming", "Event naming rules", null, "Sara Lindqvist", 0, "D", "Use the past tense, like payment_settled."],
];

/** What each ticket or page says, and the sentence its first line is about. Not what AI answered. */
export const SAMPLE_TEXTS = ROWS.map(([, , , , , ...pairs]) => ({ about: pairs[0] as Letter, lines: pairs.filter((_, i) => i % 2 === 1) }));

export const SAMPLE_ITEMS: Item[] = ROWS.map(([key, title, status, owner, found], i) => {
  const kind = status === null ? 'page' : 'jira';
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
    ...RECORDED_ANSWERS[i]!,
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
  generatedAt: RECORDED_AT,
};
