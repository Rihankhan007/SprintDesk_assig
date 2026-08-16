/**
 * Deep real-browser check: exercises the interactive paths that a jsdom test
 * cannot (pointer drags, ResizeObserver-driven charts, theme switching, the
 * polling timer) and reports any console error together with the step that
 * caused it. Also asserts the error boundary never takes over the screen.
 *
 * Usage: node scripts/smoke-interactions.mjs [baseUrl]
 */
import { mkdir } from 'node:fs/promises';
import puppeteer from 'puppeteer-core';

const BASE_URL = process.argv[2] ?? 'http://localhost:5180';
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const SHOT_DIR = 'artifacts/smoke';

const problems = [];
let step = 'startup';
let page;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Runs a step, recording (but not rethrowing) failures so the walk continues. */
async function run(label, body) {
  step = label;
  const before = problems.length;

  try {
    await body();
    await wait(600);
  } catch (error) {
    problems.push(`[${label}] step failed: ${String(error).split('\n')[0]}`);
  }

  const crashed = await page.evaluate(() =>
    document.body.innerText.includes('Something went wrong'),
  );
  if (crashed) problems.push(`[${label}] error boundary rendered`);

  const ok = problems.length === before;
  if (!ok) await page.screenshot({ path: `${SHOT_DIR}/fail-${label.replace(/\W+/g, '-')}.png` });
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}`);
}

async function main() {
  await mkdir(SHOT_DIR, { recursive: true });

  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    args: ['--no-sandbox', '--window-size=1440,900'],
    defaultViewport: { width: 1440, height: 900 },
  });

  page = await browser.newPage();
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(`[${step}] ${message.text().slice(0, 400)}`);
  });
  page.on('pageerror', (error) =>
    problems.push(`[${step}] pageerror: ${String(error).slice(0, 400)}`),
  );

  await run('login', async () => {
    await page.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle2' });
    await page.click('button ::-p-text(Use demo credentials)');
    await page.click('button ::-p-text(Sign in)');
    await page.waitForFunction(() => !location.pathname.startsWith('/login'), { timeout: 20_000 });
  });

  for (const pass of [1, 2, 3]) {
    await run(`theme cycle ${pass}`, () => page.click('button[aria-label*="theme" i]'));
  }

  await run('board loaded', async () => {
    await page.goto(`${BASE_URL}/board`, { waitUntil: 'networkidle2' });
    await page.waitForSelector('article button[aria-label^="Reorder"]');
  });

  await run('open task drawer', async () => {
    await page.evaluate(() => {
      const article = document.querySelector('article');
      const button = [...article.querySelectorAll('button')].find(
        (candidate) => !candidate.hasAttribute('aria-label'),
      );
      button.click();
    });
    await page.waitForSelector('div[role="dialog"]', { timeout: 5000 });
  });

  await run('edit + save task', async () => {
    const input = await page.$('div[role="dialog"] input[type="text"]');
    await input.click({ clickCount: 3 });
    await input.type('Edited from the smoke run');
    await page.click('div[role="dialog"] button ::-p-text(Save)');
  });

  await run('add comment', async () => {
    const boxes = await page.$$('div[role="dialog"] textarea');
    await boxes.at(-1).type('Automated comment.');
    await page.click('div[role="dialog"] button ::-p-text(Comment)');
  });

  await run('drawer select (assignee)', async () => {
    await page.click('div[role="dialog"] button[role="combobox"]');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
  });

  await run('close drawer', () => page.keyboard.press('Escape'));

  await run('create task', async () => {
    await page.click('button ::-p-text(New task)');
    await page.waitForSelector('div[role="dialog"]', { timeout: 5000 });
    await page.type('div[role="dialog"] input[type="text"]', 'Smoke-created task');
    await page.click('div[role="dialog"] button ::-p-text(Create task)');
  });

  await run('toolbar filters', async () => {
    await page.type('input[type="search"]', 'a');
    await wait(400);
    await page.click('main button[role="combobox"]');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await wait(400);
    const clear = await page.$('button ::-p-text(Clear)');
    if (clear) await clear.click();
  });

  await run('pointer drag between columns', async () => {
    const handle = await page.$('article button[aria-label^="Reorder"]');
    const source = await handle.boundingBox();
    const columns = await page.$$('section');
    const target = await columns.at(-1).boundingBox();

    await page.mouse.move(source.x + source.width / 2, source.y + source.height / 2);
    await page.mouse.down();
    // Many intermediate moves: this is what makes dnd-kit re-measure, and where
    // a render loop during a drag would surface.
    for (let i = 1; i <= 15; i += 1) {
      await page.mouse.move(
        source.x + ((target.x + target.width / 2 - source.x) * i) / 15,
        source.y + ((target.y + 140 - source.y) * i) / 15,
      );
      await wait(40);
    }
    await page.mouse.up();
    await wait(500);
  });

  await run('keyboard drag', async () => {
    await page.focus('article button[aria-label^="Reorder"]');
    await page.keyboard.press('Space');
    await page.keyboard.press('ArrowRight');
    await wait(200);
    await page.keyboard.press('Space');
  });

  await run('undo move', async () => {
    const undo = await page.$('button ::-p-text(Undo)');
    if (undo) await undo.click();
  });

  await run('notification panel', async () => {
    await page.click('button[aria-label*="otification" i]');
    await wait(600);
    const markAll = await page.$('button ::-p-text(Mark all)');
    if (markAll) await markAll.click();
    await page.keyboard.press('Escape');
  });

  await run('poll interval + toast', () => wait(18_000));

  await run('analytics loaded', async () => {
    await page.goto(`${BASE_URL}/analytics`, { waitUntil: 'networkidle2' });
    await page.waitForSelector('svg.recharts-surface', { timeout: 15_000 });
    await wait(1500);
  });

  await run('analytics range select', async () => {
    await page.click('button[role="combobox"]');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
  });

  await run('table sort + paginate', async () => {
    const header = await page.$('th button');
    if (header) await header.click();
    await wait(300);
    const next = await page.$('button ::-p-text(Next)');
    if (next) await next.click();
  });

  await run('chart PNG export', async () => {
    const exportButton = await page.$('button[aria-label*="Export" i]');
    if (exportButton) await exportButton.click();
    await wait(1200);
  });

  await run('analytics resize', async () => {
    await page.setViewport({ width: 375, height: 812 });
    await wait(1500);
    await page.setViewport({ width: 1100, height: 900 });
    await wait(1500);
    await page.setViewport({ width: 1440, height: 900 });
    await wait(1500);
  });

  await run('dashboard', async () => {
    await page.goto(`${BASE_URL}/dashboard`, { waitUntil: 'networkidle2' });
    await wait(1500);
  });

  await run('reload with persisted state', async () => {
    await page.goto(`${BASE_URL}/board`, { waitUntil: 'networkidle2' });
    await wait(2000);
    await page.reload({ waitUntil: 'networkidle2' });
    await wait(2000);
  });

  await page.screenshot({ path: `${SHOT_DIR}/deep-final.png`, fullPage: true });
  await browser.close();
}

await main();

if (problems.length > 0) {
  console.log(`\n${problems.length} problem(s):`);
  for (const problem of [...new Set(problems)]) console.log(`  • ${problem}`);
  process.exit(1);
}

console.log('\nClean: no console errors across any interaction.');
