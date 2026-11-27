const { chromium } = require('/Users/vinicius/.bun/install/global/node_modules/playwright-core');
(async () => {
  const b = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true });
  const p = await b.newPage({ viewport: { width: 960, height: 540 } });
  const errs=[]; p.on('pageerror', e=>errs.push(String(e))); p.on('console', m=>{ if(m.type()==='error') errs.push(m.text()); });
  await p.goto('http://localhost:8735/#1', { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
  const n = await p.evaluate(()=>document.querySelectorAll('#stage > section').length);
  for (let k=1;k<=n;k++){
    await p.evaluate(k=>{location.hash='#'+k+'.99'}, k); await p.waitForTimeout(1400);
    await p.screenshot({ path: `check/s${String(k).padStart(2,'0')}.png` });
  }
  console.log(n, 'errors:', errs.slice(0,5));
  await b.close();
})();
