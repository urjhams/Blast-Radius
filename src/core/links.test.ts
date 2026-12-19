import { expect, test } from 'vitest';
import { pageLinks } from './links';

const SITE = 'https://a.atlassian.net';

test('finds tickets and pages of this site only', () => {
  const html =
    '<a href="https://a.atlassian.net/browse/PAY-41">x</a><a href="/jira/software/projects/OPS/boards/1?a=1&amp;selectedIssue=OPS-19">x</a>' +
    '<a href="https://evil.example/browse/BAD-1">x</a><a href="https://a.atlassian.net/browse/PAY-41%22)%20OR">x</a>' +
    '<a href="https://a.atlassian.net/wiki/spaces/ENG/pages/123/Title">x</a><a href="/wiki/pages/viewpage.action?pageId=456">x</a><a href="http://[bad">x</a>' +
    '<ac:structured-macro ac:name="jira"><ac:parameter ac:name="server">Jira</ac:parameter><ac:parameter ac:name="key">LED-22</ac:parameter></ac:structured-macro>' +
    '<ac:structured-macro ac:name="jira"><ac:parameter ac:name="jqlQuery">project = X</ac:parameter></ac:structured-macro>' +
    '<ac:link><ri:page ri:space-key="OPS" ri:content-title="Q&amp;A" /></ac:link><ac:link><ri:page ri:content-title="Runbook" /></ac:link>';
  expect(pageLinks(html, SITE)).toEqual({
    tickets: ['PAY-41', 'OPS-19', 'LED-22'],
    pageIds: ['123', '456'],
    pageTitles: [{ title: 'Q&A', space: 'OPS' }, { title: 'Runbook', space: null }],
  });
});
