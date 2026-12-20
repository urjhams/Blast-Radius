// Checks the screen in a real Chrome, against the fake calls.
//   npx node tests/ui/screen.mjs            behaviours, overlaps, contrast, sizes, keyboard, Reduce Motion
//   npx node tests/ui/screen.mjs perf       frames per second with 120 items, run it with nothing else running
import { createServer } from 'vite';
import { withChrome } from './chrome.mjs';

const server = await createServer({ server: { port: 5199, hmr: false }, logLevel: 'error' });
await server.listen();
const address = server.resolvedUrls.local[0];

let passed = 0;
const failures = [];
function check(name, actual, expected = true) {
  if (JSON.stringify(actual) === JSON.stringify(expected)) passed += 1;
  else failures.push(`${name}\n    got      ${JSON.stringify(actual)}\n    expected ${JSON.stringify(expected)}`);
}

const text = (selector) => `document.querySelector(${JSON.stringify(selector)})?.innerText.replace(/\\s+/g, ' ').trim()`;
const total = (selector) => `document.querySelectorAll(${JSON.stringify(selector)}).length`;
const focused = 'document.activeElement.id || document.activeElement.innerText';
const linkButton = `(() => { const b = document.getElementById('link-it').getBoundingClientRect(); return [b.left, b.top, b.width, b.height].map(Math.round); })()`;

/** Upright boxes lie for tilted text, so this compares turned ones. */
const WHEEL = String.raw`(() => {
  const svg = document.querySelector('.wheel');
  if (!svg) return [];
  const { left, top } = svg.getBoundingClientRect();
  const seen = (e) => e.checkVisibility({ visibilityProperty: true, opacityProperty: true });
  const boxes = [...svg.querySelectorAll('text')].filter((t) => seen(t) && t.textContent.trim() && !t.querySelector('textPath')).map((t) => {
    const b = t.getBBox(), m = t.getScreenCTM(), inset = b.height * 0.24;
    const points = [[b.x, b.y + inset], [b.x + b.width, b.y + inset], [b.x + b.width, b.y + b.height - inset], [b.x, b.y + b.height - inset]];
    return { text: t.textContent, name: t.closest('.item') !== null, points: points.map(([x, y]) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f]) };
  });
  const apart = (p, q) => [p, q].some((s) => s.some(([x1, y1], i) => {
    const [x2, y2] = s[(i + 1) % 4], n = [y2 - y1, x1 - x2], l = Math.hypot(...n) || 1;
    const [a, b] = [p, q].map((r) => r.map(([x, y]) => (x * n[0] + y * n[1]) / l));
    return Math.max(...a) <= Math.min(...b) + 0.8 || Math.max(...b) <= Math.min(...a) + 0.8;
  }));
  return [
    ...boxes.flatMap((p, i) => boxes.slice(i + 1).filter((q) => !apart(p.points, q.points)).map((q) => p.text + ' over ' + q.text)),
    ...boxes.filter((b) => b.name && Math.max(...b.points.map(([x, y]) => Math.hypot(x - left - 416, y - top - 410))) > 362).map((b) => b.text + ' reaches the tracks'),
  ];
})()`;

/** Text that touches other text or leaves its column, the smallest text, and the lowest button, as drawn. */
const AUDIT = `(() => {
  const column = document.querySelector('.stage') && document.querySelector('.result');
  const seen = (e) => e.checkVisibility({ visibilityProperty: true, opacityProperty: true });
  const edge = column?.getBoundingClientRect();
  const problems = ${WHEEL};
  const groups = !column ? [] : [...column.querySelectorAll('h2, h3, .second, .note p, .note .button, .answered p, .never-linked li .name, .never-linked li .button, .more, .toggle, .detail .state, .detail .words > .where, .answers .button, .detail .words > p, .evidence > p')]
    .filter(seen)
    .map((group) => {
      const name = group.className + ' ' + group.textContent.slice(0, 24);
      const boxes = [];
      const walk = document.createTreeWalker(group, NodeFilter.SHOW_TEXT);
      while (walk.nextNode()) {
        const parent = walk.currentNode.parentElement;
        if (!seen(parent)) continue;
        const range = document.createRange();
        range.selectNodeContents(walk.currentNode);
        const clip = parent.closest('.title, .quote, .where, strong')?.getBoundingClientRect();
        for (const r of range.getClientRects()) {
          const bottom = Math.min(r.bottom, clip ? clip.bottom : r.bottom);
          if (bottom - r.top > 4) boxes.push({ left: r.left, right: Math.min(r.right, clip ? clip.right : r.right), top: r.top, bottom });
        }
      }
      return { name, boxes };
    });
  for (const { name, boxes } of groups)
    for (const b of boxes) if (b.left < edge.left - 1 || b.right > edge.right + 1) problems.push(name + ' leaves the column');
  groups.forEach((a, i) => groups.slice(i + 1).forEach((b) => {
    for (const p of a.boxes) for (const q of b.boxes) {
      if (Math.min(p.right, q.right) - Math.max(p.left, q.left) > 2 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 3)
        problems.push(a.name + ' over ' + b.name);
    }
  }));
  const scale = (e) => { let s = 1; for (let n = e; n; n = n.parentElement) { const t = getComputedStyle(n).transform; if (t !== 'none') { const m = new DOMMatrix(t); s *= Math.hypot(m.a, m.b); } } return s; };
  let smallest = 99;
  const colours = new Set();
  const all = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (all.nextNode()) {
    const parent = all.currentNode.parentElement;
    if (!all.currentNode.data.trim() || parent.closest('script, style') || !seen(parent)) continue;
    smallest = Math.min(smallest, parseFloat(getComputedStyle(parent).fontSize) * scale(parent));
  }
  const low = [...document.querySelectorAll('button, textarea, select, label.choose')].filter(seen)
    .filter((b) => b.getBoundingClientRect().height < (b.closest('.views') ? 40 : 44) - 0.5).map((b) => b.innerText.slice(0, 30));
  return { problems: [...new Set(problems)], smallTextBelow12: smallest < 11.99 ? smallest : null, lowTargets: low, scrollsSideways: document.documentElement.scrollWidth > innerWidth };
})()`;
const CLEAN = { problems: [], smallTextBelow12: null, lowTargets: [], scrollsSideways: false };

