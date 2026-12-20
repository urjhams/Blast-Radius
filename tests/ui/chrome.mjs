// Drives the installed Google Chrome through its DevTools protocol, so the tests need no extra package.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

export async function withChrome(use) {
  const profile = mkdtempSync(join(tmpdir(), 'blast-radius-chrome-'));
  const chrome = spawn(CHROME, [
    '--headless=new',
    '--remote-debugging-port=0',
    '--no-first-run',
    `--user-data-dir=${profile}`,
    'about:blank',
  ]);
  const address = await new Promise((resolve, reject) => {
    let output = '';
    chrome.stderr.on('data', (data) => {
      output += data;
      const found = output.match(/ws:\/\/\S+/);
      if (found) resolve(found[0]);
    });
    chrome.on('exit', () => reject(new Error(`Chrome stopped: ${output}`)));
  });
  const socket = new WebSocket(address);
  await new Promise((resolve) => (socket.onopen = resolve));

  let lastId = 0;
  const waiting = new Map();
  const listeners = new Set();
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (!message.id) return listeners.forEach((listen) => listen(message));
    const { resolve, reject } = waiting.get(message.id);
    waiting.delete(message.id);
    if (message.error) reject(new Error(message.error.message));
    else resolve(message.result);
  };
  const send = (method, params = {}, sessionId) =>
    new Promise((resolve, reject) => {
      waiting.set(++lastId, { resolve, reject });
      socket.send(JSON.stringify({ id: lastId, method, params, sessionId }));
    });

  async function open(url, { width = 1440, height = 900, reducedMotion = false } = {}) {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const command = (method, params) => send(method, params, sessionId);
    const errors = [];
    let loaded;
    const isLoaded = new Promise((resolve) => (loaded = resolve));
    const listen = ({ sessionId: from, method, params }) => {
      if (from !== sessionId) return;
      if (method === 'Page.loadEventFired') loaded();
      if (method === 'Runtime.exceptionThrown') errors.push(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text);
      if (method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(params.type))
        errors.push(params.args.map((a) => a.value ?? a.description).join(' '));
    };
    listeners.add(listen);
    await command('Page.enable');
    await command('Runtime.enable');
    await command('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    await command('Emulation.setEmulatedMedia', {
      features: [{ name: 'prefers-reduced-motion', value: reducedMotion ? 'reduce' : 'no-preference' }],
    });
    await command('Page.navigate', { url });
    await isLoaded;

    const run = async (code) => {
      const { result, exceptionDetails } = await command('Runtime.evaluate', { expression: code, awaitPromise: true, returnByValue: true });
      if (exceptionDetails) throw new Error(`${exceptionDetails.exception?.description} in ${code.slice(0, 200)}`);
      return result.value;
    };
    const page = {
      command,
      errors,
      run,
      /** Waits until the expression is true, without a fixed pause. */
      until: (condition) =>
        run(`new Promise((resolve, reject) => {
          const end = Date.now() + 15000;
          (function look() {
            if (${condition}) resolve(true);
            else if (Date.now() > end) reject(new Error(${JSON.stringify(`Waited too long for ${condition}`)}));
            else requestAnimationFrame(look);
          })();
        })`),
      /** Waits for the fonts and for every animation to end. */
      settle: () =>
        run(`(async () => {
          await document.fonts.ready;
          const frame = () => new Promise(requestAnimationFrame);
          await frame(); await frame();
          const running = () => document.getAnimations().filter((a) => a.playState === 'running' && a.effect.getComputedTiming().iterations !== Infinity);
          while (running().length) {
            await Promise.all(running().map((a) => a.finished.catch(() => 0)));
            await frame();
          }
        })()`),
      click: async (selector) => {
        const spot = await run(`(() => {
          const visible = (e) => e.checkVisibility({ visibilityProperty: true });
          const all = [...document.querySelectorAll(${JSON.stringify(selector.split(' >> ')[0])})].filter(visible);
          const text = ${JSON.stringify(selector.split(' >> ')[1] ?? '')};
          const target = all.find((e) => !text || e.textContent.trim().startsWith(text));
          if (!target) throw new Error('Nothing to click: ' + ${JSON.stringify(selector)});
          target.scrollIntoView({ block: 'nearest' });
          // An arc of the wheel has its middle at the hub, so press on its words instead.
          const words = target.querySelector('textPath')?.parentElement;
          if (words) {
            const at = words.getStartPositionOfChar(words.getNumberOfChars() >> 1).matrixTransform(words.getScreenCTM());
            return { x: at.x, y: at.y };
          }
          const box = target.getBoundingClientRect();
          return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
        })()`);
        for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased'])
          await command('Input.dispatchMouseEvent', { type, ...spot, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: type === 'mouseMoved' ? 0 : 1 });
        return spot;
      },
      key: async (key, { shift = false } = {}) => {
        const code = { Tab: 9, Enter: 13, Escape: 27, ' ': 32 }[key];
        const common = { key, code: key === ' ' ? 'Space' : key, windowsVirtualKeyCode: code, modifiers: shift ? 8 : 0 };
        await command('Input.dispatchKeyEvent', { type: 'keyDown', ...common, text: key === 'Enter' ? '\r' : key === ' ' ? ' ' : undefined });
        await command('Input.dispatchKeyEvent', { type: 'keyUp', ...common });
      },
      picture: async (file, full = false) => {
        const { data } = await command('Page.captureScreenshot', { format: 'png', captureBeyondViewport: full, ...(full && { clip: await run('({ x: 0, y: 0, width: innerWidth, height: document.documentElement.scrollHeight, scale: 1 })') }) });
        writeFileSync(file, Buffer.from(data, 'base64'));
      },
      close: async () => {
        listeners.delete(listen);
        await send('Target.closeTarget', { targetId });
      },
    };
    return page;
  }

  try {
    return await use(open);
  } finally {
    socket.close();
    chrome.kill();
    await new Promise((resolve) => (chrome.exitCode !== null || chrome.signalCode ? resolve() : chrome.on('exit', resolve)));
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}
