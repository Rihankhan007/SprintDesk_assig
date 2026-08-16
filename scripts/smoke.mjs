/**
 * Real-browser smoke check.
 *
 * jsdom does not perform layout, so it cannot reproduce loops caused by
 * ResizeObserver-driven libraries (Recharts' ResponsiveContainer) or by
 * dnd-kit's measurement. This drives an actual Chrome, walks every route, and
 * fails on the first console error — which is exactly the class of bug that got
 * past the unit suite.
 *
 * Usage: node scripts/smoke.mjs [baseUrl]
 */
import { mkdir } from 'node:fs/promises';
import puppeteer from 'puppeteer-core';

const BASE_URL = process.argv[2] ?? 'http://localhost:5180';
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const SHOT_DIR = 'artifacts/smoke';

const problems = [];

async function run() {
  await mkdir(SHOT_DIR, { recursive: true });

  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    args: ['--no-sandbox', '--window-size=1440,900'],
    defaultViewport: { width: 1440, height: 900 },
  });

  const page = await browser.newPage();

  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(`console.error: ${message.text().slice(0, 300)}`);
  });
  page.on('pageerror', (error) => problems.push(`pageerror: ${String(error).slice(0, 300)}`));

  const visit = async (path, label) => {
    const before = problems.length;
    await page.goto(`${BASE_URL}${path}`, { waitUntil: 'networkidle2', timeout: 30_000 });
    await new Promise((resolve) => setTimeout(resolve, 2500));
    await page.screenshot({ path: `${SHOT_DIR}/${label}.png`, fullPage: true });
    console.log(
      `${problems.length === before ? 'ok  ' : 'FAIL'} ${label} (${path}) — ${page.url()}`,
    );
  };

  await visit('/login', 'login');

  // Sign in with the demo account.
  await page.click('button ::-p-text(Use demo credentials)');
  await page.click('button ::-p-text(Sign in)');
  await page.waitForFunction(() => !location.pathname.startsWith('/login'), { timeout: 20_000 });
  await new Promise((resolve) => setTimeout(resolve, 2500));
  await page.screenshot({ path: `${SHOT_DIR}/dashboard.png`, fullPage: true });
  console.log(`—    signed in, landed on ${page.url()}`);

  await visit('/board', 'board');
  await visit('/analytics', 'analytics');

  // 375px mobile viewport.
  await page.setViewport({ width: 375, height: 812 });
  await visit('/board', 'board-375');
  await visit('/analytics', 'analytics-375');
  await visit('/dashboard', 'dashboard-375');

  await browser.close();
}

await run();

if (problems.length > 0) {
  console.log(`\n${problems.length} browser problem(s):`);
  for (const problem of [...new Set(problems)]) console.log(`  • ${problem}`);
  process.exit(1);
}

console.log('\nNo console errors on any route.');
