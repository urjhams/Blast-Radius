import { route } from '@forge/api';
import { expect, test, vi } from 'vitest';
import { products } from './products';

const requestJira = vi.hoisted(() => vi.fn(async (..._: any[]) => ({ ok: true, status: 204, text: async () => '' })));
vi.mock('@forge/api', () => ({ asUser: () => ({ requestJira }), route: String.raw }));
vi.mock('@forge/kvs', () => ({}));
vi.mock('@forge/llm', () => ({ chat: undefined }));

test('a delete names its content type, because Jira refuses it with 415 otherwise', async () => {
  expect(await products.jira(route`/rest/api/3/issue/1/remotelink?globalId=x`, { method: 'DELETE' })).toBeNull();
  expect(requestJira.mock.calls[0]![1]).toEqual({ method: 'DELETE', headers: { Accept: 'application/json', 'Content-Type': 'application/json' } });
});
