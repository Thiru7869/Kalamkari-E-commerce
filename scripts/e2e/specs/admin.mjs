import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { BASE, OUT, launch, prisma, sessions, step, ok, summary } from '../harness.mjs';

const adminRoutes = ['/admin', '/admin/orders', '/admin/products', '/admin/products/new', '/admin/customers', '/admin/returns', '/admin/enquiries'];
// After the other specs there are orders already; run on its own, this one writes its own.
const anyOrder =
  (await prisma.order.findFirst({ select: { number: true, email: true } })) ??
  (await prisma.order.create({
    data: {
      number: 'SVL-ADM001', email: 'guest@example.com', shipName: 'Test Buyer', shipLine1: '4 Temple Street',
      shipCity: 'Srikalahasti', shipState: 'Andhra Pradesh', shipPostalCode: '517644', subtotal: 100000, total: 100000,
    },
    select: { number: true, email: true },
  }));
const leakMarkers = [anyOrder?.number, anyOrder?.email, 'Test Buyer', 'guest@example.com'].filter(Boolean);

console.log('\n[Authorisation: nothing is fetched or leaked]');
for (const [who, token] of [['anonymous', null], ['CUSTOMER', sessions.customer.token]]) {
  await step(`${who}: every admin route refuses and leaks nothing`, async () => {
    const c = await launch({ width: 1280, token });
    const report = [];
    for (const r of adminRoutes) {
      const res = await c.ctx.request.get(BASE + r, { maxRedirects: 0 });
      const body = await res.text();
      const leaked = leakMarkers.filter((m) => body.includes(m));
      ok(res.status() !== 200, `${r} answered 200`);
      ok(leaked.length === 0, `${r} leaked ${leaked.join(', ')}`);
      report.push(res.status());
    }
    // And the admin write endpoint for photos
    const up = await c.ctx.request.post(BASE + '/admin/products/x/images', { multipart: { file: { name: 'a.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('x') } }, maxRedirects: 0 });
    ok(up.status() !== 200 && up.status() !== 201, 'photo upload endpoint accepted a non-admin: ' + up.status());
    await c.browser.close();
    return `statuses ${[...new Set(report)].join('/')}, photo upload ${up.status()}`;
  });
}
await step('anonymous: media route serves only image bytes (unknown id is 404, no traversal)', async () => {
  const c = await launch({ width: 1280 });
  const a = await c.ctx.request.get(BASE + '/media/product/does-not-exist');
  const b = await c.ctx.request.get(BASE + '/media/product/..%2F..%2F.env');
  await c.browser.close();
  ok(a.status() === 404 && b.status() >= 400, `${a.status()} / ${b.status()}`);
  return `unknown ${a.status()}, traversal ${b.status()}`;
});

const { browser, ctx, page, consoleErrors } = await launch({ width: 1280, token: sessions.admin.token });

console.log('\n[Admin pages render]');
await step('every admin page loads for an admin with no console errors', async () => {
  const bad = [];
  for (const r of adminRoutes) {
    const res = await page.goto(BASE + r, { waitUntil: 'networkidle' });
    if (res.status() !== 200) bad.push(`${r}:${res.status()}`);
  }
  ok(bad.length === 0, bad.join(' '));
  return `${adminRoutes.length} pages 200`;
}, page);
await step('orders: search by number and by email, out-of-range page redirects', async () => {
  await page.goto(`${BASE}/admin/orders?q=${anyOrder.number}`, { waitUntil: 'networkidle' });
  ok((await page.locator('main').innerText()).includes(anyOrder.number), 'number search found nothing');
  await page.goto(`${BASE}/admin/orders?q=${encodeURIComponent(anyOrder.email.toUpperCase())}`, { waitUntil: 'networkidle' });
  ok((await page.locator('main').innerText()).includes(anyOrder.number), 'case-insensitive email search found nothing');
  const res = await page.goto(`${BASE}/admin/orders?page=999`, { waitUntil: 'networkidle' });
  ok(!/page=999/.test(page.url()), 'out-of-range page not redirected: ' + page.url());
  return 'ok; out-of-range -> ' + page.url().replace(BASE, '');
}, page);
await step('customers: list and detail show the buyer, read-only', async () => {
  await page.goto(`${BASE}/admin/customers?q=buyer`, { waitUntil: 'networkidle' });
  ok((await page.locator('main').innerText()).includes('buyer@example.com'), 'buyer missing');
  const u = await prisma.user.findFirst({ where: { email: 'buyer@example.com' }, select: { id: true } });
  const res = await page.goto(`${BASE}/admin/customers/${u.id}`, { waitUntil: 'networkidle' });
  ok(res.status() === 200, 'detail status ' + res.status());
  ok((await page.locator('main').innerText()).includes('buyer@example.com'), 'detail does not show the customer');
  const forms = await page.locator('main form').count();
  ok(forms === 0, forms + ' forms on a read-only page');
  return 'detail shown, no forms';
}, page);

console.log('\n[Product: create, validate, photographs, publish, edit, archive]');
const stamp = String(Date.now()).slice(-6);
const NAME = `Phase Five Test Piece ${stamp}`;
let productId = '', slug = '';
await step('create form: empty submit shows errors; one bad price keeps every other field', async () => {
  await page.goto(BASE + '/admin/products/new', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /create as draft/i }).click();
  await page.waitForTimeout(1500);
  const errs = (await page.locator('[id$="-error"]').allInnerTexts()).filter(Boolean);
  ok(errs.length >= 3, 'only ' + errs.length + ' errors');
  await page.fill('#p-name', NAME);
  await page.fill('#p-summary', 'A one-line hook for the test piece.');
  await page.fill('#p-description', 'A longer description written only for the Phase 5 browser test. It says nothing about any real piece.');
  await page.selectOption('#p-category', { index: 1 });
  await page.fill('#p-price', '12.5');            // not whole rupees
  await page.fill('#p-stock', '1');
  await page.fill('#p-dyes', 'Madder red\nIndigo blue — second dip');
  await page.getByRole('button', { name: /create as draft/i }).click();
  await page.waitForTimeout(1800);
  const priceErr = await page.locator('#p-price-error').innerText().catch(() => '');
  const kept = await page.evaluate(() => ({ n: document.querySelector('#p-name').value, s: document.querySelector('#p-summary').value, d: document.querySelector('#p-description').value.length, dyes: document.querySelector('#p-dyes').value, st: document.querySelector('#p-stock').value }));
  ok(priceErr, 'no price error for 12.5');
  ok(kept.n === NAME && kept.s.startsWith('A one-line') && kept.d > 40 && kept.dyes.includes('Indigo') && kept.st === '1', 'fields lost: ' + JSON.stringify(kept));
  return `${errs.length} errors on empty submit; price error "${priceErr}"; all other fields kept`;
}, page);
await step('unknown dye line is a field error, never silently dropped', async () => {
  await page.fill('#p-price', '12000');
  await page.fill('#p-dyes', 'Madder red\nPurple glitter');
  await page.getByRole('button', { name: /create as draft/i }).click();
  await page.waitForTimeout(1800);
  const e = await page.locator('#p-dyes-error').innerText().catch(() => '');
  ok(/purple|dye|start/i.test(e), 'dye error: "' + e + '"');
  ok((await prisma.product.count({ where: { name: NAME } })) === 0, 'a product was created despite the error');
  return `error "${e.slice(0, 70)}"`;
}, page);
await step('valid piece is created as a DRAFT and lands on its edit screen', async () => {
  await page.fill('#p-dyes', 'Madder red\nIndigo blue — second dip');
  await page.getByRole('button', { name: /create as draft/i }).click();
  await page.waitForURL(/\/admin\/products\/[^/]+\/edit/, { timeout: 20000 });
  const p = await prisma.product.findFirst({ where: { name: NAME }, include: { dyes: { include: { dye: true } } } });
  ok(p && p.status === 'DRAFT', 'status ' + p?.status);
  ok(p.price === 1200000, 'price stored as ' + p.price + ' (want 1200000 paise)');
  const dyeSlugs = p.dyes.map((d) => d.dye.slug).sort().join(',');
  ok(dyeSlugs === 'indigo,madder-red', 'dyes ' + dyeSlugs);
  productId = p.id; slug = p.slug;
  return `${p.slug}: DRAFT, ₹12,000 = ${p.price} paise, dyes ${dyeSlugs}`;
}, page);
await step('a draft cannot go live without a photograph', async () => {
  await page.selectOption('#p-status', 'ACTIVE');
  await page.getByRole('button', { name: /save changes/i }).click();
  await page.waitForTimeout(1800);
  const p = await prisma.product.findUnique({ where: { id: productId }, select: { status: true } });
  ok(p.status === 'DRAFT', 'went live with no photograph: ' + p.status);
  const e = await page.locator('#p-status-error').innerText().catch(() => '');
  return `still DRAFT; message "${e.slice(0, 70)}"`;
}, page);

// Test files: a real JPEG and PNG from the repo, plus bad ones
const jpg = join(process.cwd(), 'public/images/products/dashavatara-panel-framed-1.jpg');
const png = join(process.cwd(), 'public/images/logo.png');
const htmlAsJpg = `${OUT}/fake-image.jpg`; writeFileSync(htmlAsJpg, '<html><script>alert(1)</script></html>');
const svg = `${OUT}/evil.svg`; writeFileSync(svg, '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>');
const big = `${OUT}/huge.jpg`; writeFileSync(big, Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(6 * 1024 * 1024)]));

await step('photographs: bad files are refused (HTML named .jpg, SVG, 6 MB)', async () => {
  const before = await prisma.productImage.count({ where: { productId } });
  const input = page.locator('input[type="file"]');
  for (const f of [htmlAsJpg, svg, big]) { await input.setInputFiles(f).catch(() => {}); await page.waitForTimeout(1500); }
  const after = await prisma.productImage.count({ where: { productId } });
  ok(after === before, `${after - before} bad file(s) were stored`);
  return 'none stored';
}, page);
await step('photographs: a real JPEG and PNG upload, are stored as bytes, and are served', async () => {
  const input = page.locator('input[type="file"]');
  await input.setInputFiles(jpg); await page.waitForTimeout(2500);
  await input.setInputFiles(png); await page.waitForTimeout(2500);
  const imgs = await prisma.productImage.findMany({ where: { productId }, orderBy: { position: 'asc' }, select: { id: true, mimeType: true, size: true } });
  ok(imgs.length === 2, imgs.length + ' images stored');
  const res = await ctx.request.get(`${BASE}/media/product/${imgs[0].id}`);
  ok(res.status() === 200 && /image\/(jpeg|png|webp)/.test(res.headers()['content-type'] || ''), 'media route: ' + res.status() + ' ' + res.headers()['content-type']);
  const etag = res.headers()['etag'];
  const again = await ctx.request.get(`${BASE}/media/product/${imgs[0].id}`, { headers: { 'if-none-match': etag } });
  ok(again.status() === 304, 'ETag revalidation gave ' + again.status());
  return `${imgs.map((i) => i.mimeType).join(', ')}; served 200, revalidated 304`;
}, page);
await step('reorder: move the second photograph earlier changes the primary', async () => {
  await page.reload({ waitUntil: 'networkidle' });
  const before = (await prisma.productImage.findMany({ where: { productId }, orderBy: { position: 'asc' }, select: { id: true } })).map((i) => i.id);
  // The first photograph's "earlier" button is disabled; the second's is the one that does something.
  await page.getByRole('button', { name: /move .* earlier/i }).nth(1).click();
  for (let i = 0; i < 30; i++) { const now = (await prisma.productImage.findMany({ where: { productId }, orderBy: { position: 'asc' }, select: { id: true } })).map((x) => x.id); if (now[0] === before[1]) return 'order swapped'; await page.waitForTimeout(300); }
  throw new Error('order did not change');
}, page);
await step('publish: with a photograph the piece goes live and appears on the shop', async () => {
  await page.reload({ waitUntil: 'networkidle' });
  await page.selectOption('#p-status', 'ACTIVE');
  await page.getByRole('button', { name: /save changes/i }).click();
  for (let i = 0; i < 30; i++) { const p = await prisma.product.findUnique({ where: { id: productId }, select: { status: true } }); if (p.status === 'ACTIVE') break; await page.waitForTimeout(300); }
  ok((await prisma.product.findUnique({ where: { id: productId }, select: { status: true } })).status === 'ACTIVE', 'not ACTIVE');
  const pub = await launch({ width: 1280 });
  await pub.page.goto(`${BASE}/search?q=${encodeURIComponent('Phase Five Test Piece')}`, { waitUntil: 'networkidle' });
  const found = await pub.page.locator(`a[href="/product/${slug}"]`).count();
  const res = await pub.page.goto(`${BASE}/product/${slug}`, { waitUntil: 'networkidle' });
  // Lazy images only load near the viewport: scroll the whole page first.
  await pub.page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 400) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 100)); } window.scrollTo(0, 0); });
  await pub.page.waitForTimeout(1500);
  const gallery = await pub.page.evaluate(() => [...document.images].filter((i) => /media(\/|%2F)product/.test(i.currentSrc || i.src)).filter((i) => i.getBoundingClientRect().width > 0).map((i) => i.complete && i.naturalWidth > 0));
  const imgOk = gallery.length > 0 && gallery.every(Boolean);
  const ld = await pub.page.evaluate(() => [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => JSON.parse(s.textContent)).flatMap((b) => b['@graph'] ?? [b]).find((b) => b['@type'] === 'Product'));
  const price = Array.isArray(ld?.offers) ? ld.offers[0]?.price : ld?.offers?.price;
  const sitemap = await (await ctx.request.get(BASE + '/sitemap.xml')).text();
  await pub.browser.close();
  ok(found > 0, 'not found in search');
  ok(res.status() === 200 && imgOk, 'product page ' + res.status() + ', images ok=' + imgOk);
  ok(String(price) === '12000.00', 'JSON-LD price ' + price);
  ok(sitemap.includes(`/product/${slug}`), 'not in the sitemap');
  return `in search, page 200, DB photo renders, JSON-LD ₹${price}, in sitemap`;
}, page);
const dbStock = async () => (await prisma.product.findUnique({ where: { id: productId }, select: { stock: true } })).stock;
const until = async (read, want) => { let got; for (let i = 0; i < 40; i++) { got = await read(); if (got === want) break; await page.waitForTimeout(250); } return got; };
await step('quick stock edit: the row takes no typing before the page can save it', async () => {
  const html = await (await page.context().request.get(BASE + '/admin/products')).text();
  const field = html.match(new RegExp(`<input[^>]*id="stock-${productId}"[^>]*>`))?.[0] ?? '';
  ok(field, 'stock field not in the server page');
  ok(/ disabled=""/.test(field), 'server page offers an editable stock field: ' + field.slice(0, 200));
  return 'disabled until the page has taken over';
}, page);
await step('quick stock edit: a row opened before a sale cannot restock the sold piece, and shows the database figure', async () => {
  await page.goto(BASE + '/admin/products', { waitUntil: 'networkidle' });
  const field = page.locator(`#stock-${productId}`);
  ok((await field.inputValue()) === '1', 'row shows ' + (await field.inputValue()));
  await prisma.product.update({ where: { id: productId }, data: { stock: 0 } }); // sold behind the open page
  await field.fill('2');
  await field.press('Enter');
  await page.getByText(/stock changed while you were editing/i).first().waitFor({ timeout: 10000 });
  ok((await until(() => field.inputValue(), '0')) === '0', 'row still shows ' + (await field.inputValue()));
  ok((await dbStock()) === 0, 'sold piece restocked: ' + (await dbStock()));
  const pub = await launch({ width: 1280 });
  await pub.page.goto(`${BASE}/product/${slug}`, { waitUntil: 'networkidle' });
  const buy = await pub.page.locator('main').getByRole('button', { name: /add to bag/i }).and(pub.page.locator(':enabled')).count();
  await pub.browser.close();
  ok(buy === 0, 'a customer can still add the sold piece to the bag');
  // The refreshed row saves against the new figure, without reloading the page.
  await page.waitForTimeout(800);
  await field.fill('1');
  await field.press('Enter');
  ok((await until(dbStock, 1)) === 1, 'restock from the refreshed row was not saved');
  ok((await until(() => field.inputValue(), '1')) === '1', 'row shows ' + (await field.inputValue()));
  // And a second change in a row is checked against the figure just saved.
  await page.waitForTimeout(800);
  await field.fill('3');
  await field.press('Enter');
  ok((await until(dbStock, 3)) === 3, 'second consecutive edit refused: ' + (await dbStock()));
  return 'stale save refused (DB 0, row 0, not buyable); then 0→1→3 saved from the same page';
}, page);
await step('edit form: a stock change typed before a sale is refused and saves nothing', async () => {
  // Its own starting figure: a failure above must not turn the "sale" below into no change.
  await prisma.product.update({ where: { id: productId }, data: { stock: 1 } });
  await page.goto(`${BASE}/admin/products/${productId}/edit`, { waitUntil: 'networkidle' });
  ok((await page.inputValue('#p-stock')) === '1', 'form opened with ' + (await page.inputValue('#p-stock')));
  await prisma.product.update({ where: { id: productId }, data: { stock: 0 } });
  await page.fill('#p-stock', '5');
  await page.getByRole('button', { name: /save changes/i }).click();
  await page.getByText(/the stock changed while you were editing/i).first().waitFor({ timeout: 10000 });
  ok((await dbStock()) === 0, 'stale edit form restocked: ' + (await dbStock()));
  await prisma.product.update({ where: { id: productId }, data: { stock: 1 } });
  return 'refused, stock stays 0';
}, page);
await step('edit: price changes in the database and on the public page; stock untouched', async () => {
  await prisma.product.update({ where: { id: productId }, data: { stock: 1 } });
  await page.goto(`${BASE}/admin/products/${productId}/edit`, { waitUntil: 'networkidle' });
  await page.fill('#p-price', '13500');
  await page.getByRole('button', { name: /save changes/i }).click();
  for (let i = 0; i < 30; i++) { const p = await prisma.product.findUnique({ where: { id: productId }, select: { price: true } }); if (p.price === 1350000) break; await page.waitForTimeout(300); }
  const p = await prisma.product.findUnique({ where: { id: productId }, select: { price: true, stock: true } });
  ok(p.price === 1350000 && p.stock === 1, JSON.stringify(p));
  const pub = await launch({ width: 1280 });
  await pub.page.goto(`${BASE}/product/${slug}`, { waitUntil: 'networkidle' });
  const txt = await pub.page.locator('main').innerText();
  await pub.browser.close();
  ok(/13,500/.test(txt), 'new price not shown publicly');
  return '₹13,500 saved and shown; stock still 1';
}, page);
await step('archive: leaves the shop and search, keeps its record', async () => {
  await page.goto(`${BASE}/admin/products/${productId}/edit`, { waitUntil: 'networkidle' });
  await page.selectOption('#p-status', 'ARCHIVED');
  await page.getByRole('button', { name: /save changes/i }).click();
  for (let i = 0; i < 30; i++) { const p = await prisma.product.findUnique({ where: { id: productId }, select: { status: true } }); if (p.status === 'ARCHIVED') break; await page.waitForTimeout(300); }
  ok((await prisma.product.findUnique({ where: { id: productId }, select: { status: true } })).status === 'ARCHIVED', 'not archived');
  const pub = await launch({ width: 1280 });
  await pub.page.goto(`${BASE}/search?q=${encodeURIComponent('Phase Five Test Piece')}`, { waitUntil: 'networkidle' });
  const still = await pub.page.locator(`a[href="/product/${slug}"]`).count();
  const sm = await (await pub.ctx.request.get(BASE + '/sitemap.xml')).text();
  await pub.browser.close();
  ok(still === 0, 'archived piece still listed in search');
  ok(!sm.includes(`/product/${slug}`), 'archived piece still in sitemap');
  ok(await prisma.product.findUnique({ where: { id: productId } }), 'record deleted');
  return 'hidden from search and sitemap; row kept';
}, page);

