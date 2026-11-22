import { BASE, launch, prisma, step, ok, summary } from '../harness.mjs';
const { browser, page } = await launch({ width: 1280 });
await prisma.cartItem.deleteMany();
const piece = await prisma.product.findFirst({ where: { status: 'ACTIVE', stock: { gte: 2 } }, select: { id: true, slug: true } });
await page.goto(`${BASE}/product/${piece.slug}`, { waitUntil: 'networkidle' });
await page.getByRole('button', { name: /add to bag/i }).first().click();
for (let i = 0; i < 40 && !(await prisma.cartItem.findFirst({ where: { productId: piece.id } })); i++) await page.waitForTimeout(250);

const describe = () => page.evaluate(() => {
  const e = document.activeElement; if (!e || e === document.body) return null;
  const cs = getComputedStyle(e); const r = e.getBoundingClientRect();
  const ring = (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) || /rgb/.test(cs.boxShadow || '') && cs.boxShadow !== 'none';
  return { id: e.id || '', name: e.getAttribute('name') || '', tag: e.tagName.toLowerCase(), text: (e.innerText || e.getAttribute('aria-label') || '').trim().slice(0, 28), ring, visible: r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight };
});

await step('checkout: keyboard-only Tab order reaches every field, in reading order, with a visible focus ring', async () => {
  await page.goto(BASE + '/checkout', { waitUntil: 'networkidle' });
  await page.locator('h1').first().focus().catch(() => {});
  await page.evaluate(() => { document.activeElement?.blur?.(); window.scrollTo(0, 0); });
  await page.keyboard.press('Tab');
  const seen = [];
  for (let i = 0; i < 60; i++) {
    const d = await describe();
    if (d) seen.push(d);
    if (d && /place order|continue to payment/i.test(d.text)) break;
    await page.keyboard.press('Tab');
  }
  const ids = seen.map((s) => s.id || s.name || s.text);
  const order = ['co-email', 'co-name', 'co-phone', 'co-line1', 'co-line2', 'co-city', 'co-postal', 'co-state'];
  let last = -1;
  for (const id of order) { const at = ids.indexOf(id); ok(at > -1, id + ' never received focus'); ok(at > last, id + ' is out of order'); last = at; }
  ok(seen.some((s) => /place order/i.test(s.text)), 'never reached the Place order button');
  const noRing = seen.filter((s) => !s.ring).map((s) => s.id || s.text);
  ok(noRing.length === 0, 'no visible focus indicator on: ' + noRing.join(', '));
  const hidden = seen.filter((s) => !s.visible).map((s) => s.id || s.text);
  ok(hidden.length === 0, 'focus moved to something off-screen: ' + hidden.join(', '));
  return `${seen.length} stops, all ringed and on-screen; fields in order, ends at the button`;
}, page);
await step('checkout: submitting with Enter from a field validates and focus lands on the error summary', async () => {
  await page.goto(BASE + '/checkout', { waitUntil: 'networkidle' });
  await page.focus('#co-email');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(1500);
  const a = await page.evaluate(() => ({ role: document.activeElement?.getAttribute('role'), text: document.activeElement?.innerText?.slice(0, 60) }));
  ok(a.role === 'alert', 'focus is on ' + JSON.stringify(a));
  return 'focus on the alert: "' + a.text.replace(/\n/g, ' ') + '"';
}, page);
await step('add-to-bag drawer: opens, Escape closes it, focus returns to Add to bag', async () => {
  await prisma.cartItem.deleteMany();
  await page.goto(`${BASE}/product/${piece.slug}`, { waitUntil: 'networkidle' });
  const add = page.getByRole('button', { name: /add to bag/i }).first();
  await add.focus(); await page.keyboard.press('Enter');
  await page.waitForSelector('[role="dialog"]', { timeout: 8000 });
  const inside = await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'));
  await page.keyboard.press('Escape'); await page.waitForTimeout(900);
  const closed = await page.locator('[role="dialog"]').count();
  const back = await page.evaluate(() => (document.activeElement?.innerText || document.activeElement?.getAttribute('aria-label') || '').toLowerCase().trim());
  ok(closed === 0, 'Escape did not close the drawer');
  ok(inside, 'focus was not moved into the drawer when it opened');
  ok(/bag|cart/.test(back), 'focus did not return: "' + back.slice(0, 30) + '"');
  return 'focus moved in, Escape closed it, focus back on "' + back.slice(0, 24) + '"';
}, page);
await step('skip link or first Tab stop leads past the header', async () => {
  await page.goto(BASE + '/', { waitUntil: 'networkidle' });
  await page.keyboard.press('Tab');
  const d = await describe();
  ok(d && /skip|main|content/i.test(d.text), 'first stop is "' + (d && d.text) + '"');
  return 'first Tab stop: "' + d.text + '"';
}, page);
summary();
await prisma.cartItem.deleteMany(); await prisma.$disconnect(); await browser.close();
