const { chromium } = require('/Users/vinicius/.bun/install/global/node_modules/playwright-core');
(async () => {
  const b = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 } });
  await p.goto('file://' + process.argv[2], { waitUntil: 'networkidle' }); await p.waitForTimeout(800);
  await p.screenshot({ path: process.argv[3] }); await b.close();
})();