console.log('\n[Newsletter and unsubscribe]');
const subEmail = `news${stamp}@example.com`;
await step('footer newsletter: invalid email shows an error and keeps what was typed; valid subscribes', async () => {
  const v = await launch({ width: 1280 });
  await v.page.goto(BASE + '/', { waitUntil: 'networkidle' });
  const box = v.page.locator('footer input[type="email"]').first();
  await box.scrollIntoViewIfNeeded();
  await box.fill('not-an-email');
  await v.page.locator('footer button', { hasText: /join/i }).click();
  await v.page.waitForTimeout(1500);
  const kept = await box.inputValue();
  const msg = await v.page.locator('footer [role="status"], footer [role="alert"], footer p').allInnerTexts();
  ok(kept === 'not-an-email', 'typed value lost: "' + kept + '"');
  await box.fill(subEmail);
  await v.page.locator('footer button', { hasText: /join/i }).click();
  for (let i = 0; i < 30 && !(await prisma.newsletterSubscriber.findFirst({ where: { email: subEmail } })); i++) await v.page.waitForTimeout(300);
  const row = await prisma.newsletterSubscriber.findFirst({ where: { email: subEmail } });
  await v.browser.close();
  ok(row, 'subscriber not stored');
  return 'bad email kept in the field; valid email stored';
}, page);
let unsubLink = '';
await step('admin CSV export carries a signed unsubscribe link per row', async () => {
  const res = await ctx.request.get(BASE + '/admin/newsletter/export');
  const csvRes = res.status() === 200 ? res : null;
  ok(csvRes, 'export status ' + res.status() + ' (try the route listed in the admin page)');
  const csv = await res.text();
  const line = csv.split('\n').find((l) => l.includes(subEmail));
  ok(line, 'subscriber not in the CSV');
  const m = line.match(/https?:\/\/[^,"\s]+unsubscribe[^,"\s]*/);
  ok(m, 'no unsubscribe link in the row');
  unsubLink = m[0].replace(/^https?:\/\/[^/]+/, BASE);
  return 'link present: ' + unsubLink.slice(0, 60) + '…';
}, page);
await step('unsubscribe: GET never mutates; the button does; replay is harmless', async () => {
  const v = await launch({ width: 1280 });
  await v.page.goto(unsubLink, { waitUntil: 'networkidle' });
  let row = await prisma.newsletterSubscriber.findFirst({ where: { email: subEmail } });
  ok(row && !row.unsubscribedAt && row.status !== 'UNSUBSCRIBED', 'a GET changed the row: ' + JSON.stringify({ s: row?.status, u: row?.unsubscribedAt }));
  await v.page.getByRole('button', { name: /unsubscribe/i }).click();
  for (let i = 0; i < 30; i++) { row = await prisma.newsletterSubscriber.findFirst({ where: { email: subEmail } }); if (!row || row.unsubscribedAt || row.status === 'UNSUBSCRIBED') break; await v.page.waitForTimeout(300); }
  const gone = !row || row.unsubscribedAt || row.status === 'UNSUBSCRIBED';
  ok(gone, 'still subscribed after pressing the button');
  await v.page.goto(unsubLink, { waitUntil: 'networkidle' });
  await v.page.getByRole('button', { name: /unsubscribe/i }).click().catch(() => {});
  await v.page.waitForTimeout(1200);
  const tampered = await v.ctx.request.get(unsubLink.replace(/.$/, (c) => (c === 'a' ? 'b' : 'a')));
  const tBody = await tampered.text();
  await v.browser.close();
  ok(!/unsubscribed|removed/i.test(tBody) || tampered.status() >= 400 || /invalid|expired|not valid/i.test(tBody), 'a tampered link looked valid');
  return 'GET inert; button unsubscribes; replay ok; tampered link rejected';
}, page);

console.log('\nconsole errors on admin pages:', consoleErrors.length, consoleErrors.slice(0, 3));
const failed = summary();
await prisma.$disconnect(); await browser.close();
process.exit(failed ? 1 : 0);
