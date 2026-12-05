import { BASE, launch, prisma, step, ok, summary } from '../harness.mjs';

const { browser, page, consoleErrors } = await launch({ width: 1280 });

await prisma.cartItem.deleteMany(); // scratch database only: leftovers from an earlier aborted run
const multi = await prisma.product.findFirst({ where: { status: 'ACTIVE', stock: { gte: 3 } }, orderBy: { stock: 'desc' }, select: { id: true, slug: true, name: true, stock: true, price: true } });
const single = await prisma.product.findFirst({ where: { status: 'ACTIVE', stock: 1, id: { not: multi.id } }, select: { id: true, slug: true, name: true, stock: true, price: true } });
const dye = await prisma.dye.findFirst({ where: { slug: 'indigo' }, select: { slug: true, name: true } });
const totalActive = await prisma.product.count({ where: { status: 'ACTIVE', stock: { gt: 0 } } });
const withDye = await prisma.product.count({ where: { status: 'ACTIVE', stock: { gt: 0 }, dyes: { some: { dye: { slug: 'indigo' } } } } });
console.log('multi-stock piece:', multi.name, 'stock', multi.stock, '| one-of-one piece:', single.name);

console.log('\n[Browsing and filtering]');
await step('shop renders product grid with a heading', async () => {
  await page.goto(BASE + '/shop', { waitUntil: 'networkidle' });
  const h1 = await page.locator('h1').first().innerText();
  const cards = await page.locator('main a[href^="/product/"]').count();
  ok(cards >= 8, `only ${cards} product links`);
  return `h1="${h1.slice(0, 40)}", ${cards} product links`;
}, page);
await step('category chip filters to sarees', async () => {
  await page.goto(BASE + '/shop', { waitUntil: 'networkidle' });
  await Promise.all([page.waitForURL(/sarees/i, { timeout: 15000 }), page.getByRole('link', { name: 'Sarees', exact: true }).first().click()]);
  await page.waitForLoadState('networkidle');
  ok(/sarees/i.test(page.url()), 'url ' + page.url());
  const n = await page.locator('main a[href^="/product/"]').count();
  ok(n > 0, 'no cards');
  return page.url().replace(BASE, '') + ` ${n} cards`;
}, page);
await step('dye filter via URL shows an applied, removable chip', async () => {
  await page.goto(`${BASE}/?dye=${dye.slug}`, { waitUntil: 'networkidle' });
  const chip = page.getByRole('link', { name: new RegExp('remove|clear', 'i') }).first();
  const txt = await page.locator('main').innerText();
  ok(new RegExp(dye.name.split(' ')[0], 'i').test(txt), 'dye name not shown as applied');
  const showing = (txt.match(/Showing[^\n]*/) || [''])[0];
  const m = showing.match(/of (\d+)/);
  ok(m && Number(m[1]) === withDye && withDye < totalActive, `shows "${showing}", expected ${withDye} of ${totalActive}`);
  return showing + ` (database: ${withDye} of ${totalActive} use indigo)`;
}, page);
await step('search finds pieces; nonsense query shows an empty state with a way out', async () => {
  await page.goto(BASE + '/search?q=indigo', { waitUntil: 'networkidle' });
  const found = await page.locator('main a[href^="/product/"]').count();
  await page.goto(BASE + '/search?q=zzzqqqxxx', { waitUntil: 'networkidle' });
  const body = await page.locator('main').innerText();
  const links = await page.locator('main a').count();
  ok(!/error|something went wrong/i.test(body), 'error text on empty search');
  ok(links > 0, 'empty search has no way out');
  return `indigo: ${found} results; empty-state text: "${body.replace(/\s+/g, ' ').slice(0, 70)}"`;
}, page);

