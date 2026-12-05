// Batch-4 verification harness (dev server on :3010, local Django on :8000).
import sparticuz from '@sparticuz/chromium';
import { chromium } from 'playwright-core';
export const BASE = process.env.BASE || 'http://127.0.0.1:3010';
export const SHOTS = process.env.SHOTS || '/home/user/qa/fix5/shots';
import fs from 'node:fs'; fs.mkdirSync(SHOTS, { recursive: true });
let browser;
export async function launch() {
  browser ||= await chromium.launch({ executablePath: await sparticuz.executablePath(), args: sparticuz.args.filter(a => !a.startsWith('--headless') && a !== '--single-process'), headless: true, env: { ...process.env, LD_LIBRARY_PATH: '/tmp/al/lib:/tmp', FONTCONFIG_PATH: '/tmp/fonts' } });
  return browser;
}
export async function ctxFor(width = 1440) {
  const b = await launch();
  const mobile = width < 600;
  const ctx = await b.newContext(mobile ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'en-KE', timezoneId: 'Africa/Nairobi' } : { viewport: { width: 1440, height: 900 } , locale: 'en-KE', timezoneId: 'Africa/Nairobi' });
  ctx.__errors = [];
  ctx.on('page', p => { p.on('pageerror', e => ctx.__errors.push('pageerror: ' + e.message)); p.on('console', m => { if (m.type() === 'error') ctx.__errors.push('console: ' + m.text().slice(0, 300)); }); });
  return ctx;
}
export async function signIn(p, email, password) {
  await p.goto(BASE + '/sign-in', { waitUntil: 'networkidle' });
  await p.locator('input[type=email]').fill(email);
  await p.locator('input[autocomplete=current-password]').fill(password);
  await p.getByRole('button', { name: 'Sign in', exact: true }).click();
  await p.waitForURL(u => !String(u).includes('/sign-in'), { timeout: 30000 });
  await p.waitForLoadState('networkidle');
}
export async function settle(p, ms = 1200) { await p.waitForLoadState('networkidle').catch(() => {}); await p.waitForTimeout(ms); }
export async function shot(p, name) { await p.evaluate(() => window.scrollTo(0, 0)); await p.waitForTimeout(300); await p.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true }); return name; }
export const ACCOUNTS = { buyer: ['wanjiku.qa@example.com', 'Wanjiku#2026'], manager: ['otieno.mgr.qa@example.com', 'Otieno#2026'], printer: ['kamau.print.qa@example.com', 'Kamau#2026x'] };
export async function done() { await browser?.close(); }
