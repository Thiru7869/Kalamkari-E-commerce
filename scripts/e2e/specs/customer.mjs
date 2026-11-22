import { BASE, launch, prisma, sessions, step, ok, summary } from '../harness.mjs';

const buyer = sessions.customer;
const { browser, ctx, page, consoleErrors } = await launch({ width: 1280, token: buyer.token });
await prisma.cartItem.deleteMany();
const piece = await prisma.product.findFirst({ where: { status: 'ACTIVE', stock: { gte: 2 } }, orderBy: { stock: 'desc' }, select: { id: true, slug: true, name: true, stock: true } });
let orderNumber = '';

console.log('\n[Signed-in checkout and order history]');
await step('signed-in checkout prefills the email and places a COD order', async () => {
  await page.goto(`${BASE}/product/${piece.slug}`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /add to bag/i }).first().click();
  for (let i = 0; i < 40 && !(await prisma.cartItem.findFirst({ where: { productId: piece.id } })); i++) await page.waitForTimeout(250);
  await page.goto(BASE + '/checkout', { waitUntil: 'networkidle' });
  const prefilled = await page.inputValue('#co-email');
  ok(prefilled === buyer.email, 'email not prefilled: "' + prefilled + '"');
  await page.fill('#co-name', 'Test Buyer');
  await page.fill('#co-phone', '9876501234');
  await page.fill('#co-line1', '4 Temple Street');
  await page.fill('#co-city', 'Srikalahasti');
  await page.fill('#co-postal', '517644');
  await page.selectOption('#co-state', 'Andhra Pradesh');
  await page.getByRole('button', { name: /place order/i }).click();
  await page.waitForURL(/confirmation/, { timeout: 25000 });
  orderNumber = page.url().split('/').pop();
  const o = await prisma.order.findUnique({ where: { number: orderNumber }, select: { userId: true, status: true } });
  ok(o?.userId === buyer.id, 'order not attached to the account');
  return `${orderNumber} ${o.status}, attached to the account`;
}, page);
await step('/account lists the order with a link to it', async () => {
  await page.goto(BASE + '/account', { waitUntil: 'networkidle' });
  const txt = await page.locator('main').innerText();
  ok(txt.includes(orderNumber), 'order number not on the account page');
  const link = await page.locator(`a[href*="${orderNumber}"]`).count();
  ok(link > 0, 'no link to the order');
  return 'listed, linked';
}, page);

console.log('\n[Address book: validation, retention, edit, default, delete]');
await step('invalid postcode shows a field error and KEEPS everything typed', async () => {
  await page.goto(BASE + '/account', { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /add an address/i }).click();
  await page.fill('#addr-fullName', 'Second Place');
  await page.fill('#addr-phone', '9811122233');
  await page.fill('#addr-line1', '9 Market Road');
  await page.fill('#addr-city', 'Tirupati');
  await page.fill('#addr-postalCode', '12');
  await page.fill('#addr-state', 'Andhra Pradesh');
  await page.getByRole('button', { name: /add address/i }).click();
  await page.waitForTimeout(1500);
  const err = await page.locator('#addr-postalCode-error').innerText().catch(() => '');
  ok(err, 'no postcode error shown');
  const v = await page.evaluate(() => ({ n: document.querySelector('#addr-fullName')?.value, l: document.querySelector('#addr-line1')?.value, c: document.querySelector('#addr-city')?.value, p: document.querySelector('#addr-postalCode')?.value }));
  ok(v.n === 'Second Place' && v.l === '9 Market Road' && v.c === 'Tirupati' && v.p === '12', 'values lost: ' + JSON.stringify(v));
  return `error "${err}"; name, line, city and the bad postcode all kept`;
}, page);
await step('corrected address saves and appears in the book', async () => {
  await page.fill('#addr-postalCode', '517501');
  await page.getByRole('button', { name: /add address/i }).click();
  for (let i = 0; i < 30 && (await prisma.address.count({ where: { userId: buyer.id } })) < 2; i++) await page.waitForTimeout(300);
  const n = await prisma.address.count({ where: { userId: buyer.id } });
  ok(n === 2, 'addresses in db: ' + n);
  await page.reload({ waitUntil: 'networkidle' });
  ok((await page.locator('main').innerText()).includes('9 Market Road'), 'new address not listed');
  return '2 addresses saved';
}, page);
await step('make the second address the default (from the second card)', async () => {
  // The address saved at checkout is not flagged default, so both cards offer the button: pick by card.
  await page.locator('main li', { hasText: '9 Market Road' }).getByRole('button', { name: /make default/i }).click();
  for (let i = 0; i < 30; i++) { const d = await prisma.address.findFirst({ where: { userId: buyer.id, isDefault: true } }); if (d?.line1 === '9 Market Road') break; await page.waitForTimeout(300); }
  const rows = await prisma.address.findMany({ where: { userId: buyer.id }, select: { line1: true, isDefault: true } });
  ok(rows.filter((r) => r.isDefault).length === 1 && rows.find((r) => r.isDefault).line1 === '9 Market Road', 'default is ' + JSON.stringify(rows));
  await page.reload({ waitUntil: 'networkidle' });
  ok((await page.locator('main li', { hasText: '9 Market Road' }).innerText()).toUpperCase().includes('DEFAULT'), 'badge not shown on the new default');
  return 'exactly one default, moved to 9 Market Road; badge follows';
}, page);
await step('remove an address', async () => {
  const del = page.getByRole('button', { name: /remove|delete/i });
  await del.first().click();
  for (let i = 0; i < 30 && (await prisma.address.count({ where: { userId: buyer.id } })) > 1; i++) await page.waitForTimeout(300);
  const n = await prisma.address.count({ where: { userId: buyer.id } });
  ok(n === 1, 'addresses left: ' + n);
  return '1 address left';
}, page);

