import { asUser, getAppContext, type Route } from '@forge/api';
import { kvs, WhereConditions } from '@forge/kvs';
import { chat } from '@forge/llm';
import type { Prompt } from '../core/judge';
import type { buildScoutPrompt } from '../core/scout';
import { RequestFailed } from './shared';

interface Change {
  method: 'POST' | 'DELETE';
  body?: unknown;
}

/** Everything outside this app. Tests replace it. Requests run as the person using the app. */
export interface Products {
  jiraInstalled(): boolean;
  jira(path: Route, change?: Change): Promise<any>;
  confluence(path: Route, change?: Change): Promise<any>;
  graph(operationName: string, query: string, variables: Record<string, string>): Promise<any>;
  chat(prompt: Prompt | ReturnType<typeof buildScoutPrompt>): Promise<unknown>;
  store: {
    get<T>(key: string): Promise<T | undefined>;
    set(key: string, value: unknown, days?: number): Promise<void>;
    /** Sets the key only when it does not exist yet, and tells whether it did. */
    claim(key: string, value: unknown): Promise<boolean>;
    delete(key: string): Promise<void>;
    list<T>(prefix: string): Promise<{ key: string; value: T }[]>;
  };
}

/** Jira answers 415 to a DELETE without a content type, even though it has no body. */
async function send(product: 'requestJira' | 'requestConfluence', path: Route, change?: Change) {
  const response = await asUser()[product](path, {
    method: change?.method ?? 'GET',
    headers: { Accept: 'application/json', ...(change ? { 'Content-Type': 'application/json' } : {}) },
    ...(change?.body ? { body: JSON.stringify(change.body) } : {}),
  });
  if (!response.ok) throw new RequestFailed(response.status);
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

export const products: Products = {
  jiraInstalled: () => {
    const contexts = getAppContext().installation?.contexts;
    return !contexts?.length || contexts.some((context) => context.toString().includes(':jira:'));
  },
  jira: (path, change) => send('requestJira', path, change),
  confluence: (path, change) => send('requestConfluence', path, change),
  graph: async (operationName, query, variables) => {
    const response = await asUser().requestTeamworkGraph(query, variables, operationName);
    if (!response.ok) throw new RequestFailed(response.status);
    const { data, errors } = await response.json();
    if (errors?.length || !data) throw new Error('The Teamwork Graph answered with an error');
    return data;
  },
  chat,
  store: {
    get: (key) => kvs.get(key),
    set: (key, value, days) => kvs.set(key, value, days ? { ttl: { value: days, unit: 'DAYS' } } : undefined),
    claim: async (key, value) => {
      try {
        await kvs.set(key, value, { keyPolicy: 'FAIL_IF_EXISTS' });
        return true;
      } catch (error) {
        // The error code for a taken key is not documented, so look at the key.
        if ((await kvs.get(key)) === undefined) throw error;
        return false;
      }
    },
    delete: (key) => kvs.delete(key),
    list: async <T>(prefix: string) => {
      const found: { key: string; value: T }[] = [];
      let cursor: string | undefined;
      do {
        const query = kvs.query().where('key', WhereConditions.beginsWith(prefix)).limit(100);
        const page = await (cursor ? query.cursor(cursor) : query).getMany<T>();
        found.push(...page.results);
        cursor = page.nextCursor;
      } while (cursor);
      return found;
    },
  },
};