/** Every text colour against every surface it can stand on. The arcs and bands (--circle) hold plain text and dots, and a dot needs 3 instead of 4.5. */
const CONTRAST = `(() => {
  const style = getComputedStyle(document.documentElement);
  const light = (name) => {
    const hex = style.getPropertyValue(name).trim().slice(1);
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ratio = (a, b) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const surfaces = ['--bg', '--glow', '--panel'];
  const pairs = [...['--ink', '--ink2', '--ai', '--hit', '--rev'].flatMap((c) => surfaces.map((s) => [c, s])), ['--ink', '--circle'], ['--ink', '--line'], ['--ink', '--disc'], ['--onhot', '--hot'], ['--onact', '--act'], ['--onact', '--ink2']];
  const dots = ['--hit', '--rev'].map((c) => ratio(c, '--circle'));
  if (Math.min(...dots) < 3) return ['a dot on --circle', +Math.min(...dots).toFixed(2)];
  return pairs.map(([a, b]) => [a + ' on ' + b, +ratio(a, b).toFixed(2)]).sort((p, q) => p[1] - q[1])[0];
})()`;

async function visit(open, query, options) {
  const page = await open(address + query, options);
  await page.until(query.includes('empty') ? "document.querySelector('.notice')" : "document.querySelector('.stage:has(.ball), .list, .notice, .home section')");
  await page.settle();
  return page;
}
async function leave(page, name) {
  check(`${name}: no error in the console`, page.errors, []);
  await page.close();
}

/** Every size and state in one theme. Without motion, because only the end states are looked at here. */
const still = { reducedMotion: true };
async function looks(open, theme) {
  for (const query of ['?items=40', '?items=60', '?items=120', '?sentences=1', '?sentences=2', '?sentences=3', '?items=60&sentences=5', '?items=60&sentences=6']) {
    const page = await visit(open, `${query}&theme=${theme}`, still);
    check(`${theme} ${query}: first screen`, await page.run(AUDIT), CLEAN);
    for (const letter of 'ABCDEF'.slice(0, Number(/sentences=(\d)/.exec(query)?.[1] ?? 4))) {
      await page.click(`#ball-${letter}`);
      await page.settle();
      check(`${theme} ${query}: zoomed into ${letter}`, await page.run(AUDIT), CLEAN);
      await page.key('Escape');
      await page.settle();
    }
    if (query === '?items=40') {
      const [pair, ratio] = await page.run(CONTRAST);
      check(`${theme}: contrast of at least 4.5, worst is ${pair}`, ratio >= 4.5);
      console.log(`${theme}: lowest contrast ${ratio}, ${pair}`);
      await page.click('.decision-foot button');
      check(`${theme}: what if all of it changes`, await page.run(AUDIT), CLEAN);
      await page.click('#draft');
      check(`${theme}: comment review`, await page.run(AUDIT), CLEAN);
      await page.click('.views button >> List');
      check(`${theme}: list`, await page.run(AUDIT), CLEAN);
    }
    await leave(page, query);
  }
  for (const state of ['home', 'homeready', 'homeunfinished', 'nojira', 'noaccess', 'notext', 'empty']) {
    const page = await visit(open, `?state=${state}&theme=${theme}`, still);
    check(`${theme} ${state}`, await page.run(AUDIT), CLEAN);
    await leave(page, state);
  }
}

