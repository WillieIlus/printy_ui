import { ctx, page, step, result, settle, shot, text, main, done, save, ACC, BASE, signIn } from './lib.mjs';
// Before approval: what does Njeri's desk say?
{
  const c = await ctx('D', 'manager', { width: 1440, state: 'manager' }); const p = await page(c);
  step(c, 'D0a', 'unverified manager: setup / public profile');
  await p.goto(BASE + '/app/manager/setup', { waitUntil: 'networkidle' }); await settle(p, 2500);
  await shot(p, 'D0a-setup-unverified', true);
  result(c, null, await main(p, 900));
  await c.close();
}
const ADMIN = 'http://127.0.0.1:8000';
const c = await ctx('D', 'admin', { width: 1440 }); const p = await page(c);
step(c, 'D0b', 'admin: sign in to Django admin');
await p.goto(ADMIN + '/admin/login/', { waitUntil: 'networkidle' });
await p.locator('#id_username').fill(ACC.admin[0]); await p.locator('#id_password').fill(ACC.admin[1]);
await p.locator('input[type=submit]').click(); await settle(p, 1500);
result(c, /Site administration|Log out/i.test(await text(p, 3000)), p.url());
step(c, 'D0c', 'admin: find Njeri profile and tick "manager verified"');
await p.goto(ADMIN + '/admin/accounts/userprofile/?q=njeri.mgr.b5', { waitUntil: 'networkidle' });
await p.locator('#result_list tbody tr th a').first().click(); await settle(p, 1500);
await shot(p, 'D0c-admin-profile', true);
const verified = p.locator('#id_manager_verified'); const before = await verified.isChecked();
await verified.check();
const optIn = p.locator('#id_manager_public_opt_in'); const optBefore = await optIn.isChecked().catch(() => null);
await p.locator('input[name=_save]').click(); await settle(p, 2000);
const msg = await p.locator('.messagelist, .errornote, .errorlist').allInnerTexts();
result(c, msg.some(m => /changed successfully/i.test(m)), `verified before=${before} public_opt_in(left as is)=${optBefore} | ${msg.join(' | ')}`);
await c.close();
await done();
