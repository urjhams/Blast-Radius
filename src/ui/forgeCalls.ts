import { invoke, requestConfluence, router, view } from '@forge/bridge';
import { pageBlocks } from '../core/page';
import { letteredSentences } from '../core/sentences';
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
  // Only for the opening. When it fails, the resolver's answer says why.
  async readPage() {
    try {
      const content = (await view.getContext()).extension.content;
      if (!content?.id || content.type === 'blogpost') return null;
      const reply = await requestConfluence(`/wiki/api/v2/pages/${encodeURIComponent(content.id)}?body-format=storage`);
      if (!reply.ok) return null;
      const { title, body } = await reply.json();
      const storage = body?.storage?.value ?? '';
      return { id: String(content.id), title, blocks: pageBlocks(storage), sentences: letteredSentences(storage) };
    } catch {
      return null;
    }
  },
  openLink: (url) => void router.open(url).catch(() => undefined),
  followTheme: () => void view.theme.enable().catch(() => undefined),
  close: () => void view.close().catch(() => undefined),
};
