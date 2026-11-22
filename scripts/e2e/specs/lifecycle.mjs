import { BASE, launch, prisma, sessions, step, ok, summary } from '../harness.mjs';

const buyer = sessions.customer;
const cust = await launch({ width: 390, height: 844, token: buyer.token, touch: true });   // the customer, on a phone
const adm = await launch({ width: 1280, token: sessions.admin.token });                     // the admin, on a desktop
await prisma.cartItem.deleteMany();
const piece = await prisma.product.findFirst({ where: { status: 'ACTIVE', stock: { gte: 2 } }, orderBy: { stock: 'desc' }, select: { id: true, slug: true, name: true } });
let number = '';
const stock = async () => (await prisma.product.findUnique({ where: { id: piece.id }, select: { stock: true } })).stock;
const orderRow = () => prisma.order.findUnique({ where: { number }, include: { refunds: true, returns: true } });
const stockStart = await stock();

console.log('\n[Customer on a phone: place the order]');
await step('mobile (390px): add to bag, checkout, place COD order; no horizontal scroll', async () => {
  const p = cust.page;
  await p.goto(`${BASE}/product/${piece.slug}`, { waitUntil: 'networkidle' });
  await p.getByRole('button', { name: /add to bag/i }).first().click();
  for (let i = 0; i < 40 && !(await prisma.cartItem.findFirst({ where: { productId: piece.id } })); i++) await p.waitForTimeout(250);
  await p.goto(BASE + '/checkout', { waitUntil: 'networkidle' });
  const overflow = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok(overflow === 0, 'checkout scrolls sideways by ' + overflow + 'px');
  await p.fill('#co-name', 'Test Buyer'); await p.fill('#co-phone', '9876501234'); await p.fill('#co-line1', '4 Temple Street');
  await p.fill('#co-city', 'Srikalahasti'); await p.fill('#co-postal', '517644'); await p.selectOption('#co-state', 'Andhra Pradesh');
  await p.getByRole('button', { name: /place order/i }).click();
  await p.waitForURL(/confirmation/, { timeout: 25000 });
  number = p.url().split('/').pop();
  const o = await orderRow();
  ok(o.status === 'CONFIRMED' && o.userId === buyer.id, `${o.status}`);
  return `${number} CONFIRMED, stock ${stockStart} -> ${await stock()}`;
}, cust.page);

console.log('\n[Admin moves it through packing, dispatch and delivery]');
const setStatus = async (to, extra) => {
  const p = adm.page;
  await p.goto(`${BASE}/admin/orders/${number}`, { waitUntil: 'networkidle' });
  if (extra) { await p.fill('#admin-courier', extra.courier); await p.fill('#admin-tracking', extra.tracking); await p.getByRole('button', { name: /save (courier|shipping)|save tracking/i }).first().click().catch(async () => { await p.locator('button', { hasText: /save/i }).nth(1).click(); }); await p.waitForTimeout(1500); }
  await p.selectOption('#admin-status', to);
  await p.getByRole('button', { name: /save status/i }).click();
  for (let i = 0; i < 40; i++) { if ((await orderRow()).status === to) return; await p.waitForTimeout(300); }
  throw new Error(`status never became ${to}: ${(await orderRow()).status}`);
};
await step('admin: CONFIRMED -> PACKED', async () => { await setStatus('PACKED'); return 'PACKED'; }, adm.page);
await step('admin: PACKED -> SHIPPED with courier and tracking', async () => {
  await setStatus('SHIPPED', { courier: 'India Post', tracking: 'EE123456789IN' });
  const o = await orderRow();
  ok(o.courier === 'India Post' && o.trackingNumber === 'EE123456789IN', `courier ${o.courier} / tracking ${o.trackingNumber}`);
  return `SHIPPED, ${o.courier} ${o.trackingNumber}`;
}, adm.page);
await step('guest tracking: number + email by POST, redirected to ?number= only (no email in the URL)', async () => {
  const g = await launch({ width: 390, height: 844, touch: true });
  await g.page.goto(BASE + '/orders/track', { waitUntil: 'networkidle' });
  await g.page.fill('input[name="number"]', number);
  await g.page.fill('input[name="email"]', buyer.email);
  await g.page.getByRole('button', { name: /track|find|look/i }).first().click();
  await g.page.waitForURL(/number=/, { timeout: 15000 });
  const url = g.page.url();
  const txt = await g.page.locator('main').innerText();
  await g.browser.close();
  ok(!url.includes('@') && !url.includes('email='), 'email leaked into the URL: ' + url);
  ok(/EE123456789IN|India Post|shipped/i.test(txt), 'tracking not shown');
  return 'URL ' + url.replace(BASE, '') + '; courier and tracking shown';
}, cust.page);
await step('guest tracking: a wrong email reveals nothing', async () => {
  const g = await launch({ width: 390, height: 844, touch: true });
  await g.page.goto(BASE + '/orders/track', { waitUntil: 'networkidle' });
  await g.page.fill('input[name="number"]', number);
  await g.page.fill('input[name="email"]', 'someone.else@example.com');
  await g.page.getByRole('button', { name: /track|find|look/i }).first().click();
  await g.page.waitForTimeout(2500);
  const txt = await g.page.locator('main').innerText();
  const url = g.page.url();
  await g.browser.close();
  ok(!/EE123456789IN|4 Temple Street/.test(txt) && !url.includes('number='), 'a wrong email got a result');
  return 'no order shown';
}, cust.page);
await step('admin: SHIPPED -> DELIVERED sets deliveredAt', async () => {
  await setStatus('DELIVERED');
  const o = await orderRow();
  ok(o.deliveredAt, 'deliveredAt not set');
  return 'DELIVERED at ' + o.deliveredAt.toISOString();
}, adm.page);

