import { useEffect, useState, type FormEvent } from 'react';
import type { Calls, Place, Reply } from '../shared/api';
import { calls } from './calls';
import { count } from './items';
import { Brand, Link } from './marks';
import { PROBLEMS } from './words';

type HomeData = Extract<Awaited<ReturnType<Calls['home']>>, { ok: true }>['data'];

export function Home() {
  const [home, setHome] = useState<HomeData | null>(null);
  const [problem, setProblem] = useState<keyof typeof PROBLEMS | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [message, setMessage] = useState('');
  const [progress, setProgress] = useState('');

  /** Runs one call, then reads the home page again. */
  async function run<T>(call: () => Promise<Reply<T>>, done: (data: T) => string) {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    setMessage('');
    const reply = await call();
    if (reply.ok) setMessage(done(reply.data));
    else setProblem(reply.code);
    await load();
    setBusy(false);
    setProgress('');
    setConfirming(false);
  }

  async function load() {
    const reply = await calls.home();
    if (reply.ok) setHome(reply.data);
    else setProblem(reply.code);
  }
  useEffect(() => void load(), []);

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const input = { projectId: String(form.get('project')), spaceId: String(form.get('space')) };
    void run(
      () => createAll(input),
      ({ items, unfinished }) =>
        unfinished ? `${count(items, 'item')} made so far. Press Continue to make the rest.` : `ADR-012 and ${count(items, 'item')} are ready. Open it, then press Blast Radius in the small row under its title.`,
    );
  }

  /** One call cannot make everything in time, so this asks again until it is done. */
  async function createAll(input: Parameters<Calls['createSample']>[0]) {
    let reply = await calls.createSample(input);
    for (let more = 0; more < 8 && reply.ok && reply.data.unfinished; more += 1) {
      setProgress(`${count(reply.data.items, 'item')} made so far.`);
      reply = await calls.createSample(input);
    }
    return reply;
  }

  const needsForm = home && (!home.sample || home.sampleUnfinished);

  return (
    <div className="screen">
      <header>
        <Brand />
      </header>
      <main className="home">
        <h1>See what relies on a decision before you change it.</h1>
        <p>Open a Confluence page that holds a decision and press Blast Radius in the small row under its title. You see every ticket and page that relies on it, also the ones nobody linked.</p>

        {home && (
          <section aria-labelledby="sample-title">
            <h2 id="sample-title">Sample decision</h2>
            {home.sampleUnfinished ? (
              <p>Creating the sample stopped halfway. Continue, or remove what is there.</p>
            ) : home.sample ? (
              <p>ADR-012, Postgres for the event store, with {count(home.sample.items, 'item')} in Jira and Confluence. All names in it are invented.</p>
            ) : (
              <p>Try it without touching your own work. This creates one decision page and 40 tickets and pages with invented names, in the Jira project and the Confluence space you choose. You can remove them here.</p>
            )}
            {confirming ? (
              <>
                <p>
                  This deletes the page ADR-012 and the {home.sample ? count(home.sample.items, 'ticket and page', 'tickets and pages') : 'tickets and pages'} the app created with it. Nothing else is touched. You cannot undo this.
                </p>
                <div className="answers">
                  <button
                    type="button"
                    className="button primary"
                    aria-disabled={busy}
                    onClick={() => run(calls.removeSample, ({ removed }) => `${count(removed, 'item')} deleted.`)}
                  >
                    Remove sample
                  </button>
                  <button type="button" className="button" autoFocus onClick={() => setConfirming(false)}>
                    Keep it
                  </button>
                </div>
              </>
            ) : (
              <>
                {needsForm && home.projects.length === 0 && (
                  <p>It needs a Jira project you can create tickets in. Ask a site admin for access, or to connect Jira.</p>
                )}
                {needsForm && home.projects.length > 0 && (
                  <form onSubmit={create}>
                    <div className="choices">
                      <Choice label="Jira project" name="project" places={home.projects} />
                      <Choice label="Confluence space" name="space" places={home.spaces} />
                    </div>
                    <button type="submit" className="button primary" aria-disabled={busy}>
                      {home.sampleUnfinished ? 'Continue creating the sample' : 'Create sample decision'}
                    </button>
                  </form>
                )}
                {(home.sample || home.sampleUnfinished) && (
                  <div className="answers">
                    {home.sample && !home.sampleUnfinished && <Link url={home.sample.url}>Open ADR-012</Link>}
                    <button type="button" className="button" onClick={() => setConfirming(true)}>
                      Remove sample
                    </button>
                  </div>
                )}
              </>
            )}
          </section>
        )}
        <p role="status">{busy ? `Working on it. This can take a minute. ${progress}` : message}</p>
        {problem && (
          <p role="alert">
            <strong>{PROBLEMS[problem].title}</strong> {PROBLEMS[problem].next}
          </p>
        )}

        {home && (
          <section aria-labelledby="decisions-title">
            <h2 id="decisions-title">Your decisions</h2>
            {home.decisions.length === 0 ? (
              <p>No page has the label “decision” yet. Add it to a page and the page shows up here.</p>
            ) : (
              <ul>
                {home.decisions.map((decision) => (
                  <li key={decision.pageId}>
                    <Link url={decision.url}>{decision.title}</Link>
                    <span className="where">{decision.meta}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </main>
    </div>
  );
}

function Choice({ label, name, places }: { label: string; name: string; places: Place[] }) {
  return (
    <label>
      {label}
      <select name={name}>
        {places.map((place) => (
          <option key={place.id} value={place.id}>
            {place.name}
          </option>
        ))}
      </select>
    </label>
  );
}
