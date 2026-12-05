import { ctxFor, signIn, settle, shot, ACCOUNTS, BASE, done } from './h.mjs';
const out = [];
for (const width of [1440, 390]) {
  for (const who of ['out', 'buyer']) {
    const ctx = await ctxFor(width); const p = await ctx.newPage();
    const failed = []; p.on('requestfailed', r => failed.push(r.url())); p.on('response', r => { if (r.status() >= 400) failed.push(r.status() + ' ' + r.url()); });
    if (who === 'buyer') await signIn(p, ...ACCOUNTS.buyer);
    for (const path of ['/', '/sign-in', '/sign-up', '/terms', '/privacy', '/help', '/legal', '/nope-404']) {
      ctx.__errors.length = 0; failed.length = 0;
      const r = await p.goto(BASE + path, { waitUntil: 'networkidle' }).catch(() => null); await settle(p, 1500);
      const tag = `${who}-${path.replace(/\W+/g, '_') || 'root'}-${width === 390 ? 'm' : 'd'}`;
      await shot(p, tag);
      const m = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, links: [...document.querySelectorAll('footer a')].map(a => a.textContent.trim() + '=' + a.getAttribute('href')), text: document.body.innerText.replace(/\s+/g, ' ').slice(0, 400) }));
      out.push({ tag, http: r?.status(), url: p.url(), ...m, errors: [...ctx.__errors], failed: [...failed] });
    }
    await ctx.close();
  }
}
for (const o of out) console.log(JSON.stringify(o));
await done();