console.log('\n[Return: customer asks, admin processes]');
await step('customer (phone): return form keeps what was typed when the server says no', async () => {
  const p = cust.page;
  await p.goto(BASE + '/account', { waitUntil: 'networkidle' });
  await p.getByRole('button', { name: /something is wrong with this order/i }).first().click();
  const box = p.locator(`#return-reason-${number}`);
  await box.fill('x');
  await p.getByRole('button', { name: /send to the store/i }).click();
  await p.waitForTimeout(2000);
  const kept = await box.inputValue().catch(() => '<form gone>');
  const rows = await prisma.returnRequest.count({ where: { orderId: (await orderRow()).id } });
  if (rows === 1) return 'one-character reason was accepted by the server (no minimum length): request created';
  ok(kept === 'x', 'typed reason lost: "' + kept + '"');
  return 'refused; reason kept in the box';
}, cust.page);
await step('customer: a proper return request is created, one open request only', async () => {
  const p = cust.page;
  const o = await orderRow();
  if (o.returns.length === 0) {
    await p.fill(`#return-reason-${number}`, 'The border arrived torn along one edge; photographs can be sent on request.');
    await p.getByRole('button', { name: /send to the store/i }).click();
    for (let i = 0; i < 40 && (await orderRow()).returns.length === 0; i++) await p.waitForTimeout(300);
  }
  const after = await orderRow();
  ok(after.returns.length === 1 && after.returns[0].status === 'REQUESTED', JSON.stringify(after.returns.map((r) => r.status)));
  await p.reload({ waitUntil: 'networkidle' });
  const again = await p.getByRole('button', { name: /something is wrong with this order/i }).count();
  ok(again === 0, 'a second return form is offered while one is open');
  return 'REQUESTED; no second form offered';
}, cust.page);
await step('admin: return queue shows it; approve, then mark received and return the piece to stock once', async () => {
  const p = adm.page;
  const before = await stock();
  await p.goto(BASE + '/admin/returns', { waitUntil: 'networkidle' });
  ok((await p.locator('main').innerText()).includes(number), 'not in the queue');
  await p.locator(`main a[href*="/admin/returns/"], main a:has-text("${number}")`).first().click();
  await p.waitForLoadState('networkidle');
  await p.getByRole('button', { name: /^approve$/i }).click();
  for (let i = 0; i < 40 && (await orderRow()).returns[0].status !== 'APPROVED'; i++) await p.waitForTimeout(300);
  ok((await orderRow()).returns[0].status === 'APPROVED', 'not approved');
  await p.reload({ waitUntil: 'networkidle' });
  const cb = p.getByRole('checkbox');
  if (await cb.count()) await cb.first().check();
  await p.getByRole('button', { name: /mark as received/i }).click();
  for (let i = 0; i < 40 && (await orderRow()).returns[0].status !== 'RECEIVED'; i++) await p.waitForTimeout(300);
  const after = await stock();
  ok((await orderRow()).returns[0].status === 'RECEIVED', 'not received');
  ok(after === before + 1, `stock ${before} -> ${after} (want +1)`);
  return `RECEIVED; stock ${before} -> ${after}`;
}, adm.page);

