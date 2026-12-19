import { useState } from 'react';
import type { PostOutcome } from '../shared/api';
import type { Decision, Item, Letter, Sentence } from '../shared/types';
import { calls } from './calls';
import { commentText, count, whereFrom } from './items';
import { Link, Marker } from './marks';
import type { Problem } from './useAnalysis';
import { PROBLEMS } from './words';

interface Props {
  decision: Decision;
  sentences: Sentence[];
  /** The sentence that would change, null when all of them do. */
  letter: Letter | null;
  items: Item[];
  /** What was posted before in this visit, so nobody posts twice. */
  posted: Record<string, PostOutcome>;
  onPosted: (outcomes: PostOutcome[]) => void;
  onClose: () => void;
}

export function CommentReview({ decision, sentences, letter, items, posted, onPosted, onClose }: Props) {
  const [drafts, setDrafts] = useState(() =>
    items.map((item) => ({ item, text: commentText(decision, sentences, letter, item), chosen: true })),
  );
  const [ticket, setTicket] = useState({
    chosen: false,
    title: `Follow up on the change to ${decision.title}`,
    text: `We may change this decision: ${decision.title}. These tickets rely on it: ${items.map((item) => item.key).join(', ')}.\n${decision.url}`,
  });
  const [ticketOutcome, setTicketOutcome] = useState<{ ok: boolean; key?: string; url?: string; message?: string } | null>(null);
  const [posting, setPosting] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);

  const toPost = drafts.filter((draft) => draft.chosen && draft.text.trim() && !posted[draft.item.id]?.ok);
  const withTicket = ticket.chosen && ticket.title.trim() !== '' && !ticketOutcome?.ok;
  const postedCount = drafts.filter((draft) => posted[draft.item.id]?.ok).length;
  const failedCount = drafts.filter((draft) => posted[draft.item.id]?.ok === false).length;
  const label = [toPost.length > 0 && `Post ${count(toPost.length, 'comment')}`, withTicket && 'create 1 ticket'].filter(Boolean).join(' and ');

  const change = (id: string, part: { text?: string; chosen?: boolean }) =>
    setDrafts((old) => old.map((draft) => (draft.item.id === id ? { ...draft, ...part } : draft)));

  async function post() {
    if (posting) return;
    setPosting(true);
    setProblem(null);
    const reply = await calls.post({
      pageId: decision.pageId,
      comments: toPost.map(({ item, text }) => ({ itemId: item.id, text: text.trim() })),
      followUp: withTicket ? { title: ticket.title.trim(), text: ticket.text.trim() } : undefined,
    });
    setPosting(false);
    if (!reply.ok) return setProblem(reply);
    onPosted(reply.data.outcomes);
    if (reply.data.followUp) setTicketOutcome(reply.data.followUp);
  }

  return (
    <section className="review" aria-labelledby="review-title">
      <h2 id="review-title" tabIndex={-1}>
        {postedCount === 0 ? `Review ${count(drafts.length, 'comment')}` : `${postedCount} of ${count(drafts.length, 'comment')} posted`}
      </h2>
      <p className="second">Each one is posted to Jira as you. Nothing is posted until you press the button.</p>
      <ul>
        {drafts.map(({ item, text, chosen }) => {
          const outcome = posted[item.id];
          return (
            <li key={item.id}>
              <label className="choose">
                <input
                  type="checkbox"
                  checked={chosen || outcome?.ok === true}
                  disabled={posting || outcome?.ok}
                  onChange={(event) => change(item.id, { chosen: event.target.checked })}
                />
                <Marker item={item} />
                <span>
                  <span className="title">{item.title}</span>
                  <span className="where">{whereFrom(item, decision)}</span>
                </span>
              </label>
              {outcome?.ok ? (
                <p className="outcome">Posted. {outcome.url && <Link url={outcome.url}>Open the comment on {item.key}</Link>}</p>
              ) : (
                <>
                  {outcome && (
                    <p className="outcome failed">
                      <strong>Not posted.</strong> {outcome.message}
                    </p>
                  )}
                  <textarea
                    aria-label={`Comment on ${item.key}`}
                    value={text}
                    rows={6}
                    disabled={posting || !chosen}
                    onChange={(event) => change(item.id, { text: event.target.value })}
                  />
                </>
              )}
            </li>
          );
        })}
        <li>
          <label className="choose">
            <input
              type="checkbox"
              checked={ticket.chosen}
              disabled={posting || ticketOutcome?.ok}
              onChange={(event) => setTicket({ ...ticket, chosen: event.target.checked })}
            />
            <span className="title">Also create one follow-up ticket</span>
          </label>
          {ticketOutcome?.ok ? (
            <p className="outcome">Created. {ticketOutcome.url && <Link url={ticketOutcome.url}>Open {ticketOutcome.key}</Link>}</p>
          ) : (
            ticket.chosen && (
              <>
                {ticketOutcome && (
                  <p className="outcome failed">
                    <strong>Not created.</strong> {ticketOutcome.message}
                  </p>
                )}
                <input
                  type="text"
                  aria-label="Ticket title"
                  value={ticket.title}
                  disabled={posting}
                  onChange={(event) => setTicket({ ...ticket, title: event.target.value })}
                />
                <textarea
                  aria-label="Ticket text"
                  value={ticket.text}
                  rows={3}
                  disabled={posting}
                  onChange={(event) => setTicket({ ...ticket, text: event.target.value })}
                />
              </>
            )
          )}
        </li>
      </ul>
      <div className="review-foot">
        {label && (
          <button type="button" className="button primary" aria-disabled={posting} onClick={post}>
            {label}
          </button>
        )}
        <button type="button" className="button" onClick={onClose}>
          {postedCount > 0 ? 'Back to the plan' : 'Cancel'}
        </button>
        <p role="status">
          {posting
            ? 'Posting'
            : problem
              ? `${PROBLEMS[problem.code].title} Nothing was posted. ${PROBLEMS[problem.code].next}`
              : failedCount > 0
                ? `${count(failedCount, 'comment')} not posted. The rest are done.`
                : postedCount > 0
                  ? `${count(postedCount, 'comment')} posted.`
                  : ''}
        </p>
      </div>
    </section>
  );
}