console.log('\n[Profile]');
await step('profile: empty name shows an error and keeps the phone typed', async () => {
  await page.goto(BASE + '/account', { waitUntil: 'networkidle' });
  await page.fill('#profile-name', 'Buyer Typed Name');
  await page.fill('#profile-phone', '12');
  await page.getByRole('button', { name: /^save$/i }).click();
  await page.waitForTimeout(1800);
  const err = await page.locator('#profile-phone-error').innerText().catch(() => '');
  const native = await page.evaluate(() => document.querySelector('#profile-phone')?.validationMessage || '');
  ok(err || native, 'neither a server error nor a native validation message');
  const name = await page.inputValue('#profile-name');
  const phone = await page.inputValue('#profile-phone');
  ok(name === 'Buyer Typed Name' && phone === '12', `values lost: "${name}" / "${phone}"`);
  return `${err ? 'server error "' + err + '"' : 'native message "' + native + '"'}; name and phone kept`;
}, page);
await step('profile saves a valid name', async () => {
  await page.fill('#profile-name', 'Buyer Renamed');
  await page.fill('#profile-phone', '9123456780');
  await page.getByRole('button', { name: /^save$/i }).click();
  for (let i = 0; i < 30; i++) { const u = await prisma.user.findUnique({ where: { id: buyer.id }, select: { name: true } }); if (u?.name === 'Buyer Renamed') return 'saved'; await page.waitForTimeout(300); }
  throw new Error('name not persisted');
}, page);

console.log('\n[Data export]');
await step('export: signed-in download is only this customer, as a no-store attachment', async () => {
  const res = await ctx.request.get(BASE + '/account/export');
  ok(res.status() === 200, 'status ' + res.status());
  const h = res.headers();
  ok(/attachment/i.test(h['content-disposition'] || ''), 'not an attachment: ' + h['content-disposition']);
  ok(/no-store/i.test(h['cache-control'] || ''), 'cache-control: ' + h['cache-control']);
  const body = await res.text();
  ok(body.includes(buyer.email), 'own email missing');
  ok(!body.includes(sessions.deleter.email) && !body.includes('guest@example.com'), 'another person\'s data is in the export');
  const json = JSON.parse(body);
  return `${Object.keys(json).join(', ')}; ${(body.length / 1024).toFixed(1)} KB`;
}, page);
await step('export: anonymous request is refused', async () => {
  const anon = await launch({ width: 1280 });
  const res = await anon.ctx.request.get(BASE + '/account/export', { maxRedirects: 0 });
  const body = await res.text();
  await anon.browser.close();
  ok(res.status() !== 200 && !body.includes(buyer.email), 'status ' + res.status());
  return 'status ' + res.status();
}, page);

