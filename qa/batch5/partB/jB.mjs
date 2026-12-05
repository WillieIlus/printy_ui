import { ctx, page, step, result, settle, shot, text, main, overflow, done, save, BASE, ACC, findMail, toLocal } from './lib.mjs';
const accounts = [
  { role: 'buyer', width: 390, name: 'Amani Buyer B5', key: 'buyer', phone: '+254 711 222 333', chooser: 'I want to order printing' },
  { role: 'manager', width: 1440, name: 'Njeri Manager B5', key: 'manager', phone: '0722 555 666', chooser: 'I manage print jobs' },
  { role: 'printer', width: 1440, name: 'Mwangi Printer B5', key: 'printer', phone: '0733 444 555', chooser: 'I run a print shop', shop: 'Mwangi Print Hub' },
];
for (const a of accounts) {
  const [email, pw] = ACC[a.key];
  const c = await ctx('B', a.role, { width: a.width }); const p = await page(c);
  step(c, 'B1', 'sign-up form, empty submit validation');
  await p.goto(BASE + '/sign-up', { waitUntil: 'networkidle' }); await settle(p);
  await p.getByText(a.chooser).click(); await settle(p, 500);
  await p.getByRole('button', { name: /Create (my )?account/ }).click(); await settle(p, 400);
  result(c, /What should we call you|look right|8 characters|Tick the box/.test(await main(p)), (await main(p, 500)));
  step(c, 'B2', `fill with spaced phone "${a.phone}", double-click submit`);
  const t0 = Date.now();
  await p.locator('form input').first().fill(a.name);
  if (a.shop) await p.getByPlaceholder(/Quick Prints/).fill(a.shop).catch(() => {});
  await p.locator('form input[type=email]').fill(email);
  await p.locator('form input[type=tel]').fill(a.phone);
  await p.locator('form input[type=password]').fill(pw);
  await p.locator('form input[type=checkbox]').check();
  const posts = []; p.on('request', r => { if (/register/.test(r.url()) && r.method() === 'POST') posts.push(r.url()); });
  await p.getByRole('button', { name: /Create (my )?account/ }).dblclick(); await settle(p, 3000);
  await shot(p, `B2-after-signup-${a.role}`);
  const after = await main(p, 400);
  result(c, posts.length === 1 && /check|inbox|sent/i.test(after), `register POSTs=${posts.length} | ${after}`);
  step(c, 'B3', 'sign in before confirming email');
  await p.goto(BASE + '/sign-in', { waitUntil: 'networkidle' });
  await p.locator('input[type=email]').fill(email); await p.locator('input[autocomplete=current-password]').fill(pw);
  await p.getByRole('button', { name: 'Sign in', exact: true }).click(); await settle(p, 2000);
  const pre = (await p.locator('form').innerText()).replace(/\s+/g, ' ');
  result(c, /confirm|activat/i.test(pre) && p.url().includes('/sign-in'), pre.slice(0, 260));
  step(c, 'B4', 'open the confirmation e-mail link');
  await p.waitForTimeout(1000);
  const mail = findMail(email, undefined, t0 - 5000);
  if (!mail) { result(c, false, 'no confirmation e-mail found'); await c.close(); continue; }
  await p.goto(toLocal(mail.link), { waitUntil: 'networkidle' }); await settle(p, 3000);
  await shot(p, `B4-confirm-${a.role}`);
  result(c, !/invalid|expired|wrong/i.test(await text(p, 800)), `link=${mail.link.replace(/key=.*/, 'key=…').replace(/\/[A-Za-z0-9:_-]{20,}/, '/…')} -> ${p.url().replace(BASE, '')} | ${await main(p, 300)}`);
  step(c, 'B5', 'sign in after confirming (wrong password first)');
  if (p.url().includes('/sign-in') || !(await p.locator('text=Sign out').count())) {
    await p.goto(BASE + '/sign-in', { waitUntil: 'networkidle' });
    await p.locator('input[type=email]').fill(email.toUpperCase() + ' '); await p.locator('input[autocomplete=current-password]').fill('not-the-password');
    await p.getByRole('button', { name: 'Sign in', exact: true }).click(); await settle(p, 1500);
    const wrong = (await p.locator('form').innerText()).replace(/\s+/g, ' ');
    await p.locator('input[autocomplete=current-password]').fill(pw);
    await p.getByRole('button', { name: 'Sign in', exact: true }).click(); await settle(p, 3000);
    result(c, !p.url().includes('/sign-in'), `wrong-pw="${wrong.match(/That[^.]*\.|No active[^.]*\./)?.[0]}" landed=${p.url().replace(BASE, '')}`);
  } else result(c, true, `already signed in after confirm: ${p.url().replace(BASE, '')}`);
  step(c, 'B6', 'landing page after sign-in');
  await shot(p, `B6-landed-${a.role}`, true);
  result(c, (await overflow(p)) <= 0, `${p.url().replace(BASE, '')} overflow=${await overflow(p)} | ${await main(p, 400)}`);
  await save(c, a.role);
  await c.close();
}
await done();
