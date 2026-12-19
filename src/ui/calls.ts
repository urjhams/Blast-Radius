import type { Calls } from '../shared/api';

export interface Host {
  calls: Calls;
  openLink(url: string): void;
  followTheme(): void;
  /** Closes the window the app runs in and shows the page again. */
  close(): void;
}

// @forge/bridge throws as soon as it is imported outside Forge, so both sides load on demand.
// DEV is false in a production build, which drops the fake one from the bundle.
const host: Host =
  import.meta.env.DEV && !('__bridge' in globalThis)
    ? (await import('./fakeCalls')).fakeHost
    : (await import('./forgeCalls')).forgeHost;

export const { calls, openLink, followTheme, close } = host;