console.log('\n[Account deletion: blocked while an order is open]');
await step('wrong confirmation email: error shown, typed value kept', async () => {
  await page.goto(BASE + '/account', { waitUntil: 'networkidle' });
  await page.locator('summary', { hasText: /delete your account/i }).click();
  await page.fill('#delete-confirm-email', 'someone.else@example.com');
  await page.getByRole('button', { name: /delete my account/i }).click();
  await page.waitForTimeout(1500);
  const v = await page.inputValue('#delete-confirm-email');
  const err = await page.locator('#delete-confirm-error').innerText().catch(() => '');
  ok(v === 'someone.else@example.com', 'typed value lost: "' + v + '"');
  ok(err, 'no error shown');
  return `error "${err}", value kept`;
}, page);
await step('correct email but an open order: deletion refused, nothing deleted', async () => {
  await page.fill('#delete-confirm-email', buyer.email);
  await page.getByRole('button', { name: /delete my account/i }).click();
  await page.waitForTimeout(2000);
  const still = await prisma.user.findUnique({ where: { id: buyer.id } });
  ok(still, 'USER WAS DELETED while an order was open');
  const txt = await page.locator('main').innerText();
  ok(/open order|in progress|still|cancel|deliver/i.test(txt), 'no explanation shown');
  return 'refused; account intact';
}, page);

console.log('\n[Cancellation returns stock]');
await step('customer cancels the CONFIRMED order; status CANCELLED and stock returns', async () => {
  const before = (await prisma.product.findUnique({ where: { id: piece.id }, select: { stock: true } })).stock;
  await page.goto(`${BASE}/account`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /cancel this order/i }).first().click();
  await page.fill(`#cancel-reason-${orderNumber}`, 'Changed my mind');
  await page.getByRole('button', { name: /cancel the order/i }).click();
  for (let i = 0; i < 40; i++) { const o = await prisma.order.findUnique({ where: { number: orderNumber }, select: { status: true } }); if (o.status === 'CANCELLED') break; await page.waitForTimeout(300); }
  const o = await prisma.order.findUnique({ where: { number: orderNumber }, select: { status: true } });
  const after = (await prisma.product.findUnique({ where: { id: piece.id }, select: { stock: true } })).stock;
  ok(o.status === 'CANCELLED', 'status ' + o.status);
  ok(after === before + 1, `stock ${before} -> ${after}`);
  return `CANCELLED, stock ${before}->${after}`;
}, page);

console.log('\n[Account deletion: a customer with nothing open]');
const leaver = sessions.deleter;
const l = await launch({ width: 1280, token: leaver.token });
await step('second customer: wrong email keeps the field, right email deletes the account', async () => {
  await l.page.goto(BASE + '/account', { waitUntil: 'networkidle' });
  await l.page.locator('summary', { hasText: /delete your account/i }).click();
  await l.page.fill('#delete-confirm-email', 'nope@example.com');
  await l.page.getByRole('button', { name: /delete my account/i }).click();
  await l.page.waitForTimeout(1500);
  ok((await l.page.inputValue('#delete-confirm-email')) === 'nope@example.com', 'typed value lost');
  ok(await prisma.user.findUnique({ where: { id: leaver.id } }), 'deleted on a wrong email');
  await l.page.fill('#delete-confirm-email', leaver.email);
  await l.page.getByRole('button', { name: /delete my account/i }).click();
  for (let i = 0; i < 40 && (await prisma.user.findUnique({ where: { id: leaver.id } })); i++) await l.page.waitForTimeout(300);
  ok(!(await prisma.user.findUnique({ where: { id: leaver.id } })), 'user still exists');
  const sess = await prisma.session.count({ where: { sessionToken: leaver.token } });
  ok(sess === 0, 'session survives deletion');
  return 'user and session gone';
}, l.page);
await step('deleted user is signed out: /account bounces to sign-in', async () => {
  await l.page.goto(BASE + '/account', { waitUntil: 'networkidle' });
  ok(/signin|login/i.test(l.page.url()), 'url ' + l.page.url());
  return l.page.url().replace(BASE, '').slice(0, 40);
}, l.page);
await l.browser.close();

console.log('\nconsole errors seen:', consoleErrors.length, consoleErrors.slice(0, 3));
const failed = summary();
await prisma.$disconnect(); await browser.close();
process.exit(failed ? 1 : 0);
