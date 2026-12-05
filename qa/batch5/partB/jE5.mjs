import { ctx, page, step, result, settle, shot, text, main, done, save, overflow, BASE } from './lib.mjs';
const c = await ctx('E', 'printer', { width: 1440, state: 'printer' }); const p = await page(c);
await p.goto(BASE + '/app/printer/jobs/4', { waitUntil: 'networkidle' }); await settle(p, 3000);
const SKIP = /^(Track|Refresh details|Report production issue|Upload proof|Report a problem with this job|Activity\d+ events|Upload note)$/;
for (let i = 1; i <= 7; i++) {
  const headline = (await main(p, 400)).match(/JOB CARD .*?QR-/)?.[0] ?? '';
  const btns = (await p.locator('main button').allInnerTexts()).map(b => b.trim()).filter(b => b && !SKIP.test(b));
  step(c, `E9.${i}`, `stage action: ${btns[0] ?? '(none)'}`);
  if (!btns.length) { result(c, null, `no action button. ${headline} | ${await main(p, 1500)}`); break; }
  const posts = []; const h = r => { if (['POST', 'PATCH'].includes(r.method()) && r.url().includes('/api/')) posts.push(r.method() + ' ' + r.url().replace(/^https?:\/\/[^/]+/, '')); }; p.on('request', h);
  await p.getByRole('button', { name: btns[0], exact: true }).first().dblclick(); await settle(p, 3500);
  // confirmation / form?
  const after = (await p.locator('main button').allInnerTexts()).map(b => b.trim()).filter(b => b && !SKIP.test(b));
  const modal = after.find(b => /^(Yes|Confirm|Mark|Save|Submit|Pass)/i.test(b) && b !== btns[0]);
  let extra = '';
  if (modal) { await p.getByRole('button', { name: modal, exact: true }).first().click(); await settle(p, 3500); extra = ` + clicked "${modal}"`; }
  p.off('request', h);
  await shot(p, `E9-${i}`, false);
  const now = (await main(p, 400)).match(/JOB CARD .*?QR-/)?.[0] ?? '';
  result(c, posts.length >= 1 && posts.length <= 2, `before="${headline}" clicked "${btns[0]}"${extra} POSTs=${JSON.stringify(posts)} → now="${now}" next=${JSON.stringify((await p.locator('main button').allInnerTexts()).map(b=>b.trim()).filter(b => b && !SKIP.test(b)))}`);
  if (/Ready for dispatch|Out for delivery|handover|Finished/i.test(now) && !after.length) break;
}
const final = await main(p, 3000);
console.log('FINAL', final.slice(0, 1500));
await c.close(); await done();
