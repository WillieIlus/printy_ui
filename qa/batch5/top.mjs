import { ctxFor, settle, BASE, done, SHOTS } from './h.mjs';
for (const width of [1440, 390]) { const s = width === 390 ? 'm' : 'd';
  const ctx = await ctxFor(width); const p = await ctx.newPage();
  await p.goto(BASE + '/', { waitUntil: 'networkidle' }); await settle(p, 2500);
  await p.locator('[data-testid=hero-ticket]').locator('..').screenshot({ path: `${SHOTS}/hero-ticket-${s}.png` });
  console.log(s, await p.evaluate(() => { const m = document.querySelector('[data-testid=hero-reg-mark]').getBoundingClientRect(); const c = document.querySelector('[data-testid=hero-owner] > span').getBoundingClientRect(); const card = document.querySelector('[data-testid=hero-ticket]').parentElement.getBoundingClientRect(); return { mark: [m.x, m.y, m.width], owner: [c.x, c.y, c.right, c.bottom], card: [card.right, card.bottom], overlap: !(m.right < c.left || m.left > c.right || m.bottom < c.top || m.top > c.bottom) } }));
  await ctx.close(); }
await done();
