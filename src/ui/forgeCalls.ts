import { invoke, router, view } from '@forge/bridge';
import type { Calls, Reply } from '../shared/api';
import type { Host } from './calls';

const ask =
  (name: keyof Calls) =>
  async (input?: object): Promise<Reply<never>> => {
    try {
      return (await invoke(name, input)) as Reply<never>;
    } catch (error) {
      return { ok: false, code: 'unknown', message: error instanceof Error ? error.message : String(error) };
    }
  };

export const forgeHost: Host = {
  calls: {
    open: ask('open'),
    start: ask('start'),
    check: ask('check'),
    finish: ask('finish'),
    answer: ask('answer'),
    post: ask('post'),
    home: ask('home'),
    createSample: ask('createSample'),
    removeSample: ask('removeSample'),
  },
  openLink: (url) => void router.open(url).catch(() => undefined),
  followTheme: () => void view.theme.enable().catch(() => undefined),
  close: () => void view.close().catch(() => undefined),
};
