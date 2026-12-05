import { ctx, page, step, result, settle, shot, text, main, done, save, overflow, BASE } from './lib.mjs';
for (const width of [390]) {
  const c = await ctx('A', 'visitor', { width }); const p = await page(c);
  step(c, 'A11', 'track the new job with the buyer phone');
  await p.goto(BASE + '/track', { waitUntil: 'domcontentloaded', timeout: 60000 }); await settle(p, 2500);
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
