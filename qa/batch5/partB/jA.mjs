import { ctx, page, step, result, settle, shot, text, overflow, done, BASE } from './lib.mjs';
for (const width of [1440, 390]) {
  const c = await ctx('A', 'visitor', { width }); const p = await page(c);
  step(c, 'A1', 'homepage loads'); await p.goto(BASE + '/', { waitUntil: 'networkidle' }); await settle(p, 2500);
  await shot(p, 'A1-home');
  const ticket = await p.locator('[data-testid=hero-ticket]').innerText().catch(() => '');
  result(c, /QR-\d{8}-\d{4}/.test(ticket) && (await overflow(p)) <= 0, `hero="${ticket.replace(/\s+/g, ' ').slice(0, 80)}" overflow=${await overflow(p)} header="${(await p.locator('header').innerText()).replace(/\s+/g, ' ')}"`);
  step(c, 'A2', 'instant price for every product');
  const price = p.locator('#price'); await price.scrollIntoViewIfNeeded();
  const products = ['Business Cards', 'Flyers', 'Label Stickers', 'Letterheads', 'Booklets', 'Large Format'];
  const seen = [];
  for (const prod of products) {
    await price.getByRole('button', { name: prod }).first().click(); await settle(p, 2500);
    const panel = (await p.locator('[data-testid=price-unavailable]').innerText().catch(() => '')) || (await price.innerText()).match(/Instant price\s*\n?\s*([^\n]+)/)?.[1] || '';
    seen.push(`${prod}: ${panel.replace(/\s+/g, ' ').slice(0, 70)}`);
  }
  const zero = seen.filter(s => /KES 0\.00|KSh 0\b/.test(s));
  result(c, zero.length === 0, seen.join(' || '));
  await price.getByRole('button', { name: 'Business Cards' }).first().click(); await settle(p, 2500);
  step(c, 'A3', 'speed tiers + Usually ready');
  const speeds = await p.locator('[data-testid^=speed-ready]').allInnerTexts();
  await price.screenshot({ path: `/home/user/qa/b5/shots/A3-price-${width < 600 ? 'm' : 'd'}.png` });
  result(c, speeds.length === 3 && speeds.every(s => /Usually ready in about/.test(s)), speeds.join(' | ') + ' | panel=' + await p.locator('[data-testid=price-speed]').innerText());
  step(c, 'A4', 'quantity typing (backspace to empty, type 250)');
  const qty = price.locator('input[type=number]').first();
  await qty.fill(''); await settle(p, 800); const emptyMsg = (await price.innerText()).match(/(Enter|quantity)[^\n]{0,60}/i)?.[0] || '';
  await qty.fill('250'); await settle(p, 2500);
  result(c, (await price.innerText()).includes('KSh'), `empty="${emptyMsg}" after250="${(await p.locator('#price').innerText()).match(/KSh [\d,.]+/)?.[0]}"`);
  step(c, 'A5', 'recommended managers + lock button label');
  const mg = p.locator('section', { hasText: 'Verified managers' }).last(); await mg.scrollIntoViewIfNeeded(); await settle(p, 2000);
  await mg.screenshot({ path: `/home/user/qa/b5/shots/A5-managers-${width < 600 ? 'm' : 'd'}.png` });
  const mgText = (await mg.innerText()).replace(/\s+/g, ' ');
  result(c, /Sign in to lock this manager/.test(mgText), mgText.slice(0, 220));
  step(c, 'A6', 'how it works stepper');
  await p.goto(BASE + '/#how-it-works'); await settle(p, 1500);
  const hiw = p.locator('#how-it-works'); await hiw.getByRole('button', { name: 'Next' }).click(); await settle(p, 500);
  result(c, (await hiw.innerText()).includes('Artwork'), (await hiw.innerText()).replace(/\s+/g, ' ').slice(0, 160));
  step(c, 'A7', 'track a job from the header (code + phone)');
  const trackLink = p.locator('header a[href="/track"]').filter({ visible: true }).first();
  const hasTrack = await trackLink.count(); if (hasTrack) { await trackLink.click(); await settle(p, 1500); } else await p.goto(BASE + '/track');
  const inputs = p.locator('main input');
  await inputs.nth(0).fill(' qr-20261204-0005 '); await inputs.nth(1).fill('0712 345 678');
  await p.locator('main button[type=submit], main button:has-text("Track")').first().click(); await settle(p, 2500);
  await shot(p, 'A7-track');
  result(c, hasTrack > 0 && /QR-20261204-0005|Completed|Delivered/i.test(await text(p, 2000)), `headerTrack=${hasTrack} url=${p.url().replace(BASE, '')} ${(await text(p, 300))}`);
  step(c, 'A8', 'track wrong phone');
  await p.goto(BASE + '/track'); await settle(p, 1000);
  await p.locator('main input').nth(0).fill('QR-20261204-0005'); await p.locator('main input').nth(1).fill('0799 999 999');
  await p.locator('main button[type=submit], main button:has-text("Track")').first().click(); await settle(p, 2500);
  result(c, null, (await p.locator('main').innerText()).replace(/\s+/g, ' ').slice(0, 220));
  step(c, 'A9', 'footer: terms, privacy, help, how it works; /legal; 404');
  const res = [];
  for (const label of ['Terms', 'Privacy', 'Help', 'How it works']) {
    await p.goto(BASE + '/'); await settle(p, 1000);
    const link = p.locator('footer a', { hasText: new RegExp(`^${label}$`) }).first();
    await link.scrollIntoViewIfNeeded(); await link.click(); await settle(p, 1500);
    res.push(`${label}->${p.url().replace(BASE, '')} "${(await p.locator('h1, h2').first().innerText().catch(() => '')).slice(0, 30)}"`);
  }
  await p.goto(BASE + '/legal'); await settle(p, 1000); res.push(`/legal "${await p.locator('h1').first().innerText()}"`);
  await p.goto(BASE + '/nope-b5'); await settle(p, 1000); res.push(`/nope-b5 "${(await text(p, 140))}"`);
  result(c, res.every(r => !/couldn't find/.test(r.split('/nope')[0])), res.join(' || '));
  step(c, 'A10', 'Get my exact quote CTA (signed out)');
  await p.goto(BASE + '/'); await settle(p, 1500); await p.getByRole('link', { name: /Get my exact quote/ }).first().click().catch(async () => p.getByRole('button', { name: /Get my exact quote/ }).first().click()); await settle(p, 1500);
  result(c, null, `-> ${p.url().replace(BASE, '')}`);
  await c.close();
}
await done();
