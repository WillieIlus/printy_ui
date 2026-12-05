import { ctx, page, step, result, settle, shot, text, main, done, save, overflow, BASE } from './lib.mjs';
const c = await ctx('E', 'printer', { width: 1440, state: 'printer' }); const p = await page(c);
await p.goto(BASE + '/app/printer/jobs/4', { waitUntil: 'networkidle' }); await settle(p, 3000);
step(c, 'E9.0', '"Open file ↗" artwork link works for the printer');
const href = await p.locator('a', { hasText: 'Open file' }).first().getAttribute('href');
const [popup] = await Promise.all([p.waitForEvent('popup', { timeout: 8000 }).catch(() => null), p.locator('a', { hasText: 'Open file' }).first().click()]);
let status = null; if (popup) { const r = await popup.waitForEvent('response', { timeout: 8000 }).catch(() => null); status = r?.status() ?? 'no response'; await popup.waitForTimeout(800); status += ' ' + (await popup.locator('body').innerText().catch(() => '(download)')).slice(0, 160).replace(/\s+/g, ' '); await popup.close().catch(() => {}); }
result(c, popup && !/^40/.test(String(status)), `href=${href} → ${status}`);
for (let i = 2; i <= 8; i++) {
  const now0 = (await main(p, 400)).match(/JOB CARD .*?QR-/)?.[0] ?? '';
  const adv = p.locator('[data-testid=advance]');
  if (!(await adv.count())) { step(c, `E9.${i}`, 'no advance button'); result(c, null, `${now0} | ${(await main(p, 1500))}`); break; }
  const label = (await adv.innerText()).trim();
  step(c, `E9.${i}`, `stage action: ${label}`);
  const ticks = p.locator('[data-testid=next-step-panel] input[type=checkbox]');
  let ticked = 0; for (let k = 0; k < await ticks.count(); k++) if (!(await ticks.nth(k).isChecked())) { await ticks.nth(k).check(); ticked++; await p.waitForTimeout(400); }
  let proof = '';
  if (await adv.isDisabled()) {
    const hint = (await adv.locator('xpath=..').innerText()).replace(/\s+/g, ' ');
    if (/proof/i.test(hint)) {
      await p.locator('#job-resources input[type=file]').setInputFiles('/home/user/qa/b5/files/amani-cards.pdf');
      await p.getByRole('button', { name: 'Upload proof' }).click(); await settle(p, 3000); proof = ' + uploaded proof';
    } else proof = ` (disabled: ${hint})`;
  }
  if (await adv.isDisabled()) { result(c, false, `"${label}" still disabled after ticks=${ticked}${proof}: ${(await adv.locator('xpath=../..').innerText()).replace(/\s+/g, ' ').slice(0, 300)}`); break; }
  const posts = []; const h = r => { if (['POST', 'PATCH'].includes(r.method()) && r.url().includes('/api/')) posts.push(r.method() + ' ' + r.url().replace(/^https?:\/\/[^/]+/, '')); }; p.on('request', h);
  await adv.dblclick(); await settle(p, 3500); p.off('request', h);
  await shot(p, `E9-${i}`, false);
  const now = (await main(p, 400)).match(/JOB CARD .*?QR-/)?.[0] ?? '';
  result(c, posts.filter(x => /advance/.test(x)).length === 1, `ticks=${ticked}${proof} clicked "${label}" POSTs=${JSON.stringify(posts)} → "${now}"`);
}
await shot(p, 'E9-final', true);
console.log('FINAL', (await main(p, 2500)).slice(0, 1500));
await c.close(); await done();
