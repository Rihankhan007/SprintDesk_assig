/**
 * Real-browser check for the session paths: silent refresh after a simulated
 * access-token expiry, resync, logout, a rejected login, and a reload with a
 * live session. Reports any console error alongside the step that caused it.
 *
 * Usage: node scripts/smoke-auth.mjs [baseUrl]
 */
import puppeteer from 'puppeteer-core';

const BASE_URL = process.argv[2] ?? 'http://localhost:5180';
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const problems = [];
let step = 'startup';
let page;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function run(label, body) {
  step = label;
  const before = problems.length;

  try {
    await body();
    await wait(700);
  } catch (error) {
    problems.push(`[${label}] step failed: ${String(error).split('\n')[0]}`);
  }

  const crashed = await page.evaluate(() =>
    document.body.innerText.includes('Something went wrong'),
  );
  if (crashed) problems.push(`[${label}] error boundary rendered`);

  console.log(`${problems.length === before ? 'ok  ' : 'FAIL'} ${label} — ${page.url()}`);
}

const signIn = async () => {
  await page.click('button ::-p-text(Use demo credentials)');
  await page.click('button ::-p-text(Sign in)');
  await page.waitForFunction(() => !location.pathname.startsWith('/login'), { timeout: 20_000 });
};

async function main() {
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: true,
    args: ['--no-sandbox'],
    defaultViewport: { width: 1440, height: 900 },
  });

  page = await browser.newPage();
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(`[${step}] ${message.text().slice(0, 400)}`);
  });
  page.on('pageerror', (error) =>
    problems.push(`[${step}] pageerror: ${String(error).slice(0, 400)}`),
  );

  await run('rejected login', async () => {
    await page.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle2' });
    await page.type('input[autocomplete="username"]', 'nobody');
    await page.type('input[type="password"]', 'wrongpassword');
    await page.click('button ::-p-text(Sign in)');
    await wait(2500);
  });

  await run('sign in', async () => {
    await page.reload({ waitUntil: 'networkidle2' });
    await signIn();
  });

  await run('deep link to protected route while authenticated', async () => {
    await page.goto(`${BASE_URL}/analytics`, { waitUntil: 'networkidle2' });
    await wait(1500);
  });

  await run('visiting /login while authenticated redirects', async () => {
    await page.goto(`${BASE_URL}/login`, { waitUntil: 'networkidle2' });
    await wait(2000);
  });

  await run('unknown route', async () => {
    await page.goto(`${BASE_URL}/does-not-exist`, { waitUntil: 'networkidle2' });
    await wait(1200);
  });

  await run('board resync', async () => {
    await page.goto(`${BASE_URL}/board`, { waitUntil: 'networkidle2' });
    await page.waitForSelector('article button[aria-label^="Reorder"]');
    const resync = await page.$('button ::-p-text(Resync)');
    if (resync) await resync.click();
    await wait(2500);
  });

  await run('simulate token expiry → silent refresh', async () => {
    await page.click('header button[aria-haspopup="menu"]');
    await wait(500);
    const expire = await page.$('button ::-p-text(Simulate token expiry)');
    if (!expire) throw new Error('dev tool button not found');
    await expire.click();
    await wait(1500);
    // Force an authenticated request so the interceptor refreshes and replays.
    await page.goto(`${BASE_URL}/dashboard`, { waitUntil: 'networkidle2' });
    await page.reload({ waitUntil: 'networkidle2' });
    await wait(3000);
  });

  await run('reload with live session', async () => {
    await page.reload({ waitUntil: 'networkidle2' });
    await wait(2500);
  });

  await run('logout', async () => {
    await page.click('header button[aria-haspopup="menu"]');
    await wait(400);
    await page.click('button ::-p-text(Log out)');
    await page.waitForFunction(() => location.pathname.startsWith('/login'), { timeout: 10_000 });
    await wait(1500);
  });

  await run('protected route after logout', async () => {
    await page.goto(`${BASE_URL}/board`, { waitUntil: 'networkidle2' });
    await wait(2000);
  });

  await run('sign back in', async () => {
    await signIn();
    await wait(1500);
  });

  await browser.close();
}

await main();

if (problems.length > 0) {
  console.log(`\n${problems.length} problem(s):`);
  for (const problem of [...new Set(problems)]) console.log(`  • ${problem}`);
  process.exit(1);
}

console.log('\nClean: no console errors across the session paths.');
