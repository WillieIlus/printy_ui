import { ctx, page, step, result, settle, shot, text, main, done, save, overflow, BASE, ACC } from './lib.mjs';
const ADMIN = 'http://127.0.0.1:8000';
{
  const c = await ctx('F', 'admin', { width: 1440 }); const p = await page(c);
  step(c, 'F2', 'admin: release payouts for QR-20261205-0006 (admin action)');
  await p.goto(ADMIN + '/admin/login/', { waitUntil: 'networkidle' });
  await p.locator('#id_username').fill(ACC.admin[0]); await p.locator('#id_password').fill(ACC.admin[1]);
  await p.locator('input[type=submit]').click(); await settle(p, 1500);
  await p.goto(ADMIN + '/admin/jobs/managedjob/', { waitUntil: 'networkidle' });
  const rows = p.locator('#result_list tbody tr').filter({ hasText: /QR-20261205-0006|Amani|\b5\b/ });
  console.log('  rows:', (await p.locator('#result_list tbody tr').allInnerTexts()).map(r => r.replace(/\s+/g, ' ').slice(0, 120)).join(' || '));
  const count = await rows.count();
  await rows.first().locator('input.action-select').check();
  await p.locator('select[name=action]').selectOption('release_payouts');
  await p.locator('button[name=index], input[name=index]').first().click(); await settle(p, 2500);
  await shot(p, 'F2-admin-release', false);
  const msgs = await p.locator('.messagelist li').allInnerTexts();
  result(c, msgs.some(m => /paid out/i.test(m)), `rows=${count} | ${msgs.join(' | ')}`);
  await c.close();
}
for (const [who, path] of [['manager', '/app/manager/jobs/5'], ['printer', '/app/printer/jobs/4'], ['printer', '/app/printer']]) {
  const c = await ctx('F', who, { width: 1440, state: who }); const p = await page(c);
  step(c, 'F3', `${who} ${path} after release`);
  await p.goto(BASE + path, { waitUntil: 'networkidle' }); await settle(p, 3500);
  await shot(p, `F3-${who}-${path.split('/').pop()}`, true);
  const t = await main(p, 6000);
  result(c, /Paid out|released|paid/i.test(t), (t.match(/(PAYOUT AND SETTLEMENT.{0,300}|IN QUEUE.{0,160}|YOUR EARNINGS.{0,120})/g) ?? []).join(' ## '));
  await c.close();
}
await done();
