import { existsSync } from 'node:fs';
import { chromium, webkit, type Browser, type BrowserType, type Page } from 'playwright-core';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
// @ts-expect-error plain JavaScript helper
import { serve } from '../../scripts/static-server.mjs';
import { fakeIdToken } from '../fake-token';
import { outputDir } from './setup';

/** Stands in for Google's script. Like the real one, its button sits in an iframe. */
const FAKE_GOOGLE = `
  let config;
  window.google = { accounts: { id: {
    initialize: (value) => { config = value; },
    disableAutoSelect() {},
    renderButton(parent, options) {
      const frame = document.createElement('iframe');
      frame.title = 'Google button';
      frame.style.cssText = 'border:0;height:44px;width:' + options.width + 'px';
      frame.srcdoc = '<button style="width:100%;height:40px">Continue with Google</button>';
      frame.onload = () => {
        const button = frame.contentDocument.querySelector('button');
        button.onclick = () => {
          options.click_listener();
          if (!window.googleStaysSilent) setTimeout(() => config.callback({ credential: window.fakeCredential ?? ${JSON.stringify(fakeIdToken())} }), 50);
        };
      };
      parent.replaceChildren(frame);
    },
  } } };
`;

const browsers: [string, () => Promise<Browser>][] = [['Chrome', () => chromium.launch({ channel: 'chrome' })]];
// Safari's engine, when Playwright's build of it is installed.
if (existsSync((webkit as BrowserType).executablePath())) browsers.push(['WebKit', () => webkit.launch()]);

let app: { port: number; close(): void };
let plainApp: typeof app;
beforeAll(async () => {
  [app, plainApp] = await Promise.all([serve(outputDir('web')), serve(outputDir('web-without-ferome'))]);
});
afterAll(() => {
  app.close();
  plainApp.close();
});

describe.each(browsers)('example app in %s', (_name, launch) => {
  let browser: Browser;
  let page: Page;
  beforeAll(async () => {
    browser = await launch();
  });
  afterAll(() => browser.close());
  beforeEach(async () => {
    page = await browser.newPage();
    await page.route('https://accounts.google.com/gsi/client', (route) =>
      route.fulfill({ contentType: 'text/javascript', body: FAKE_GOOGLE }),
    );
    await page.route('https://example.com/zoe.png', (route) =>
      route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"/>' }),
    );
    await page.goto(`http://localhost:${app.port}`);
  });
  afterEach(() => page.close());

  const custom = () => page.getByRole('button', { name: 'Custom sign-in button' });
  const packageButton = () => page.getByRole('button', { name: 'Sign in with Google' });
  const google = () => page.frameLocator('iframe[title="Google button"]').getByRole('button');
  const dialog = () => page.getByRole('dialog', { name: 'Sign in with Google' });
  const focusIsInDialog = () => page.evaluate(() => !!document.activeElement?.closest('dialog'));
  const isFocused = (text: string) => page.evaluate((value) => document.activeElement?.textContent === value, text);

  it.each([
    ['custom', custom],
    ['package', packageButton],
  ])('signs in from the %s button, shows the user, and signs out', async (_button, button) => {
    await button().click();
    await google().click();
    await page.getByText('zoe@example.com').waitFor();
    expect(await dialog().count()).toBe(0);
    await page.getByRole('button', { name: 'Sign out' }).click();
    await page.getByText('Signed out.').waitFor();
    await custom().waitFor();
  });

  describe('profile photo', () => {
    const photo = () => page.getByLabel('Profile photo');
    const initial = () => page.getByText('Z', { exact: true });
    const signIn = async () => {
      await custom().click();
      await google().click();
      await page.getByText('zoe@example.com').waitFor();
    };

    it('shows the photo from the ID token', async () => {
      const request = page.waitForRequest('https://example.com/zoe.png');
      await signIn();
      await request;
      await photo().waitFor();
      expect(await initial().count()).toBe(0);
    });

    it('shows the initial when the photo server refuses the request', async () => {
      await page.route('https://example.com/zoe.png', (route) =>
        route.fulfill({ status: 429, contentType: 'text/html', body: 'Too many requests' }),
      );
      await signIn();
      await initial().waitFor();
      expect(await photo().count()).toBe(0);
    });

    it('shows the initial when the token has no photo', async () => {
      await page.evaluate((fakeCredential) => Object.assign(window, { fakeCredential }), fakeIdToken({ picture: undefined }));
      await signIn();
      await initial().waitFor();
    });
  });

  it('signs the user out on reload', async () => {
    await custom().click();
    await google().click();
    await page.getByText('zoe@example.com').waitFor();
    await page.reload();
    await custom().waitFor();
  });

  it.each([
    ['Escape', () => page.keyboard.press('Escape')],
    ['Cancel', () => dialog().getByRole('button', { name: 'Cancel' }).click()],
  ])('%s cancels and returns focus to the original button', async (_action, close) => {
    await custom().click();
    await google().waitFor();
    await close();
    await page.getByText('Sign-in was cancelled.').waitFor();
    expect(await dialog().count()).toBe(0);
    await expect.poll(() => isFocused('Custom sign-in button')).toBe(true);
  });

  it('Escape still works after the user leaves Google unfinished', async () => {
    await page.evaluate(() => Object.assign(window, { googleStaysSilent: true }));
    await custom().click();
    await google().click();
    await expect.poll(() => isFocused('Cancel')).toBe(true);
    await page.keyboard.press('Escape');
    await page.getByText('Sign-in was cancelled.').waitFor();
  });

  it.each(['Tab', 'Shift+Tab'])('keeps focus inside while pressing %s', async (key) => {
    await custom().click();
    await google().waitFor();
    expect(await focusIsInDialog()).toBe(true);
    for (let press = 0; press < 8; press++) {
      await page.keyboard.press(key);
      expect(await focusIsInDialog()).toBe(true);
    }
  });

  it.each([
    [320, 568],
    [568, 320],
    [320, 180],
  ])('fits a %ix%i screen', async (width, height) => {
    await page.setViewportSize({ width, height });
    await custom().click();
    await google().waitFor();
    const box = (await dialog().boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width);
    expect(box.y + box.height).toBeLessThanOrEqual(height);
    expect(await dialog().evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);
    // Scrolls to the button first when the screen is very short.
    await dialog().getByRole('button', { name: 'Cancel' }).click();
    await page.getByText('Sign-in was cancelled.').waitFor();
  });

  it('fails without withFerome, so the patch is doing the work', async () => {
    await page.goto(`http://localhost:${plainApp.port}`);
    await custom().waitFor();
    expect(await packageButton().count()).toBe(0);
    await custom().click();
    await page.getByText(/not-implemented method on web platform/).waitFor();
  });
});