console.log('\n[Refund]');
const openOrder = async () => { await adm.page.goto(`${BASE}/admin/orders/${number}`, { waitUntil: 'networkidle' }); };
await step('refund of MORE than was paid is refused, nothing recorded', async () => {
  await openOrder();
  await adm.page.fill('#refund-amount', '999999');
  await adm.page.fill('#refund-reason', 'Damaged on arrival');
  await adm.page.fill('#refund-reference', 'UPI-TEST-12345');
  await adm.page.getByRole('button', { name: /record manual refund/i }).click();
  await adm.page.waitForTimeout(2500);
  const n = (await orderRow()).refunds.length;
  const msg = (await adm.page.locator('[data-sonner-toast]').allInnerTexts()).join(' | ');
  ok(n === 0, n + ' refund row(s) recorded for an impossible amount');
  ok(/more than|exceed|remaining/i.test(msg), 'no explanation shown: "' + msg + '"');
  return 'refused: ' + msg.replace(/\s+/g, ' ').slice(0, 80);
}, adm.page);
await step('refund with no reference cannot be submitted', async () => {
  await openOrder();
  await adm.page.fill('#refund-amount', '100');
  await adm.page.fill('#refund-reason', 'Damaged on arrival');
  ok(await adm.page.getByRole('button', { name: /record manual refund/i }).isDisabled(), 'button enabled without a reference');
  return 'button disabled until a reference is entered';
}, adm.page);
await step('full manual refund: MANUAL row for the exact total, order becomes REFUNDED', async () => {
  const o0 = await orderRow();
  await openOrder();
  await adm.page.fill('#refund-amount', String(Math.round(o0.total / 100)));
  await adm.page.fill('#refund-reason', 'Damaged on arrival');
  await adm.page.fill('#refund-reference', 'UPI-TEST-12345');
  await adm.page.getByRole('button', { name: /record manual refund/i }).click();
  for (let i = 0; i < 40 && (await orderRow()).refunds.length === 0; i++) await adm.page.waitForTimeout(300);
  const o = await orderRow();
  ok(o.refunds.length === 1 && o.refunds[0].status === 'MANUAL' && o.refunds[0].amount === o0.total, JSON.stringify(o.refunds.map((r) => [r.status, r.amount])));
  ok(o.paymentStatus === 'REFUNDED', 'payment status ' + o.paymentStatus);
  return `MANUAL ${o.refunds[0].amount} paise = total; order ${o.paymentStatus}`;
}, adm.page);
await step('a second refund on a fully refunded order is not possible', async () => {
  await openOrder();
  ok((await adm.page.locator('#refund-reference').count()) === 0, 'the panel still offers another refund');
  ok((await orderRow()).refunds.length === 1, 'extra refund rows');
  return 'panel no longer offers a refund';
}, adm.page);
await step('customer (phone): tracking page shows Refunded and the page does not scroll sideways', async () => {
  await cust.page.goto(`${BASE}/orders/track?number=${number}`, { waitUntil: 'networkidle' });
  const txt = await cust.page.locator('main').innerText();
  const overflow = await cust.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ok(/refunded/i.test(txt), 'refund state not shown');
  ok(overflow === 0, 'overflow ' + overflow);
  return 'Refunded shown';
}, cust.page);

const failed = summary();
await prisma.$disconnect(); await cust.browser.close(); await adm.browser.close();
process.exit(failed ? 1 : 0);
