import type { ErrorCode } from '../shared/api';
import type { Products } from './products';

/** The person using the app, and what they work with. */
export interface Visit {
  products: Products;
  account: string;
  cloudId: string;
  startedAt: number;
}

/** A product answered with an error status. */
export class RequestFailed extends Error {
  constructor(readonly status: number) {
    super('Request failed with status ' + status);
  }
}

/** A failure the person can read. */
export class Problem extends Error {
  constructor(readonly code: ErrorCode, message: string) {
    super(message);
  }
}

// Forge stops a call after 25 seconds. No new work starts after this.
const LAST_START = 17_000;
export const timeIsUp = (visit: Visit): boolean => Date.now() - visit.startedAt > LAST_START;

export const statusOf = (error: unknown): number => (error as { status?: number } | null)?.status ?? 0;

/** Forge shows its own "Allow access" screen when this error leaves the resolver, so it must never be swallowed. */
export const needsConsent = (error: unknown): boolean => (error as Error | null)?.name === 'NEEDS_AUTHENTICATION_ERR';
export const isRefused = (error: unknown): boolean => !needsConsent(error) && [401, 403, 404].includes(statusOf(error));

/** For requests the app can do without. */
export const ignore = (error: unknown): void => {
  if (needsConsent(error)) throw error;
};

/** Fails when the work takes longer. */
export async function within<T>(milliseconds: number, work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('This took too long')), milliseconds);
  });
  try {
    return await Promise.race([work, late]);
  } finally {
    clearTimeout(timer);
  }
}

/** Runs a few at a time and waits for all of them, also when one fails. Once time is up, the rest is skipped. */
export async function eachOf<T>(visit: Visit, list: T[], work: (entry: T) => Promise<void>): Promise<void> {
  const waiting = [...list];
  const worker = async () => {
    while (waiting.length && !timeIsUp(visit)) await work(waiting.shift()!);
  };
  const ended = await Promise.allSettled(Array.from({ length: 6 }, worker));
  const failure = ended.find((end) => end.status === 'rejected');
  if (failure) throw failure.reason;
}

export const badInput = (): Problem => new Problem('bad_input', 'This request was not valid. Close the app and open it again.');

export function readId(value: unknown): string {
  if (typeof value !== 'string' || !/^\d{1,20}$/.test(value)) throw badInput();
  return value;
}

export function readText(value: unknown, longest: number, name: string): string {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text) throw new Problem('bad_input', name + ' is empty.');
  if (text.length > longest) throw new Problem('bad_input', name + ' is longer than ' + longest + ' characters.');
  return text;
}
