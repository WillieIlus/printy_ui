import { ctx, page, step, result, settle, shot, text, main, done, save, overflow, BASE } from './lib.mjs';
for (const [who, path, w] of [['manager', '/app/manager/jobs/5', 1440], ['manager', '/app/manager/jobs', 390], ['printer', '/app/printer/jobs/4', 1440], ['printer', '/app/printer', 390]]) {
  const c = await ctx('F', who, { width: w, state: who }); const p = await page(c);
  step(c, 'F1', `${who} ${path}: completed + payout`);
  await p.goto(BASE + path, { waitUntil: 'networkidle' }); await settle(p, 3500);
  await shot(p, `F1-${who}-${path.split('/').pop()}`, true);
  const t = await main(p, 6000);
  result(c, /Completed/i.test(t), `overflow=${await overflow(p)} | ${(t.match(/(JOB CARD.{0,140}|IN QUEUE.{0,200}|Jobs All.{0,300})/)?.[0] ?? '')} || payout: ${(t.match(/(PAYOUT.{0,320}|YOUR EARNINGS.{0,160})/g) ?? []).join(' ## ')}`);
  await c.close();
}
await done();
