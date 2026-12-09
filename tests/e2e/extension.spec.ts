/**
 * End-to-end: installs the built extension in a real Chrome and uses it the way a person would.
 * Test pages are served locally; --host-resolver-rules points the fictional hostnames at this machine.
 */
import { chromium, expect, test, type BrowserContext, type Page } from '@playwright/test';
import http from 'node:http';
import path from 'node:path';
import type { AddressInfo } from 'node:net';

const EXTENSION = path.resolve('.output/chrome-mv3');
let context: BrowserContext;
let server: http.Server;
let port: number;
let extensionId: string;
const problems: string[] = [];

const LOGIN = '<!doctype html><title>Sign in</title><h1>Sign in</h1><form><input name="user"><input type="password" name="pw"><button>Sign in</button></form>';
const PLAIN = '<!doctype html><title>News</title><h1>Nothing to sign in to here</h1>';
const LATE = `<!doctype html><title>Late form</title><h1>Loading</h1><script>setTimeout(() => { document.body.insertAdjacentHTML('beforeend', '<input type="password">') }, 300)</script>`;

test.beforeAll(async () => {
  server = http.createServer((req, res) => {
    res.setHeader('content-type', 'text/html');
    res.end(req.url === '/login' ? LOGIN : req.url === '/late' ? LATE : PLAIN);
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  port = (server.address() as AddressInfo).port;

  context = await chromium.launchPersistentContext('', {
    headless: false, // extensions need the full browser; --headless=new keeps it windowless
    executablePath: process.env.CHROME_PATH || undefined,
    args: ['--headless=new', '--no-sandbox', `--disable-extensions-except=${EXTENSION}`, `--load-extension=${EXTENSION}`,
      '--host-resolver-rules=MAP *.test 127.0.0.1'],
  });
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  extensionId = new URL(worker.url()).host;
});

test.afterAll(async () => {
  await context?.close();
  server?.close();
});

async function openPanel(): Promise<Page> {
  const page = await context.newPage();
  page.on('pageerror', (e) => problems.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
  await page.goto(`chrome-extension://${extensionId}/sidepanel.html`);
  return page;
}

const pauseBox = (page: Page) => page.locator('#sidepanel-guard-pause').getByRole('alertdialog');

test('the side panel renders and is not blank', async () => {
  const panel = await openPanel();
  await expect(panel.getByRole('heading', { name: 'Your trusted sites' })).toBeVisible();
  await expect(panel.getByText('No sites saved yet')).toBeVisible();
  expect(problems).toEqual([]);
  await panel.close();
});

test('a saved site is still there after the panel is closed and reopened', async () => {
  let panel = await openPanel();
  await panel.getByLabel('Website address').fill('https://www.mybank.test/accounts');
  await panel.getByLabel('Name to show').fill('My bank');
  await panel.getByLabel('Steps to remember').fill('Sign in, then choose Pay a bill.');
  await panel.getByRole('button', { name: 'Save site' }).click();
  await expect(panel.getByRole('list', { name: 'Saved sites' }).getByText('mybank.test')).toBeVisible();
  await panel.close();

  panel = await openPanel();
  const saved = panel.getByRole('list', { name: 'Saved sites' });
  await expect(saved.getByRole('link', { name: 'My bank' })).toBeVisible();
  await panel.getByRole('button', { name: 'Show steps' }).click();
  await expect(panel.getByText('Sign in, then choose Pay a bill.')).toBeVisible();
  await panel.setViewportSize({ width: 400, height: 760 });
  await panel.screenshot({ path: 'docs/panel.png' });
  await panel.close();
});

test('at 320px wide with text doubled, nothing is cut off and Save stays reachable', async () => {
  const panel = await openPanel();
  await panel.setViewportSize({ width: 320, height: 640 });
  await panel.addStyleTag({ content: 'html { font-size: 200% }' }); // stands in for a large text-size setting
  const overflow = await panel.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  for (const name of ['Save site', 'Use the site I have open', 'Show steps', 'Remove My bank']) {
    const button = panel.getByRole('button', { name });
    await button.scrollIntoViewIfNeeded();
    await expect(button).toBeInViewport({ ratio: 1 });
  }
  await panel.screenshot({ path: 'docs/panel-320-large-text.png', fullPage: true });
  await panel.close();
});

test('rejects something that is not a website address', async () => {
  const panel = await openPanel();
  await panel.getByLabel('Website address').fill('my bank');
  await panel.getByRole('button', { name: 'Save site' }).click();
  await expect(panel.getByRole('alert')).toHaveText('Type a website address like mybank.com.');
  await panel.close();
});

test('a sign-in page imitating the saved site is paused, with the reason in plain words', async () => {
  const page = await context.newPage();
  await page.goto(`http://mybank-secure-login.test:${port}/login`);
  await expect(pauseBox(page)).toBeVisible();
  await expect(pauseBox(page)).toContainText('Wait before you type your password');
  await expect(pauseBox(page)).toContainText('It looks like your saved site mybank.test, but it is a different site.');
  await expect(page.locator('#sidepanel-guard-pause').getByRole('button', { name: 'Leave this page' })).toBeFocused();
  await page.screenshot({ path: 'docs/pause.png' });
  await page.locator('#sidepanel-guard-pause').getByRole('button', { name: 'Leave this page' }).click();
  await expect(page).toHaveURL('about:blank');
  await page.close();
});

test('the person can continue after checking, and is not asked again on that page', async () => {
  const page = await context.newPage();
  await page.goto(`http://mybank-secure-login.test:${port}/login`);
  await page.locator('#sidepanel-guard-pause').getByRole('button', { name: 'I checked, continue' }).click();
  await expect(page.locator('#sidepanel-guard-pause')).toHaveCount(0);
  await page.locator('input[type=password]').fill('x');
  await expect(page.locator('#sidepanel-guard-pause')).toHaveCount(0);
  await page.close();
});

test('the real saved site is not paused, and neither is a page with no password field', async () => {
  const page = await context.newPage();
  await page.goto(`http://www.mybank.test:${port}/login`);
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  await page.goto(`http://mybank-secure-login.test:${port}/news`);
  await expect(page.getByRole('heading', { name: 'Nothing to sign in to here' })).toBeVisible();
  await page.waitForTimeout(500);
  await expect(page.locator('#sidepanel-guard-pause')).toHaveCount(0);
  await page.close();
});

test('a known-dangerous site is paused even with nothing saved that it imitates', async () => {
  const page = await context.newPage();
  await page.goto(`http://account-verify-now.test:${port}/login`);
  await expect(pauseBox(page)).toContainText('is on a list of sites known to steal passwords');
  await page.close();
});

test('a password field added after the page loads is still caught', async () => {
  const page = await context.newPage();
  await page.goto(`http://mybank-secure-login.test:${port}/late`);
  await expect(pauseBox(page)).toBeVisible();
  await page.close();
});

test('removing a saved site stops the lookalike warning', async () => {
  const panel = await openPanel();
  await panel.getByRole('button', { name: 'Remove My bank' }).click();
  await expect(panel.getByText('No sites saved yet')).toBeVisible();
  await panel.close();
  const page = await context.newPage();
  await page.goto(`http://www.mybank.test:${port}/login`); // unsaved now, plain http: the unprotected-page reason applies
  await expect(pauseBox(page)).toContainText('not protected');
  await expect(pauseBox(page)).not.toContainText('saved site');
  await page.close();
});