const scenarios = {
  dark: (open) => looks(open, 'dark'),
  light: (open) => looks(open, 'light'),

  async 'the whole wheel'(open) {
    for (const [query, height] of [['', 800], ['?items=60', 810], ['', 880], ['?items=60', 900]]) {
      const page = await visit(open, query, { height, ...still });
      check(`no scrolling at 1440 x ${height} ${query}`, await page.run('document.documentElement.scrollHeight <= innerHeight'));
      check(`tracks at ${height}: ${height >= 880}`, await page.run("getComputedStyle(document.querySelector('.track')).display !== 'none'"), height >= 880);
      await leave(page, `${height} px high`);
    }
  },

  async 'widths'(open) {
    for (const width of [1920, 1366, 1280, 1180, 1000, 420]) {
      const page = await visit(open, '', { width, ...still });
      check(`${width} px wide`, (await page.run(AUDIT)).scrollsSideways, false);
      check(`${width} px opens the ${width < 1180 ? 'list' : 'map'}`, await page.run(total(width < 1180 ? '.list' : '.stage')), 1);
      await leave(page, String(width));
    }
  },

  async 'answers'(open) {
    // BH-005, BH-006, BH-007: same place for the buttons, through every answer.
    const page = await visit(open, '?items=60');
    check('BH-005 open at once, with its quote', await page.run(text('.never-linked li.open')), 'Alert on events table bloat OPS-19, Luca Rossi (sample)');
    check('BH-005 its quote stands below it', await page.run(text('.detail .quote')), '“Page on-call when the events table passes 400 GB.”');
    check('BH-005 the reason is there without a press', await page.run(text('.detail h2')), 'Alert on events table bloat');
    check('BH-016 the rest is counted', await page.run(text('.never-linked .more')), '9 more in the list');
    const place = await page.run(linkButton);
    for (let i = 0; i < 14; i += 1) {
      check(`the buttons stay put, answer ${i + 1}`, await page.run(linkButton), place);
      await page.click(i % 3 === 2 ? '.detail .button >> Not related' : '#link-it');
      await page.settle();
      if (i < 13) check(`focus is on Link it after answer ${i + 1}`, await page.run(focused), 'link-it');
    }
    check('nothing left', await page.run(text('#never-linked-title')), 'Nothing left to link');
    check('focus after the last answer', await page.run(focused), 'never-linked-title');
    check('no dashed ring is left on the wheel', await page.run(total('.item:not(.gone) .dashed')), 0);
    check('the 10 linked ones are on their bands, each with a solid ring', await page.run("new Set([...document.querySelectorAll('.item:not(.gone)')].filter((e) => e.querySelector('.ring')).map((e) => e.querySelector('title').textContent + e.querySelector('title').parentElement.textContent)).size >= 10"));
    check('after 14 answers', await page.run(AUDIT), CLEAN);
    await page.click('#undo');
    await page.settle();
    check('undo brings it back', await page.run(text('#never-linked-title')), 'Never linked, 1');
    check('focus after undo', await page.run(focused), 'link-it');
    await leave(page, 'answers');

    const out = await visit(open, '?state=saved');
    await out.click('.detail .button >> Not related');
    await out.settle();
    await out.click('.views button >> List');
    await out.settle();
    check('what was ruled out is at the end of the list', await out.run(text('section[aria-label="Not related"] h3')), 'Marked as not related');
    check('ruled out, what it looks like', await out.run(AUDIT), CLEAN);
    check('ruled out, the key is below the title', await out.run("(() => { const [a, b] = ['.title', '.where'].map((c) => document.querySelector('section[aria-label=\"Not related\"] ' + c).getBoundingClientRect()); return b.top >= a.bottom - 1 && a.left === b.left; })()"));
    await out.click('section[aria-label="Not related"] button');
    await out.settle();
    check('and can be brought back', await out.run(`[${total('section[aria-label="Not related"]')}, ${text('#list-title')}]`), [0, '40 items']);
    await leave(out, 'ruled out');

    const several = await visit(open, '');
    for (let i = 0; i < 3; i += 1) {
      await several.click('.detail .button >> Not related');
      await several.settle();
      await new Promise((done) => setTimeout(done, 520));
    }
    check('set aside items wait at the foot of the list', await several.run(`[${text('.not-related')}, ${total('.not-related li')}]`), ['Not related, 3', 0]);
    check('not related on the map, what it looks like', await several.run(AUDIT), CLEAN);
    await several.click('.not-related .toggle');
    await several.settle();
    check('one press shows each with its own Undo', await several.run(`[${total('.not-related li .button')}, ${total('.stage')}]`), [3, 1]);
    check('the open group, what it looks like', await several.run(AUDIT), CLEAN);
    await several.click('.not-related li:first-child .button');
    check('the title travels back', await several.run("document.getAnimations().some((a) => a.effect.target.matches('.traveller'))"));
    await several.settle();
    check('the first one comes back on the map, not the latest', await several.run(`[${text('.note p')}, ${text('.not-related .toggle')}, ${text('#never-linked-title')}, ${text('.never-linked li.open .title')}]`), ['OPS-19 is back.', 'Not related, 2', 'Never linked, 3', 'Alert on events table bloat']);
    await several.settle();
    for (let i = 0; i < 2; i += 1) {
      await new Promise((done) => setTimeout(done, 520));
      await several.click('.detail .button >> Not related');
      await several.settle();
    }
    check('more than three lead to the list', await several.run(`[${total('.not-related li')}, ${text('.not-related .more')}]`), [3, '1 more in the list']);
    check('a full group, what it looks like', await several.run(AUDIT), CLEAN);
    await several.click('.not-related .more');
    check('the list slides in', await several.run("document.getAnimations().some((a) => a.animationName === 'enter')"));
    await several.settle();
    check('it leads to them', await several.run(`[document.activeElement.id, ${total('section[aria-label="Not related"] li')}]`), ['not-related-title', 4]);
    await several.click('section[aria-label="Not related"] li:first-of-type button');
    await several.settle();
    check('any of them comes back, not only the latest', await several.run(`[${text('.note p')}, ${total('section[aria-label="Not related"] li')}]`), ['OPS-19 is back.', 3]);
    await leave(several, 'several not related');

    const zoomed = await visit(open, '?items=120');
    await zoomed.click('#ball-A');
    await zoomed.settle();
    const zoomedPlace = await zoomed.run(linkButton);
    for (let i = 0; i < 8; i += 1) {
      check(`zoomed in, the buttons stay put, answer ${i + 1}`, await zoomed.run(linkButton), zoomedPlace);
      await zoomed.click('#link-it');
      await zoomed.settle();
    }
    check('zoomed in, nothing left', await zoomed.run(text('#never-linked-title')), 'Nothing left to link');
    await leave(zoomed, 'zoomed answers');
  },

  async 'zoom, preview, comments'(open) {
    const low = await open(address + '?state=saved', { height: 800 });
    await low.until("document.querySelector('#link-it')");
    await low.settle();
    await low.click('#ball-B');
    await low.settle();
    check('zoomed in on a low window', await low.run(total('.sentence-actions')), 1);
    check('Check again is in view on a low window, also zoomed in', await low.run("(() => { const b = document.querySelector('.checked-on button').getBoundingClientRect(); return scrollY === 0 && document.querySelector('.decision').scrollTop === 0 && [b.top + 2, b.bottom - 2].every((y) => document.elementFromPoint(b.left + 5, y)?.closest('.checked-on button')); })()"));
    await leave(low, 'low window');

    const page = await visit(open, '?state=postfail');
    await page.click('#ball-B');
    await page.settle();
    check('BH-008 zoomed in', await page.run(text('.result h2')), '12 items for sentence B, 9 affected.');
    check('BH-008 its names are on the wheel and the list follows', await page.run(`[${total('.item:not(.gone) .where')}, ${text('#never-linked-title')}]`), [12, 'Never linked, 3']);
    await page.key('Escape');
    await page.settle();
    check('BH-008 Escape goes back', await page.run(text('.result h2')), '40 items found, 28 affected.');
    check('focus stays on the ball', await page.run(focused), 'ball-B');
    await page.click('#ball-B');
    await page.settle();
    await page.click('.core');
    await page.settle();
    check('BH-008 see all goes back', await page.run(text('.result h2')), '40 items found, 28 affected.');
    check('focus goes to the ball it came from', await page.run(focused), 'ball-B');

    await page.click('.sentence-button >> B');
    await page.settle();
    await page.click('.sentence-actions button >> What if this changes?');
    check('BH-009 plays an animation', await page.run('document.getAnimations().length > 4'));
    await page.settle();
    check('BH-009 plan', await page.run(text('.result h2')), 'Changing this affects 9 items.');
    check('BH-009 a line lights up for each', await page.run(total('.wheel .lit')), 9);
    check('BH-009 every row has its quote', await page.run("[...document.querySelectorAll('.plan li .quote')].every((q) => q.textContent.length > 12)"));
    check('BH-009 what it looks like', await page.run(AUDIT), CLEAN);
    await page.click('.sentence-actions button >> Play again');
    check('the preview plays again', await page.run("document.getAnimations().some((a) => a.effect.target.matches('.lit'))"));
    await page.settle();

    await page.click('#draft');
    check('BH-010 review', await page.run(text('#review-title')), 'Review 9 comments');
    check('focus moves to the review', await page.run(focused), 'review-title');
    await page.run(`(() => { const t = document.querySelector('textarea'); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(t, 'My own words'); t.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    check('BH-010 the text can be changed', await page.run("document.querySelector('textarea').value"), 'My own words');
    await page.click('.review li:nth-child(4) .choose');
    check('BH-010 the button counts the chosen ones', await page.run(text('.review .primary')), 'Post 8 comments');
    await page.click('.review li:nth-child(4) .choose');
    check('BH-010 nothing is posted yet', await page.run(total('.outcome')), 0);
    await page.click('.review .primary');
    await page.until("document.querySelector('.outcome')");
    check('BH-011 half worked', await page.run(`[${text('#review-title')}, ${total('.outcome.failed')}, ${text('.review .primary')}]`), ['5 of 9 comments posted', 4, 'Post 4 comments']);
    await page.click('.review li:last-child .choose');
    check('the button says it creates a ticket', await page.run(text('.review .primary')), 'Post 4 comments and create 1 ticket');
    await page.click('.review .primary');
    await page.until("document.querySelectorAll('.outcome a').length === 10");
    check('BH-011 only the failed ones were left to post', await page.run(`[${text('#review-title')}, ${total('.review .primary')}]`), ['9 of 9 comments posted', 0]);
    await page.click('.review-foot button');
    await page.settle();
    check('back at the plan', await page.run(focused), 'draft');
    await page.click('#draft');
    check('nobody posts twice', await page.run(total('.review .primary')), 0);
    await page.click('.review-foot button');
    await page.click('.decision button >> What if all of it changes?');
    await page.settle();
    check('nor for the same sentence in the plan for all of it', await page.run(text('#draft')), 'Draft 20 comments');
    await leave(page, 'comments');
  },

  async 'list'(open) {
    const page = await visit(open, '');
    const map = await page.run("[...document.querySelectorAll('.filters strong')].map((e) => e.textContent)");
    await page.click('.views button >> List');
    check('BH-018 same counts', await page.run("[...document.querySelectorAll('.filters strong')].map((e) => e.textContent)"), map);
    const items = (extra = '') => `new Set([...document.querySelectorAll('.list li${extra}')].map((li) => li.querySelector('.where').textContent)).size`;
    check('BH-018 same items', await page.run(items()), 40);
    check('BH-018 items per sentence', await page.run("[...document.querySelectorAll('.list section')].map((s) => s.querySelectorAll('li').length)"), [19, 12, 9, 6]);
    check('BH-018 five to answer', await page.run(items(':has([data-link-it])')), 5);
    await page.click('[data-link-it]');
    await page.settle();
    check('BH-018 link it in the list', await page.run(text('.note')), 'OPS-19 is linked. Undo');
    check('focus goes to the next Link it', await page.run("document.activeElement.matches('[data-link-it]')"));
    await page.click('#undo');
    await page.settle();
    check('BH-018 undo in the list', await page.run(items(':has([data-link-it])')), 5);
    await page.click('.filters button >> Never linked');
    check('the list shows never linked only', await page.run(items()), 5);
    await page.click('.sentence-button >> B');
    await page.click('.sentence-actions button');
    await page.settle();
    check('BH-018 preview from the list', await page.run(text('.result h2')), 'Changing this affects 9 items.');
    await page.click('.views button >> Map');
    await page.settle();
    check('the filter stays from the list to the map', await page.run(text('.filters [aria-pressed=true]')), 'Never linked 3');
    check('the map keeps the sentence and the preview', await page.run(total('.wheel .lit')), 9);
    await leave(page, 'list');
  },

  async 'opening in place'(open) {
    const order = "[...document.querySelectorAll('.never-linked .title')].sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top).map((e) => e.textContent)";
    for (const letter of [null, 'B']) {
      const page = await visit(open, '');
      if (letter) await page.click(`.sentence-button >> ${letter}`);
      await page.settle();
      const before = await page.run(order);
      await new Promise((done) => setTimeout(done, 520));
      // A real double press: the second one hits whatever is under the pointer by then.
      await page.run("(() => { const b = document.querySelectorAll('.never-linked li button')[2].getBoundingClientRect(); const x = b.left + 60, y = b.top + 12; const press = (detail) => document.elementFromPoint(x, y)?.closest('button')?.dispatchEvent(new MouseEvent('click', { bubbles: true, detail })); press(1); setTimeout(press, 350, 2); return 0; })()");
      await new Promise((done) => setTimeout(done, 500));
      await page.settle();
      check(`the third item opens and stays open, ${letter}`, await page.run(text('.never-linked li.open .title')), before[2]);
      check(`nothing changes place, ${letter}`, await page.run(order), before);
      check(`one press shows everything on the right, ${letter}`, await page.run(`[${text('.detail h2')}, ${total('.detail .evidence .quote')} > 0, ${total('.never-linked .button')}]`), [before[2], true, 0]);
      check(`a double press on an item links nothing, ${letter}`, await page.run("document.querySelector('.note')?.textContent ?? ''"), '');
      check(`open in place, what it looks like, ${letter}`, await page.run(AUDIT), CLEAN);
      await page.click('#link-it');
      await page.settle();
      check(`then the next one opens, ${letter}`, await page.run(text('.never-linked li.open .title')), before[3] ?? before[1]);
      await leave(page, `in place ${letter}`);
    }
  },

  async 'the opening'(open) {
    const spots = (sheet) => `[...document.querySelectorAll('${sheet} .said b')].map((e) => { const b = e.getBoundingClientRect(); return [b.left, b.top].map(Math.round); })`;
    const page = await open(address);
    await page.until("document.querySelectorAll('.sheet .said').length === 4");
    check('the app opens with the page itself', await page.run("[document.querySelector('.sheet h2').innerText, [...document.querySelectorAll('.sheet h3')].map((e) => e.innerText), getComputedStyle(document.querySelector('.decision')).visibility]"), ['ADR-012: Postgres for the event store (sample)', ['Context', 'Decision', 'Related pages'], 'hidden']);
    const before = await page.run(spots('.reading .sheet'));
    await page.until("document.querySelector('.landing')");
    check('the sentences leave from where they stood', await page.run(spots('.sheet.only-said')), before);
    check('and fly to the left column', await page.run("document.getAnimations().filter((a) => a.effect.target.matches('.sentence-button')).length"), 4);
    await page.settle();
    await page.until("!document.querySelector('.sheet') && !document.querySelector('.landing')");
    check('after the opening', await page.run(AUDIT), CLEAN);
    await leave(page, 'the opening');

    const slow = await open(`${address}?state=first&open=2000`);
    await slow.until("document.querySelectorAll('.sheet .said').length === 4");
    check('no loading animation over the page', await slow.run("document.querySelector('.blank-wheel')"), null);
    check('the page shows before the resolver answers', await slow.run("(window.sheet = document.querySelector('.sheet'), document.querySelector('.loading').textContent)"), 'Reading the decision on this page');
    await slow.until("document.querySelector('.loading')?.textContent === 'Finding what relies on this decision'");
    check('and stays in place when it does', await slow.run('window.sheet.isConnected'));
    await leave(slow, 'slow opening');

    const quick = await open(address);
    await quick.until("document.querySelector('.reading .sheet')");
    const started = Date.now();
    await quick.key('Escape');
    await quick.until("document.querySelector('.landing')");
    check('a key ends the reading', Date.now() - started < 700);
    await quick.settle();
    await leave(quick, 'quick opening');
  },

  async 'filters on the map'(open) {
    const closing = await visit(open, '');
    await closing.click('header .close');
    check('the close button closes the app', await closing.run('document.documentElement.dataset.closed'), 'yes');
    await leave(closing, 'close');

    const page = await visit(open, '');
    const chip = "(() => { const b = document.querySelector('.filters button').getBoundingClientRect(); return [b.left, b.top]; })()";
    const before = await page.run(chip);
    const counts = `[...[...'ABCD'].map((l) => +document.getElementById('ball-' + l).getAttribute('aria-label').match(/, (\\d+) /)[1]), +document.querySelector('.core .number').textContent]`;
    const bright = total('.item:not(.dim, .gone)');
    for (const [word, expected, headline] of [
      ['Affected', [15, 9, 4, 5, 28], '28 of 40 items are affected.'],
      ['Needs review', [4, 3, 5, 1, 12], '12 of 40 items need review.'],
      ['Never linked', [2, 3, 2, 0, 5], '5 of 40 items were never linked.'],
    ]) {
      await page.click(`.filters button >> ${word}`);
      await page.settle();
      check(`${word}: stays on the map`, await page.run(total('.stage')), 1);
      check(`${word}: the wheel counts only those`, await page.run(counts), expected);
      check(`${word}: the others step back`, await page.run(bright), expected.slice(0, 4).reduce((a, b) => a + b));
      check(`${word}: the headline`, await page.run(text('.result h2')), headline);
      check(`${word}: what it looks like`, await page.run(AUDIT), CLEAN);
    }
    check('the filters do not move under the pointer', await page.run(chip), before);
    await page.click('.filters button >> Needs review');
    await page.settle();
    check('the open item passes the filter', await page.run(text('.detail h2')), 'Yearly revenue report');
    await page.click('.never-linked li button');
    await page.settle();
    check('a press on a dimmed item shows it and ends the filter', await page.run(`[${text('.detail h2')}, ${total('.filters [aria-pressed=true]')}]`), ['Alert on events table bloat', 0]);
    await page.click('.filters button >> Affected');
    await page.click('.views button >> List');
    check('the filter stays from the map to the list', await page.run(text('#list-title')), '28 items affected');
    await page.click('.views button >> Map');
    await page.click('.filters button >> Affected');
    await page.settle();
    check('a second press shows all again', await page.run(counts), [19, 12, 9, 6, 40]);
    await leave(page, 'filters');

    const buttons = await visit(open, '');
    const place = await buttons.run(linkButton);
    for (let i = 0; i < 5; i += 1) {
      await buttons.run(`(document.querySelectorAll('.never-linked li button')[${i}].click(), 0)`);
      await buttons.run('new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(0))))');
      check(`Link it does not travel on the way to item ${i + 1}`, await buttons.run(linkButton), place);
      await buttons.settle();
      check(`Link it stays put for item ${i + 1}`, await buttons.run(linkButton), place);
    }
    await leave(buttons, 'one place for the buttons');

    const laptop = await visit(open, '', { width: 1280, height: 800, ...still });
    check('Link it is in view at 1280 x 800', await laptop.run("(() => { const b = document.getElementById('link-it').getBoundingClientRect(); return b.bottom <= innerHeight && document.elementFromPoint(b.left + 9, b.top + 9)?.id === 'link-it'; })()"));
    await leave(laptop, 'laptop');
  },

  async 'small things in the result column'(open) {
    const page = await visit(open, '');
    const spot = (title) => `([...document.querySelectorAll('.item')].find((e) => e.querySelector('title').textContent === '${title}').dispatchEvent(new MouseEvent('click', { bubbles: true })), 0)`;
    await page.run(spot('Event history endpoint'));
    await page.settle();
    check('the ring around Back is not cut off', await page.run("document.getElementById('detail-back').getBoundingClientRect().top - document.querySelector('.result').getBoundingClientRect().top >= 5"));
    await page.key('Escape');
    await page.settle();
    await page.run("(document.getElementById('link-it').click(), 0)");
    await page.run("([...document.querySelectorAll('.never-linked li button')].find((b) => b.textContent.includes('Yearly revenue report')).click(), 0)");
    await page.settle();
    check('the next item opens right after an answer', await page.run(text('.never-linked li.open .title')), 'Yearly revenue report');
    await page.run("([...document.querySelectorAll('.detail .button')].find((b) => b.textContent === 'Not related').click(), 0)");
    await page.settle();
    await page.run("(document.querySelectorAll('.sentence-button')[3].click(), 0)");
    check('nothing travels when another sentence is picked', await page.run("new Promise((done) => requestAnimationFrame(() => done(document.querySelector('.traveller').getAnimations().length)))"), 0);
    await page.settle();
    check('a sentence with nothing to link says only that', await page.run(text('#never-linked-title')), 'Nothing to link here');
    await leave(page, 'result column');
  },

  async 'undo at any time, and what moves'(open) {
    const page = await visit(open, '');
    const pill = "document.querySelector('.answered').innerText.replace(/\\s+/g, ' ').trim()";
    check('how far, at the start', await page.run(pill), '0 of 5 answered');
    for (let i = 0; i < 3; i += 1) {
      await page.click('#link-it');
      await page.settle();
      await new Promise((done) => setTimeout(done, 520));
    }
    check('how far, after three', await page.run(pill), '3 of 5 answered');
    await page.run("([...document.querySelectorAll('.item')].find((e) => e.querySelector('title').textContent === 'Alert on events table bloat').dispatchEvent(new MouseEvent('click', { bubbles: true })), 0)");
    await page.settle();
    check('a linked item opens from the wheel', await page.run(`[${text('.detail h2')}, ${text('#unlink')}]`), ['Alert on events table bloat', 'Unlink']);
    check('only that one is pointed out', await page.run(`[${total('.item.on')}, ${total('.never-linked li.open')}]`), [1, 0]);
    await page.run("(() => { const b = document.getElementById('unlink').getBoundingClientRect(); const press = () => document.elementFromPoint(b.left + 9, b.top + 9)?.closest('button')?.click(); press(); setTimeout(press, 200); return 0; })()");
    await new Promise((done) => setTimeout(done, 700));
    await page.settle();
    check('unlinked, not the latest one, and a double press does not link it again', await page.run(`[${text('.note p')}, ${pill}, ${text('.never-linked li.open .title')}]`), ['OPS-19 is no longer linked.', '2 of 5 answered', 'Alert on events table bloat']);
    await page.run("(document.querySelector('.sentence-button').click(), 0)");
    check('old words fade out while the new ones come in', await page.run("new Promise((done) => requestAnimationFrame(() => done([document.querySelector('.result > .soft > .old-words').innerText.includes('40 items found'), document.querySelector('.result h2').innerText.includes('for sentence A')])))"), [true, true]);
    await page.settle();
    check('and are gone after', await page.run(total('.old-words > *')), 0);
    await page.run("(document.querySelector('.sentence-button').click(), 0)");
    await page.settle();
    await page.click('.views button >> List');
    await page.settle();
    await page.click('.list .row-state .button >> Unlink');
    await page.settle();
    check('unlink in the list', await page.run(text('.filters button:nth-of-type(3) strong')), '4');
    await page.click('.filters button >> Affected');
    check('rows that stay glide, so the list does not jump', await page.run("document.getAnimations().some((a) => a.effect.target.matches('.list li'))"));
    await page.settle();
    await page.click('.filters button >> Never linked');
    check('the highlight glides to the next filter', await page.run("document.getAnimations().some((a) => a.effect.target.matches('.filters .highlight') && a.transitionProperty === 'transform')"));
    await page.settle();
    check('and ends on it', await page.run("(() => { const [a, b] = ['.filters .highlight', '.filters [aria-pressed=true]'].map((s) => document.querySelector(s).getBoundingClientRect()); return Math.abs(a.left - b.left) < 1 && Math.abs(a.width - b.width) < 1; })()"));
    await leave(page, 'undo at any time');

    for (const [width, height] of [[1280, 800], [1440, 900], [1870, 900], [1200, 900]]) {
      const size = await visit(open, '', { width, height, ...still });
      check(`the progress stands in the result column at ${width} x ${height}`, await size.run(total('.result .answered')), 1);
      if (width === 1870) check('the outer columns use a wide window', await size.run("['.decision', '.result'].map((s) => Math.round(document.querySelector(s).getBoundingClientRect().width))"), [392, 392]);
      await leave(size, `${width} x ${height}`);
    }
  },

  async 'mishaps'(open) {
    const page = await visit(open, '');
    const never = "document.querySelector('.filters button:nth-of-type(3) strong').textContent";
    await page.run("(setTimeout(() => document.querySelector('#link-it').click(), 80), document.querySelector('#link-it').click(), 0)");
    await new Promise((done) => setTimeout(done, 300));
    await page.settle();
    check('a double press links one ticket', await page.run(`[${text('.note')}, ${never}]`), ['OPS-19 is linked. Undo', '4']);
    await page.click('.sentence-button >> B');
    await page.click('.sentence-actions button');
    await page.click('#draft');
    await page.click('.review li:last-child .choose');
    await page.run("(document.querySelector('.review .primary').click(), 0)");
    await page.until("document.querySelector('.review-foot [role=status]').textContent === 'Posting'");
    await page.run("(dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })), document.querySelector('.review-foot .button:not(.primary)').click(), 0)");
    check('the review stays open while posting', await page.run(total('section.review')), 1);
    await page.click('.sentence-button >> C');
    await new Promise((done) => setTimeout(done, 1200));
    await page.click('.sentence-button >> B');
    await page.click('.sentence-actions button');
    await page.until("document.querySelector('#draft')");
    check('posted comments are not drafted again', await page.run(text('#draft')), 'See the posted comments');
    await page.click('#draft');
    check('leaving while posting does not offer the same posts again', await page.run(`[${total('.review .primary')}, ${total('.outcome a')}]`), [0, 10]);
    await leave(page, 'mishaps');

    const lost = await visit(open, '?state=postlost');
    await lost.click('.sentence-button >> B');
    await lost.click('.sentence-actions button');
    await lost.click('#draft');
    await lost.click('.review .primary');
    await lost.until("document.querySelector('.review-foot [role=status]').textContent.includes('may be')");
    check('a lost reply does not claim that nothing was posted', await lost.run("document.querySelector('.review-foot').textContent.includes('Nothing was posted')"), false);
    await leave(lost, 'post lost');

    const unsure = await visit(open, '?state=unsure');
    check('a guess has its own place', await unsure.run("document.querySelector('.filters').textContent.replace(/\\s+/g, ' ').trim()"), 'Affected 25Needs review 15Never linked 5AI not sure 3');
    check('a guess comes last in the list', await unsure.run("[...document.querySelectorAll('.never-linked li .where')].slice(-2).every((e) => e.textContent.endsWith(', AI not sure'))"));
    check('a guess, what it looks like', await unsure.run(AUDIT), CLEAN);
    await unsure.run("(document.querySelector('.never-linked li:last-child button').click(), 0)");
    await unsure.settle();
    check('the open guess says so', await unsure.run("document.querySelector('.detail .state').textContent.includes('AI is not sure')"));
    await unsure.click('.views button >> List');
    await unsure.click('.filters button >> AI not sure');
    check('the list shows only guesses', await unsure.run(text('#list-title')), '3 items where AI is not sure');
    await leave(unsure, 'unsure');

    const refused = await visit(open, '?state=undofails');
    await refused.until("document.querySelector('.checked-on') && document.querySelector('#link-it')");
    await refused.settle();
    await refused.click('#link-it');
    await refused.until("document.querySelector('#undo')");
    await refused.click('#undo');
    await refused.until("document.querySelector('.note').textContent.includes('could not be saved')");
    check('a failed undo can be tried again', await refused.run(total('#undo')), 1);
    await leave(refused, 'undo fails');

    const dead = await visit(open, '?state=deadrun');
    await dead.until("document.querySelector('.problem')");
    await dead.click('.problem button');
    await dead.until("document.querySelector('.checked-on')");
    check('Try again starts over when the run is gone', await dead.run(text('.result h2')), '40 items found, 28 affected.');
    await leave(dead, 'dead run');
  },

  async 'states'(open) {
    const first = await open(`${address}?state=first&items=60`);
    const started = Date.now();
    await first.until("document.querySelector('.loading')?.textContent === 'Opening the page'");
    check('something moves until the page shows', await first.run("document.getAnimations().some((a) => a.effect.target.matches('.place'))"));
    await first.until("document.querySelector('.loading')?.textContent === 'Finding what relies on this decision' && document.querySelectorAll('.sentence').length === 4");
    check('no empty map while loading, and it can be closed', await first.run("[document.querySelectorAll('.wheel').length, document.querySelectorAll('header .close').length]"), [0, 1]);
    await first.until("document.querySelectorAll('.sentence').length === 4");
    check('BH-002 sentences within 3 s', Date.now() - started < 3000);
    await first.until("document.body.textContent.includes('AI is reading 60 items') && ['wave', 'slide'].every((name) => document.getAnimations().some((a) => a.animationName === name && a.playState === 'running'))");
    // Ends the reading, so the map is there while the checks still run.
    await first.key('Escape');
    await first.until("document.querySelector('.filters') && !document.querySelector('.landing') && /Checked (8|16|24|32|40|48) of 60/.test(document.body.innerText)");
    check('BH-003 counts fill in', await first.run("+document.querySelector('.filters strong').textContent > 0"));
    check('BH-003 the map while checking', (await first.run(AUDIT)).lowTargets, []);
    await first.until("document.querySelector('.checked-on')");
    await first.settle();
    check('BH-003 done', (await first.run(text('.result h2'))).split(',')[0], '60 items found');
    check('BH-003 done, what it looks like', await first.run(AUDIT), CLEAN);
    await leave(first, 'first visit');

    const saved = await visit(open, '');
    check('BH-004 date, label and check again', await saved.run(text('.checked-on')), 'Sample data with a saved AI answer from 19 December 2026 at 14:10. Check again with AI');
    await leave(saved, 'saved');

    const limit = await visit(open, '?state=limit');
    await limit.until("document.querySelector('.problem')");
    check('BH-013 linked items still show', await limit.run("[...document.querySelectorAll('.list li')].filter((li) => li.innerText.includes('Not checked yet')).length"), 35);
    check('BH-013 what happened', await limit.run(text('.problem')), 'The AI limit for this hour is reached. Linked items stay here. Try again in an hour. Try again');
    check('BH-013 claims nothing it did not check', await limit.run(`[${text('.result h2')}, ${total('.checked-on')}]`), ['35 linked items not checked yet.', 0]);
    await leave(limit, 'limit');

    const kept = await visit(open, '?state=savedlimit');
    await kept.click('.checked-on button');
    await kept.until("document.querySelector('.problem')");
    await kept.settle();
    check('a failed new check keeps the earlier result', await kept.run(`[${text('.result h2')}, ${text('.checked-on .where')}]`), ['40 items found, 28 affected.', 'Sample data with a saved AI answer from 19 December 2026 at 14:10.']);
    await leave(kept, 'saved limit');

    const partial = await visit(open, '?state=partial');
    await partial.until("document.querySelector('.problem')");
    await partial.settle();
    check('BH-013 one batch failed', await partial.run(text('.problem strong')), 'The AI did not answer.');
    check('what is missing from the map is counted', /^\d without a sentence, in the list$/.test(await partial.run(text('.unplaced'))));
    check('one batch failed, what it looks like', await partial.run(AUDIT), CLEAN);
    await partial.click('.unplaced');
    check('focus moves to the list', await partial.run(focused), 'list-title');
    await leave(partial, 'partial');

    const dropped = await visit(open, '?state=dropped');
    await dropped.until("document.querySelector('.checked-on')");
    await dropped.click('.views button >> List');
    check('items that are not affected are named', (await dropped.run(text('.list .second'))).includes('2 linked items checked, not affected: PAY-41, Runbook.'));
    await leave(dropped, 'dropped');

    for (const [state, title] of [
      ['nojira', 'Jira is not connected.'],
      ['noaccess', 'You cannot open this page or its tickets.'],
      ['notext', 'This page has no decision text.'],
      ['empty', 'Nothing relies on this decision.'],
    ]) {
      const page = await visit(open, `?state=${state}`);
      check(`${state} says so`, await page.run(text('.notice h2')), title);
      if (state === 'notext') check('BH-014 shows the heading', await page.run(text('.notice figure strong')), 'Decision');
      if (state === 'empty') check('BH-015 how many were looked at', (await page.run(text('.notice p'))).includes('23 items'));
      await leave(page, state);
    }

    const home = await visit(open, '?state=home');
    await home.click('.home form button');
    await home.until("document.querySelector('.home .answers a')");
    check('BH-001 then Open ADR-012', await home.run(text('.home .answers a')), 'Open ADR-012');
    await leave(home, 'home');

    const unfinished = await visit(open, '?state=homeunfinished');
    const choices = await unfinished.run("[...document.querySelectorAll('.home button')].map((b) => b.textContent)");
    check('an unfinished sample offers both ways', choices, ['Continue creating the sample', 'Remove sample']);
    await unfinished.click('.home form button');
    await unfinished.until("document.querySelector('.home .answers a')");
    await unfinished.click('.home button >> Remove sample');
    check('removing asks first', await unfinished.run(focused), 'Keep it');
    await unfinished.click('.home button >> Remove sample');
    await unfinished.until("document.body.innerText.includes('40 items deleted.')");
    await leave(unfinished, 'unfinished');
  },

  async 'keyboard and Reduce Motion'(open) {
    const page = await visit(open, '', still);
    const animations = () => page.run('new Promise((done) => requestAnimationFrame(() => done(document.getAnimations().length)))');
    const tabTo = async (condition) => {
      for (let i = 0; i < 90; i += 1) {
        await page.key('Tab');
        if (await page.run(condition)) return true;
      }
      return false;
    };
    check('tab reaches Link it', await tabTo("document.activeElement.id === 'link-it'"));
    check('the focus can be seen', await page.run("getComputedStyle(document.activeElement).outlineStyle === 'solid'"));
    for (let i = 0; i < 5; i += 1) {
      await page.key('Enter');
      // A faster second press counts as a double press.
      await new Promise((done) => setTimeout(done, 520));
    }
    check('five answers with Enter only', await page.run(text('#never-linked-title')), 'Nothing left to link');
    check('Reduce Motion: no animation after answers', await animations(), 0);
    await page.run('document.activeElement.blur()');
    check('tab reaches ball B', await tabTo("document.activeElement.id === 'ball-B'"));
    await page.key('Enter');
    check('Reduce Motion: no animation after zoom', await animations(), 0);
    check('zoomed in by keyboard', await page.run(text('.result h2')), '12 items for sentence B, 9 affected.');
    await page.run("document.querySelector('.sentence-button[aria-pressed=true]').focus()");
    await page.key('Tab');
    await page.key(' ');
    check('Reduce Motion: no animation in the preview', await animations(), 0);
    check('tab reaches Draft', await tabTo("document.activeElement.id === 'draft'"));
    await page.key('Enter');
    check('tab reaches Post', await tabTo("document.activeElement.textContent === 'Post 9 comments'"));
    await page.key('Enter');
    await page.until("document.querySelectorAll('.outcome a').length === 9");
    check('posted by keyboard', await page.run(text('#review-title')), '9 of 9 comments posted');
    for (const expected of ['Changing this affects 9 items.', '40 items found, 28 affected.']) {
      await page.key('Escape');
      check('Escape goes back one step', await page.run(text('.result h2')), expected);
    }
    await leave(page, 'keyboard');
  },
};

async function performance(open) {
  const measure = (selector) => `(async () => {
    const times = [];
    let on = true;
    requestAnimationFrame(function tick(now) { times.push(now); if (on) requestAnimationFrame(tick); });
    document.querySelector(${JSON.stringify(selector)}).dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    await Promise.all(document.getAnimations().map((a) => a.finished.catch(() => 0)));
    on = false;
    const gaps = times.slice(1).map((t, i) => t - times[i]);
    return { frames: gaps.length, ms: times.at(-1) - times[0], worst: Math.max(...gaps) };
  })()`;
  for (const slower of [1, 4]) {
    const page = await visit(open, '?items=120');
    await page.command('Emulation.setCPUThrottlingRate', { rate: slower });
    const steps = { 'zoom in': '#ball-A', 'what if': '.sentence-actions button', 'zoom out': '.core' };
    const results = Object.fromEntries(Object.keys(steps).map((name) => [name, []]));
    for (let round = 0; round < 6; round += 1)
      for (const [name, selector] of Object.entries(steps)) {
        const result = await page.run(measure(selector));
        if (round > 0) results[name].push(result);
        await page.settle();
      }
    for (const [name, runs] of Object.entries(results)) {
      const sum = (key) => runs.reduce((all, run) => all + run[key], 0);
      const fps = (sum('frames') / sum('ms')) * 1000;
      console.log(`processor ${slower}x slower, ${name}: ${fps.toFixed(0)} frames per second, longest frame ${Math.max(...runs.map((r) => r.worst)).toFixed(0)} ms, ${(sum('ms') / runs.length).toFixed(0)} ms`);
      check(`${name} at ${slower}x stays above 50 frames per second`, fps > 50);
    }
    await page.close();
  }
}

try {
  if (process.argv[2] === 'perf') await withChrome(performance);
  else
    await Promise.all(
      Object.entries(scenarios).map(([name, run]) =>
        withChrome(run).catch((error) => failures.push(`${name} stopped: ${error.message}`)),
      ),
    );
} finally {
  await server.close();
}
failures.forEach((failure) => console.log(`FAILED ${failure}`));
console.log(`${passed} checks passed, ${failures.length} failed`);
process.exit(failures.length ? 1 : 0);
