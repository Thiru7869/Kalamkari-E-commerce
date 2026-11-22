import { BASE, launch, prisma, sessions, step, ok, summary } from '../harness.mjs';
const { browser, page } = await launch({ width: 390, height: 844, touch: true });   // forms on a phone

console.log('\n[Contact]');
await step('contact: bad email shows an error and keeps name, subject and message', async () => {
  await page.goto(BASE + '/contact', { waitUntil: 'networkidle' });
  await page.fill('#e-name', 'Form Tester'); await page.fill('#e-subject', 'A question about care'); await page.fill('#e-email', 'not-an-email');
  await page.fill('#e-message', 'A message long enough to be worth keeping when the email address is wrong.');
  await page.getByRole('button', { name: /send message/i }).click();
  await page.waitForTimeout(1800);
  const err = await page.locator('#e-email-error').innerText().catch(() => '');
  const v = await page.evaluate(() => ({ n: document.querySelector('#e-name')?.value, m: document.querySelector('#e-message')?.value, s: document.querySelector('#e-subject')?.value }));
  ok(err, 'no email error');
  ok(v.n === 'Form Tester' && v.s === 'A question about care' && v.m.startsWith('A message long enough'), 'values lost: ' + JSON.stringify(v));
  return `error "${err}"; name and message kept`;
}, page);
await step('contact: corrected email sends, shows the success view, and stores one enquiry', async () => {
  const before = await prisma.enquiry.count();
  await page.fill('#e-email', 'formtester@example.com');
  await page.getByRole('button', { name: /send message/i }).click();
  for (let i = 0; i < 30 && (await prisma.enquiry.count()) === before; i++) await page.waitForTimeout(300);
  const after = await prisma.enquiry.count();
  ok(after === before + 1, `enquiries ${before} -> ${after}`);
  await page.waitForTimeout(800);
  ok(await page.locator('form').filter({ has: page.locator('#e-message') }).count() === 0, 'form still shown after success');
  return 'success view shown; 1 enquiry stored';
}, page);

console.log('\n[Commission]');
await step('commission: budget max below min errors server-side and keeps the long brief', async () => {
  await page.goto(BASE + '/custom', { waitUntil: 'networkidle' });
  const brief = 'I would like a Tree of Life panel, about one metre wide, in madder red and indigo, for a south-facing wall. '.repeat(3);
  await page.fill('#c-name', 'Form Tester'); await page.fill('#c-email', 'formtester@example.com');
  await page.fill('#c-brief', brief);
  await page.fill('#c-budget-min', '40000'); await page.fill('#c-budget-max', '10000');
  await page.getByRole('button', { name: /send|submit|request/i }).last().click();
  await page.waitForTimeout(2000);
  const kept = await page.inputValue('#c-brief').catch(() => '<gone>');
  const err = await page.locator('#c-budget-error').innerText().catch(() => '');
  ok(kept === brief, `brief lost (${kept.length} of ${brief.length} chars)`);
  ok(err, 'no budget error shown');
  return `error "${err.slice(0, 60)}"; ${brief.length}-char brief kept`;
}, page);

console.log('\n[Review]');
const buyer = sessions.customer;
const delivered = await prisma.order.findFirst({ where: { userId: buyer.id, status: 'DELIVERED' }, include: { items: true }, orderBy: { placedAt: 'desc' } });
const prod = delivered && await prisma.product.findFirst({ where: { id: delivered.items[0].productId }, select: { id: true, slug: true } });
const rv = await launch({ width: 390, height: 844, touch: true, token: buyer.token });
await step('review (eligible buyer): a too-short review errors and keeps the title and body', async () => {
  ok(prod, 'no delivered order to review');
  await prisma.review.deleteMany({ where: { productId: prod.id, userId: buyer.id } });
  await rv.page.goto(`${BASE}/product/${prod.slug}#reviews`, { waitUntil: 'networkidle' });
  await rv.page.getByRole('button', { name: /write a review|review this/i }).first().click();
  await rv.page.fill('#review-title', 'Lovely line work');
  await rv.page.fill('#review-body', 'ok');
  await rv.page.getByRole('button', { name: /submit|post|send|publish/i }).last().click();
  await rv.page.waitForTimeout(2000);
  const t = await rv.page.inputValue('#review-title').catch(() => '<gone>');
  const b = await rv.page.inputValue('#review-body').catch(() => '<gone>');
  const err = await rv.page.locator('#review-body-error').innerText().catch(() => '');
  ok(t === 'Lovely line work' && b === 'ok', `lost: "${t}" / "${b}"`);
  ok(err, 'no body error');
  return `error "${err.slice(0, 50)}"; title and body kept`;
}, rv.page);
await step('review: a proper review is stored and the form is replaced by the confirmation', async () => {
  await rv.page.fill('#review-body', 'The drawing is steady and the madder red has real depth. Arrived well packed.');
  await rv.page.getByRole('button', { name: /submit|post|send|publish/i }).last().click();
  for (let i = 0; i < 30 && !(await prisma.review.findFirst({ where: { productId: prod.id, userId: buyer.id } })); i++) await rv.page.waitForTimeout(300);
  ok(await prisma.review.findFirst({ where: { productId: prod.id, userId: buyer.id } }), 'review not stored');
  ok(await rv.page.locator('[role="status"]').count() > 0, 'no confirmation shown');
  return 'stored; confirmation shown';
}, rv.page);
const failed = summary();
await prisma.$disconnect(); await browser.close(); await rv.browser.close();
process.exit(failed ? 1 : 0);