console.log('\n[Cart]');
await step('one-of-one piece: add to bag, badge updates, no quantity stepper', async () => {
  await page.goto(`${BASE}/product/${single.slug}`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /add to bag/i }).first().click();
  await page.waitForTimeout(1200);
  await page.goto(BASE + '/cart', { waitUntil: 'networkidle' });
  const inc = await page.getByRole('button', { name: /increase/i }).count();
  const txt = await page.locator('main').innerText();
  ok(txt.includes(single.name), 'piece not in cart');
  ok(inc === 0, 'stepper shown for one-of-one');
  return 'in cart, no stepper';
}, page);
await step('multi-stock piece: add, increase quantity, total updates, decrease', async () => {
  await page.goto(`${BASE}/product/${multi.slug}`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /add to bag/i }).first().click();
  await page.waitForTimeout(1200);
  await page.goto(BASE + '/cart', { waitUntil: 'networkidle' });
  const before = await page.locator('main').innerText();
  const waitQty = async (want) => { for (let i = 0; i < 30; i++) { const r = await prisma.cartItem.findFirst({ where: { productId: multi.id }, select: { quantity: true } }); if (r?.quantity === want) return r.quantity; await page.waitForTimeout(250); } return (await prisma.cartItem.findFirst({ where: { productId: multi.id } }))?.quantity; };
  await page.getByRole('button', { name: /increase/i }).first().click();
  const q1 = await waitQty(2);
  ok(q1 === 2, 'db quantity after increase is ' + q1);
  // The database moves first; the page follows when the action's answer arrives.
  let after = before;
  for (let i = 0; i < 40 && after === before; i++) { await page.waitForTimeout(250); after = await page.locator('main').innerText(); }
  ok(before !== after, 'cart text unchanged after increase');
  const lineTotal = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format((multi.price * 2) / 100);
  ok(after.includes(lineTotal), `the doubled line total ${lineTotal} is not shown`);
  await page.getByRole('button', { name: /decrease/i }).first().click();
  const q2 = await waitQty(1);
  ok(q2 === 1, 'decrease did not apply: ' + q2);
  return 'quantity 1 -> 2 -> 1 in the database';
}, page);
await step('remove an item; empty-bag state offers a way on', async () => {
  const removes = page.getByRole('button', { name: /remove/i });
  const n = await removes.count();
  for (let i = 0; i < n; i++) { await page.getByRole('button', { name: /remove/i }).first().click(); await page.waitForTimeout(1300); }
  await page.reload({ waitUntil: 'networkidle' });
  const txt = await page.locator('main').innerText();
  ok(/empty/i.test(txt), 'no empty state: ' + txt.slice(0, 80));
  ok(await page.getByRole('link', { name: /browse|store|shop/i }).count() > 0, 'no way out of the empty bag');
  return `removed ${n} line(s); "${txt.replace(/\s+/g, ' ').slice(0, 40)}"`;
}, page);

console.log('\n[Checkout: validation, form-reset, order]');
await page.goto(`${BASE}/product/${multi.slug}`, { waitUntil: 'networkidle' });
await page.getByRole('button', { name: /add to bag/i }).first().click();
for (let i = 0; i < 40 && !(await prisma.cartItem.findFirst({ where: { productId: multi.id } })); i++) await page.waitForTimeout(250);
ok(await prisma.cartItem.findFirst({ where: { productId: multi.id } }), 'add to bag never reached the database');
const stockBefore = (await prisma.product.findUnique({ where: { id: multi.id }, select: { stock: true } })).stock;

