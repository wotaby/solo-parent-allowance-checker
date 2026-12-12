// Playwright 390px UI smoke test (file://). usage: node tests/smoke_ui.js
const { chromium } = require('playwright');
const path = require('path');
const url = 'file://' + path.resolve(__dirname, '..', 'index.html');
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, permissions: ['clipboard-read', 'clipboard-write'] });
  const page = await ctx.newPage();
  const errors = [], ext = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', e => errors.push(String(e)));
  page.on('request', r => { if (!r.url().startsWith('file://') && !r.url().startsWith('data:')) ext.push(r.url()); });
  let fail = 0;
  const check = (name, ok, info) => { if (!ok) fail++; console.log((ok ? 'PASS ' : 'FAIL ') + name + (info ? ' ' + info : '')); };
  await page.goto(url);
  const sw = () => page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
  let [s, c] = await sw(); check('no horizontal scroll (initial)', s <= c, s + '/' + c);
  const text0 = await page.textContent('#statusBox');
  check('T01 default full 48,050', /48,050円/.test(text0), text0);
  check('badge present', (await page.locator('.badge').count()) >= 3);
  // save / restore
  await page.fill('#salaryRev', '2500000'); await page.fill('#childSupportAnnual', '360000');
  await page.fill('#numChildren', '2'); await page.fill('#nDep', '2');
  const t3 = await page.textContent('#statusBox');
  check('T03 partial 49,380', /49,380円/.test(t3), t3);
  await page.reload();
  check('localStorage restore', (await page.inputValue('#salaryRev')) === '2500000' && (await page.textContent('#statusBox')).includes('49,380円'));
  // obligor
  await page.check('#hasObligor'); await page.fill('#numChildren', '1'); await page.fill('#nDep', '1'); await page.fill('#salaryRev', '1200000');
  await page.fill('#childSupportAnnual', '0'); await page.fill('#obligorIncome', '2800000'); await page.fill('#nObligorDep', '1');
  check('T04 obligor stop', /支給停止/.test(await page.textContent('#statusBox')) && /扶養義務者/.test(await page.textContent('#statusBox')));
  // copy
  await page.click('#copyBtn');
  await page.waitForFunction(() => document.getElementById('copyMsg').textContent.length > 0, null, { timeout: 5000 }).catch(() => {});
  const msg = await page.textContent('#copyMsg');
  check('copy message', /コピー/.test(msg), msg);
  // reset
  await page.click('#resetBtn');
  check('reset', (await page.inputValue('#salaryRev')) === '1800000' && !(await page.isChecked('#hasObligor')) && /48,050円/.test(await page.textContent('#statusBox')));
  check('reset clears storage', (await page.evaluate(() => localStorage.getItem('solo_parent_allowance_checker_v1'))) === null);
  // empty / zero / select switching: no NaN
  const ids = ['numChildren', 'nDep', 'nElderlyDep', 'nSpecificDep', 'salaryRev', 'childSupportAnnual', 'otherIncome', 'pensionIncome', 'miscJftDeductions', 'childMaxIncome', 'socialInsurance', 'basicDeduction', 'obligorIncome', 'nObligorDep', 'nObligorElderly'];
  for (const id of ids) await page.fill('#' + id, '');
  let body = await page.textContent('body');
  check('empty inputs: no NaN/undefined/Infinity', !/NaN|undefined|Infinity|null/.test(body));
  for (const id of ids) await page.fill('#' + id, '0');
  body = await page.textContent('body');
  check('zero inputs: no NaN', !/NaN|undefined|Infinity/.test(body));
  for (const y of ['R7_2025', 'R8_2026']) for (const a of ['carer', 'parent']) for (const h of [true, false]) {
    await page.selectOption('#incomeYear', y); await page.selectOption('#applicantType', a); await page.setChecked('#hasObligor', h);
    body = await page.textContent('body');
    if (/NaN|undefined|Infinity/.test(body)) { check('select combo ' + y + a + h, false); }
  }
  check('select combos: no NaN', !/NaN|undefined|Infinity/.test(await page.textContent('body')));
  await page.fill('#salaryRev', '99999999999'); check('huge value no NaN', !/NaN|Infinity/.test(await page.textContent('body')));
  [s, c] = await sw(); check('no horizontal scroll (final)', s <= c, s + '/' + c);
  // link policy
  const hrefs = await page.$$eval('a', as => as.map(a => a.href));
  check('no forbidden links', !hrefs.some(h => /a8\.net|hatena|henachokoo\.com|twitter\.com|x\.com/.test(h)), hrefs.join(' '));
  check('console errors 0', errors.length === 0, errors.join('|'));
  check('external requests 0', ext.length === 0, ext.join(','));
  await browser.close();
  console.log(fail === 0 ? 'ALL PASS' : 'FAILED ' + fail);
  process.exit(fail === 0 ? 0 : 1);
})();
