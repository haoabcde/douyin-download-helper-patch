const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

(async () => {
  const extensionPath = path.resolve(process.argv[2] || path.join(__dirname, '..', 'dist'));
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'douyin-extension-check-'));
  const context = await chromium.launchPersistentContext(profile, {
    channel: 'chromium',
    headless: true,
    args: [`--disable-extensions-except=${extensionPath}`, `--load-extension=${extensionPath}`],
    viewport: { width: 1200, height: 800 },
  });
  try {
    const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
    const page = await context.newPage();
    await context.route('https://www.douyin.com/**', route => {
      if (route.request().isNavigationRequest()) return route.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><style>body{margin:0;background:#142232}video{width:100vw;height:100vh}</style><div id="root"><div data-e2e-vid="1111111111111111111"><video></video></div></div>',
      });
      return route.fulfill({ contentType: 'application/json', body: '{"status_code":1}' });
    });
    await page.goto('https://www.douyin.com/video/1111111111111111111');
    const button = page.locator('#douyin-addon-floating-download');
    await button.waitFor({ state: 'visible' });
    const original = await button.boundingBox();
    await page.mouse.move(original.x + 24, original.y + 24);
    await page.mouse.down();
    await page.mouse.move(300, 350, { steps: 8 });
    await page.mouse.up();
    const moved = await button.boundingBox();
    const position = await worker.evaluate(() => chrome.storage.local.get('floatingDownloadPositionV1'));
    if (!position.floatingDownloadPositionV1) throw new Error('实际 chrome.storage 未保存拖动位置');
    await page.reload();
    await page.waitForFunction(({x,y}) => {
      const r = document.getElementById('douyin-addon-floating-download')?.getBoundingClientRect();
      return r && Math.abs(r.x-x) < 2 && Math.abs(r.y-y) < 2;
    }, moved);
    const report = {
      actualExtensionLoaded: true,
      serviceWorker: worker.url(),
      manifestVersion: await worker.evaluate(() => chrome.runtime.getManifest().version),
      chromeStorage: position,
      positionRestoredAfterReload: true,
      singleButton: await page.locator('.douyin-addon-download-button').count() === 1,
      original, moved,
    };
    console.log(JSON.stringify(report, null, 2));
  } finally {
    await context.close();
    await fs.rm(profile, { recursive: true, force: true });
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