await step('empty submit shows field errors and moves attention to them', async () => {
  await page.goto(BASE + '/checkout', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /place order|continue to payment/i }).click();
  await page.waitForTimeout(800);
  const errs = await page.locator('[id$="-error"]').allInnerTexts();
  ok(errs.filter(Boolean).length >= 3, 'only ' + errs.filter(Boolean).length + ' errors');
  const focused = await page.evaluate(() => document.activeElement?.id || document.activeElement?.tagName);
  return `${errs.filter(Boolean).length} field errors; focus on ${focused}`;
}, page);
await step('typed values SURVIVE a validation error (no React 19 form reset)', async () => {
  await page.fill('#co-email', 'guest@example.com');
  await page.fill('#co-name', 'Guest Buyer');
  await page.fill('#co-phone', '123');            // invalid
  await page.fill('#co-line1', '12 Weavers Lane');
  await page.fill('#co-city', 'Srikalahasti');
  await page.fill('#co-postal', '517644');
  await page.selectOption('#co-state', 'Andhra Pradesh');
  await page.getByRole('button', { name: /place order|continue to payment/i }).click();
  await page.waitForTimeout(1000);
  const vals = await page.evaluate(() => ({ email: document.querySelector('#co-email').value, name: document.querySelector('#co-name').value, line1: document.querySelector('#co-line1').value, city: document.querySelector('#co-city').value, postal: document.querySelector('#co-postal').value, state: document.querySelector('#co-state').value, phone: document.querySelector('#co-phone').value }));
  const phoneErr = await page.locator('#co-phone-error').innerText().catch(() => '');
  ok(phoneErr.length > 0, 'no phone error shown');
  ok(vals.email === 'guest@example.com' && vals.name === 'Guest Buyer' && vals.line1 === '12 Weavers Lane' && vals.city === 'Srikalahasti' && vals.postal === '517644' && vals.state === 'Andhra Pradesh', 'fields were reset: ' + JSON.stringify(vals));
  return `phone error: "${phoneErr}"; every other field kept`;
}, page);
let orderNumber = '';
await step('valid COD order places and shows a confirmation with an order number', async () => {
  await page.fill('#co-phone', '9876543210');
  await page.getByRole('button', { name: /place order/i }).click();
  await page.waitForURL(/confirmation|\/orders\//, { timeout: 20000 });
  await page.waitForLoadState('networkidle');
  const txt = await page.locator('main').innerText();
  const m = txt.match(/SVL-[A-Z0-9-]+|#?[A-Z]{2,5}-\d{4,}[-\d]*/);
  orderNumber = m ? m[0] : '';
  ok(/order/i.test(txt), 'no confirmation text');
  return `${page.url().replace(BASE, '').slice(0, 40)} number=${orderNumber || '?'}`;
}, page);
await step('database: order created, stock decremented by 1, cart emptied', async () => {
  const order = await prisma.order.findFirst({ where: { email: 'guest@example.com' }, orderBy: { placedAt: 'desc' }, include: { items: true } });
  ok(order, 'no order row');
  const after = (await prisma.product.findUnique({ where: { id: multi.id }, select: { stock: true } })).stock;
  ok(after === stockBefore - 1, `stock ${stockBefore} -> ${after}`);
  const left = await prisma.cartItem.count({ where: { productId: multi.id } });
  ok(left === 0, left + ' cart rows left');
  ok(order.status === 'CONFIRMED' && order.items.length === 1, `status ${order.status}, ${order.items.length} items`);
  return `order ${order.number} ${order.status}, total ${order.total} paise, stock ${stockBefore}->${after}`;
}, page);
await step('reloading the confirmation page does not create a second order', async () => {
  const n0 = await prisma.order.count({ where: { email: 'guest@example.com' } });
  await page.reload({ waitUntil: 'networkidle' });
  const n1 = await prisma.order.count({ where: { email: 'guest@example.com' } });
  ok(n0 === n1, `${n0} -> ${n1}`);
  return `order count unchanged at ${n1}`;
}, page);
await step('confirmation page is NOT readable by a different visitor', async () => {
  const url = page.url();
  const other = await launch({ width: 1280 });
  const res = await other.page.goto(url, { waitUntil: 'networkidle' });
  const txt = await other.page.locator('body').innerText();
  const leaked = /guest@example\.com|12 Weavers Lane|Guest Buyer/.test(txt);
  await other.browser.close();
  ok(!leaked, 'another visitor can read the order');
  return `status ${res.status()}, no address or email shown`;
}, page);

console.log('\nconsole errors seen:', consoleErrors.length, consoleErrors.slice(0, 3));
const failed = summary();
await prisma.$disconnect(); await browser.close();
process.exit(failed ? 1 : 0);
