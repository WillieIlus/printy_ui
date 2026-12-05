import { ctx, page, step, result, settle, shot, text, main, done, save, ACC, BASE } from './lib.mjs';
const ADMIN = 'http://127.0.0.1:8000';
{
  const c = await ctx('D', 'admin', { width: 1440 }); const p = await page(c);
  step(c, 'D0d', 'admin: tick "manager public opt in" (no manager-side control exists)');
  await p.goto(ADMIN + '/admin/login/?next=/admin/accounts/userprofile/%3Fq%3Dnjeri.mgr.b5', { waitUntil: 'networkidle' });
  await p.locator('#id_username').fill(ACC.admin[0]); await p.locator('#id_password').fill(ACC.admin[1]);
  await p.locator('input[type=submit]').click(); await settle(p, 1500);
  await p.locator('#result_list tbody tr th a').first().click(); await settle(p, 1500);
  await p.locator('#id_manager_public_opt_in').check();
  await p.locator('input[name=_save]').click(); await settle(p, 1500);
  result(c, /changed successfully/i.test(await text(p, 2000)), (await p.locator('.messagelist').innerText().catch(() => '')).trim());
  await c.close();
}
for (const width of [1440, 390]) {
  const c = await ctx('D', 'manager', { width, state: 'manager' }); const p = await page(c);
  step(c, 'D1', 'manager setup: profile, turnaround, taking jobs → Save');
  await p.goto(BASE + '/app/manager/setup', { waitUntil: 'networkidle' }); await settle(p, 2500);
  if (width === 1440) {
    const field = label => p.locator('label', { hasText: new RegExp(label, 'i') }).locator('input, textarea').first();
    await field('Display name').fill('Njeri M.');
    await field('Business name').fill('Njeri Print Desk');
    await field('Short bio').fill('Business cards and flyers, Westlands.');
    await field('Areas served').fill('Westlands, CBD');
    await field('Specialties').fill('Business cards, Flyers');
    await field('Turnaround').fill('48');
    const taking = p.locator('label', { hasText: "I'm taking new jobs" }).locator('input'); if (!(await taking.isChecked())) await taking.check();
    await p.getByRole('button', { name: 'Save', exact: true }).first().click(); await settle(p, 2000);
  }
  await shot(p, 'D1-setup', true);
  const t = await main(p, 2500);
  result(c, /saved|Verified/i.test(t), t.match(/(Saved[^.]*\.|Verification.{0,200})/)?.[0] ?? t.slice(0, 300));
  if (width === 1440) await save(c, 'manager');
  await c.close();
}
// Visible to buyers now?
{
  const c = await ctx('D', 'visitor', { width: 1440 }); const p = await page(c);
  step(c, 'D2', 'approved manager appears in Verified managers on the homepage');
  await p.goto(BASE + '/', { waitUntil: 'networkidle' }); await settle(p, 3000);
  const mg = p.locator('section', { hasText: 'Verified managers' }).last(); await mg.scrollIntoViewIfNeeded(); await settle(p, 2500);
  const t = (await mg.innerText()).replace(/\s+/g, ' ');
  result(c, /Njeri/.test(t), t.slice(0, 400));
  await c.close();
}
await done();
