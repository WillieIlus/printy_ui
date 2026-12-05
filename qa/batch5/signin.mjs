import { ctxFor, settle, BASE, done, SHOTS } from './h.mjs';
for (const width of [1440, 390]) {
  const ctx = await ctxFor(width); const p = await ctx.newPage();
  await p.goto(BASE + '/sign-in', { waitUntil: 'networkidle' }); await settle(p, 1000);
  const s = width === 390 ? 'm' : 'd';
  await p.locator('input[type=email]').fill('wanjiku.qa@example.com'); await p.locator('input[autocomplete=current-password]').fill('wrong-pass-1');
  await p.getByRole('button', { name: 'Sign in', exact: true }).click(); await settle(p, 1500);
  await p.locator('form').first().screenshot({ path: `${SHOTS}/signin-wrong-${s}.png` });
  console.log(s, await p.evaluate(() => { const i = document.querySelector('input[autocomplete=current-password]'); const e = document.querySelector('input[type=email]'); return [i.getBoundingClientRect().width, e.getBoundingClientRect().width, document.querySelector('[role=alert], .alert')?.textContent]; }));
  // phone sign-in wrong
  await p.getByRole('button', { name: 'Phone', exact: true }).click();
  await p.locator('input[type=tel]').fill('0712345678'); await p.locator('input[autocomplete=current-password]').fill('wrong-pass-1');
  await p.getByRole('button', { name: 'Sign in', exact: true }).click(); await settle(p, 1500);
  console.log('phone', await p.evaluate(() => document.querySelector('form').innerText.replace(/\s+/g,' ')));
  await ctx.close();
}
const ctx = await ctxFor(1440); const p = await ctx.newPage();
await p.goto(BASE + '/sign-up', { waitUntil: 'networkidle' }); await settle(p, 800);
await p.getByText('I want to order printing').click(); await settle(p, 500);
const inputs = p.locator('form input');
console.log('signup inputs', await inputs.count());
await p.locator('input[autocomplete=name], form input').first().fill('Dup Test');
await p.locator('input[type=email]').fill('wanjiku.qa@example.com');
await p.locator('input[type=tel]').fill('+254 722 000 111');
await p.locator('input[type=password]').fill('Password#2026');
await p.locator('input[type=checkbox]').check();
await p.locator('form button[type=submit]').click(); await settle(p, 2500);
console.log('signup dup', await p.evaluate(() => document.querySelector('form')?.innerText.replace(/\s+/g,' ') || document.body.innerText.slice(0,500)));
await done();
