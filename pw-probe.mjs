import { chromium } from 'playwright';
try {
  const b = await chromium.launch({ args: ['--no-sandbox','--disable-dev-shm-usage'] });
  const p = await b.newPage({ viewport: { width: 800, height: 500 } });
  await p.setContent('<body style="background:#0b1020;color:#9ff"><h1>lab probe</h1></body>');
  await p.screenshot({ path: 'pw-probe.png' });
  await b.close();
  console.log('PLAYWRIGHT_OK');
} catch (e) {
  console.log('PLAYWRIGHT_FAIL', String(e).split('\n').filter(Boolean).slice(0,3).join(' | '));
}
