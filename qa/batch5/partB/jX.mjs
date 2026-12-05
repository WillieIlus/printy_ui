import { ctx, page, step, result, settle, shot, text, main, done, save, overflow, BASE } from './lib.mjs';
{
  const c = await ctx('D', 'manager', { width: 1440, state: 'manager' }); const p = await page(c);
  step(c, 'D14', 'BUG-020: add client with a phone that belongs to another buyer (Wanjiku 0712 345 678)');
  await p.goto(BASE + '/app/manager/clients', { waitUntil: 'networkidle' }); await settle(p, 2500);
  const addBtn = p.getByRole('button', { name: /Add client/i }).first();
  if (await addBtn.count()) {
    await addBtn.click(); await settle(p, 800);
    const form = p.locator('main form').last();
    const inputs = form.locator('input:not([type=checkbox])');
    await inputs.nth(0).fill('mama mboga b5');
    await form.locator('input[type=tel]').first().fill('0712 345 678').catch(async () => inputs.nth(1).fill('0712 345 678'));
    const cb = form.locator('input[type=checkbox]'); for (let k = 0; k < await cb.count(); k++) await cb.nth(k).check();
    await form.locator('button[type=submit]').first().click(); await settle(p, 3000);
    await shot(p, 'D14-clients', true);
    const t = await main(p, 3000);
    result(c, !/wanjiku\.qa@example\.com/.test(t), t.slice(0, 700));
  } else result(c, null, 'no Add client button: ' + await main(p, 600));
  await c.close();
}
{
  const c = await ctx('D', 'manager', { width: 390, state: 'manager' }); const p = await page(c);
  step(c, 'D15', 'manager job card on mobile (completed) + BUG-025 artwork actions');
  await p.goto(BASE + '/app/manager/jobs/5', { waitUntil: 'networkidle' }); await settle(p, 3000);
  await shot(p, 'D15-job-mobile', false);
  const btns = await p.locator('main button').allInnerTexts();
  result(c, (await overflow(p)) <= 0 && !btns.some(b => /Accept artwork|Request a fix|Ask client to confirm|I hold the artwork/.test(b)), `overflow=${await overflow(p)} buttons=${JSON.stringify(btns)}`);
  await c.close();
}
for (const width of [1440, 390]) {
  const c = await ctx('A', 'visitor', { width }); const p = await page(c);
  step(c, 'A11', 'track the new job with the buyer phone');
  await p.goto(BASE + '/track', { waitUntil: 'networkidle' }); await settle(p, 1200);
  await p.locator('main input').nth(0).fill('QR-20261205-0006'); await p.locator('main input').nth(1).fill('+254 711 222 333');
  await p.locator('main button[type=submit], main button:has-text("Track")').first().click(); await settle(p, 3000);
  await shot(p, 'A11-track-new', false);
  result(c, /Completed|complete/i.test(await main(p, 1500)), `${p.url().replace(BASE, '')} | ${(await main(p, 500))}`);
  await c.close();
}
{
  const c = await ctx('C', 'buyer', { width: 1440, state: 'buyer' }); const p = await page(c);
  for (const path of ['/app/buyer', '/app/buyer/orders/5', '/app/buyer/orders/6?type=request', '/']) {
    step(c, 'C14', `buyer desktop ${path}`);
    await p.goto(BASE + path, { waitUntil: 'networkidle' }); await settle(p, 3000);
    await shot(p, `C14-${path.replace(/[/?=]/g, '_')}`, false);
    result(c, (await overflow(p)) <= 0, `overflow=${await overflow(p)} | ${(await main(p, 400))}`);
  }
  await c.close();
}
await done();
