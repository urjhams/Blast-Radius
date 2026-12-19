import type { ErrorCode } from '../shared/api';

/** What happened and what to do next, for every way a call can fail. */
export const PROBLEMS: Record<ErrorCode, { title: string; next: string }> = {
  no_jira: { title: 'Jira is not connected.', next: 'Ask a site admin to connect it, then open this again.' },
  no_access: { title: 'You cannot open this page or its tickets.', next: 'Ask the owner of the page for access, then try again.' },
  no_decision_text: {
    title: 'This page has no decision text.',
    next: 'Add a heading called Decision and write the decision under it, in one to six sentences.',
  },
  ai_limit: { title: 'The AI limit for this hour is reached.', next: 'Linked items stay here. Try again in an hour.' },
  ai_failed: { title: 'The AI did not answer.', next: 'Linked items stay here. Try again now.' },
  daily_cap: { title: 'This site has used its 20 checks for today.', next: 'Try again tomorrow.' },
  bad_input: { title: 'This request was not understood.', next: 'Reload the page, then try again.' },
  unknown: { title: 'Something went wrong.', next: 'Try again. If it keeps happening, tell your site admin.' },
};
