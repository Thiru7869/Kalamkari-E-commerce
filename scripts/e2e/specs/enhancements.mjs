/**
 * The interactive additions: each must do its job with real data, leave the
 * database right, and fetch nothing from another site.
 */
import { join } from 'node:path';
import { BASE, OUT, launch, prisma, sessions, step, ok, summary } from '../harness.mjs';

const buyer = sessions.customer;
const outside = new Set();
const errors = [];
async function open(options) {
  const c = await launch(options);
  c.page.on('request', (r) => {
    const url = new URL(r.url());
    if (url.protocol.startsWith('http') && url.origin !== BASE) outside.add(url.origin);
  });
  c.page.on('pageerror', (e) => errors.push(`${c.page.url().replace(BASE, '')} ${e.message.slice(0, 160)}`));
  return c;
}
const phone = await open({ width: 390, height: 844, touch: true, token: buyer.token });
const desk = await open({ width: 1366, height: 800, token: buyer.token });
const admin = await open({ width: 1366, height: 800, token: sessions.admin.token });
const shot = (page, name) => page.screenshot({ path: join(OUT, `enh-${name}.png`) });
const wide = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const until = async (page, read, want) => {
  let got;
  for (let i = 0; i < 50; i++) {
    got = await read();
    if (got === want) break;
    await page.waitForTimeout(250);
  }
  return got;
};

await prisma.cartItem.deleteMany();
const pieces = await prisma.product.findMany({ where: { status: 'ACTIVE', stock: { gte: 1 } }, orderBy: { stock: 'desc' }, take: 2, select: { id: true, slug: true, name: true } });
const stockOf = async (id) => (await prisma.product.findUnique({ where: { id }, select: { stock: true } })).stock;
const statusOf = async (number) => (await prisma.order.findUnique({ where: { number }, select: { status: true } })).status;
const money = (paise) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(paise / 100);

async function placeOrder(page, piece, withPeek) {
  await page.goto(`${BASE}/product/${piece.slug}`, { waitUntil: 'networkidle' });
  await page.getByRole('button', { name: /add to bag/i }).first().click();
  for (let i = 0; i < 40 && !(await prisma.cartItem.findFirst({ where: { productId: piece.id } })); i++) await page.waitForTimeout(250);
  await page.goto(`${BASE}/checkout`, { waitUntil: 'networkidle' });
  await page.fill('#co-name', 'Test Buyer');
  await page.fill('#co-phone', '9876501234');
  await page.fill('#co-line1', '4 Temple Street');
  await page.fill('#co-city', 'Srikalahasti');
  await page.fill('#co-postal', '517644');
  await page.selectOption('#co-state', 'Andhra Pradesh');
  if (withPeek) await withPeek();
  await page.getByRole('button', { name: /place order/i }).click();
  await page.waitForURL(/confirmation/, { timeout: 25000 });
  return page.url().split('/').pop();
}

let first = '';
await step('checkout on a phone: the review sheet shows the order, closes, and the form is kept', async () => {
  const p = phone.page;
  first = await placeOrder(p, pieces[0], async () => {
    const trigger = p.getByRole('button', { name: /check your order again/i });
    await trigger.scrollIntoViewIfNeeded();
    await trigger.tap();
    const sheet = p.getByRole('dialog');
    await sheet.waitFor();
    await p.waitForTimeout(900);
    await shot(p, 'checkout-sheet');
    await sheet.getByRole('button', { name: /see the pieces/i }).click();
    await p.waitForTimeout(900);
    await shot(p, 'checkout-sheet-open');
    ok((await sheet.innerText()).includes(pieces[0].name), 'piece missing from the sheet');
    await sheet.getByRole('button', { name: /back to the form/i }).click();
    await sheet.waitFor({ state: 'hidden' });
    ok((await p.inputValue('#co-line1')) === '4 Temple Street', 'the form lost what was typed');
    ok((await wide(p)) === 0, 'checkout scrolls sideways');
  });
  return `order ${first}`;
}, phone.page);

await step('confirmation: the slip prints the stored order; the gift tag downloads without a request', async () => {
  const p = phone.page;
  const order = await prisma.order.findUnique({ where: { number: first } });
  const slip = p.getByRole('region', { name: /your order slip/i });
  await slip.scrollIntoViewIfNeeded();
  await p.waitForTimeout(4500);
  const text = await slip.innerText();
  ok(text.includes(first) && text.includes(money(order.total)), 'slip is missing the number or total: ' + text.slice(0, 200));
  ok(!/\$|tax\s+\d/i.test(text), 'sample money on the slip');
  await shot(p, 'slip');
  await slip.getByText(/make a gift tag/i).click();
  const pad = slip.getByRole('img', { name: /sign the gift tag/i });
  await pad.scrollIntoViewIfNeeded();
  const button = slip.getByRole('button', { name: /download the tag/i });
  ok(await button.isDisabled(), 'download offered before signing');
  await p.waitForTimeout(500);
  const box = await pad.boundingBox();
  await p.mouse.move(box.x + 40, box.y + 80);
  await p.mouse.down();
  for (let i = 1; i <= 10; i++) await p.mouse.move(box.x + 40 + i * 20, box.y + 80 + (i % 2 ? -25 : 25), { steps: 4 });
  await p.mouse.up();
  for (let i = 0; i < 20 && (await button.isDisabled()); i++) await p.waitForTimeout(200);
  await shot(p, 'gift-tag');
  const [download] = await Promise.all([p.waitForEvent('download'), button.click()]);
  ok(download.suggestedFilename() === `gift-tag-${first}.svg`, download.suggestedFilename());
  await download.saveAs(join(OUT, 'enh-gift-tag.svg'));
  ok((await wide(p)) === 0, 'confirmation scrolls sideways');
  return download.suggestedFilename();
}, phone.page);

await step('customer cancels by sliding on a touch screen: CANCELLED, stock returns', async () => {
  const p = phone.page;
  const before = await stockOf(pieces[0].id);
  await p.goto(`${BASE}/account`, { waitUntil: 'networkidle' });
  await p.getByRole('button', { name: /cancel this order/i }).first().click();
  const thumb = p.getByRole('button', { name: /slide to confirm cancellation/i });
  await thumb.scrollIntoViewIfNeeded();
  await p.waitForTimeout(500);
  await shot(p, 'slide');
  // A tap alone must not cancel.
  await thumb.tap();
  await p.waitForTimeout(900);
  ok((await statusOf(first)) !== 'CANCELLED', 'a tap cancelled the order');
  const box = await thumb.boundingBox();
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await p.mouse.down();
  await p.mouse.move(box.x + 360, box.y + box.height / 2, { steps: 12 });
  await p.mouse.up();
  ok((await until(p, () => statusOf(first), 'CANCELLED')) === 'CANCELLED', 'not cancelled');
  ok((await until(p, () => stockOf(pieces[0].id), before + 1)) === before + 1, 'stock did not return');
  return `${first} cancelled`;
}, phone.page);

await step('with a mouse there is no slider, only the existing button', async () => {
  const p = desk.page;
  await prisma.cartItem.deleteMany();
  const number = await placeOrder(p, pieces[1]);
  ok((await p.getByRole('button', { name: /check your order again/i }).count()) === 0, 'phone control on a desktop');
  await p.goto(`${BASE}/account`, { waitUntil: 'networkidle' });
  await p.getByRole('button', { name: /cancel this order/i }).first().click();
  ok((await p.getByRole('button', { name: /slide to confirm/i }).count()) === 0, 'slider with a mouse');
  const before = await stockOf(pieces[1].id);

  const a = admin.page;
  await a.goto(`${BASE}/admin/orders/${number}`, { waitUntil: 'networkidle' });
  await a.selectOption('#admin-status', 'CANCELLED');
  const hold = a.getByRole('button', { name: /hold to cancel the order/i });
  await hold.scrollIntoViewIfNeeded();
  await shot(a, 'admin-hold');
  await hold.click();
  await a.waitForTimeout(1500);
  ok((await statusOf(number)) !== 'CANCELLED', 'a click cancelled the order');
  const box = await hold.boundingBox();
  await a.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await a.mouse.down();
  await a.waitForTimeout(1600);
  await a.mouse.up();
  ok((await until(a, () => statusOf(number), 'CANCELLED')) === 'CANCELLED', 'holding did not cancel');
  ok((await until(a, () => stockOf(pieces[1].id), before + 1)) === before + 1, 'stock did not return');
  return `admin cancelled ${number} by holding`;
}, admin.page);

await step('quick view: Save adds to the wishlist, remembers it, and Undo removes it', async () => {
  const p = desk.page;
  await prisma.wishlistItem.deleteMany({ where: { userId: buyer.id } });
  const rows = () => prisma.wishlistItem.count({ where: { userId: buyer.id } });
  await p.goto(`${BASE}/shop`, { waitUntil: 'networkidle' });
  const opener = p.locator('button[data-quick-view]').first();
  await opener.focus();
  await opener.press('Enter');
  const dialog = p.getByRole('dialog');
  const save = dialog.getByRole('button', { name: 'Save', exact: true });
  await save.waitFor();
  await save.click();
  ok((await until(p, rows, 1)) === 1, 'not saved');
  await p.waitForTimeout(700);
  await shot(p, 'quick-save');
  await p.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden' });
  await opener.press('Enter');
  const saved = dialog.getByRole('button', { name: 'Saved', exact: true });
  await saved.waitFor();
  await saved.click();
  ok((await until(p, rows, 0)) === 0, 'not removed');
  await dialog.getByRole('button', { name: 'Undo' }).click();
  ok((await until(p, rows, 1)) === 1, 'undo did not save again');
  await p.keyboard.press('Escape');
  return 'saved, remembered, removed, undone';
}, desk.page);

await step('home shelf quick view offers the same Save on a phone, with no sideways scroll', async () => {
  const p = phone.page;
  await p.goto(`${BASE}/`, { waitUntil: 'networkidle' });
  const opener = p.locator('ul[aria-label="Pieces"] a').first();
  await opener.scrollIntoViewIfNeeded();
  await opener.tap();
  const save = p.getByRole('dialog').getByRole('button', { name: /^saved?$/i });
  await save.waitFor();
  await p.waitForTimeout(900);
  await shot(p, 'quick-save-phone');
  const box = await save.boundingBox();
  ok(box.height >= 43, 'save target ' + box.height);
  ok((await wide(p)) === 0, 'sideways scroll');
  await p.keyboard.press('Escape');
  return 'shown';
}, phone.page);

await step('footer lamp switches the theme from the keyboard and back', async () => {
  const p = desk.page;
  await p.goto(`${BASE}/shop`, { waitUntil: 'networkidle' });
  await p.locator('footer').scrollIntoViewIfNeeded();
  const lamp = p.getByRole('switch', { name: 'Workshop lamp' });
  await lamp.waitFor({ state: 'attached' });
  const dark = () => p.evaluate(() => document.documentElement.classList.contains('dark'));
  const was = await dark();
  await lamp.focus();
  await p.keyboard.press('Space');
  ok((await until(p, dark, !was)) === !was, 'theme did not change');
  await p.waitForTimeout(900);
  await shot(p, 'lamp-dark');
  await p.keyboard.press('Space');
  ok((await until(p, dark, was)) === was, 'theme did not change back');
  return 'toggled both ways';
}, desk.page);

for (const [name, c] of [['phone', phone], ['desk', desk]]) {
  const p = c.page;
  await step(`${name}: store card on /contact`, async () => {
    await p.goto(`${BASE}/contact`, { waitUntil: 'networkidle' });
    const copy = p.getByRole('button', { name: /copy the address/i });
    await copy.scrollIntoViewIfNeeded();
    await copy.waitFor();
    await p.waitForTimeout(600);
    await shot(p, `${name}-store`);
    const link = p.getByRole('link', { name: /open in google maps/i }).first();
    ok((await link.getAttribute('target')) === '_blank', 'map link');
    ok((await wide(p)) === 0, 'sideways scroll');
    return 'shown';
  }, p);
  await step(`${name}: the making book turns its pages`, async () => {
    await p.goto(`${BASE}/heritage/craftsmanship`, { waitUntil: 'networkidle' });
    const section = p.getByRole('region', { name: /the making, page by page/i });
    await section.scrollIntoViewIfNeeded();
    const next = section.getByRole('button', { name: 'Next page' });
    await next.waitFor();
    await p.waitForTimeout(800);
    await shot(p, `${name}-book-cover`);
    await next.click();
    await p.waitForTimeout(1600);
    await shot(p, `${name}-book-open`);
    ok(/The Cloth/.test(await section.innerText()), 'first phase not shown');
    ok((await wide(p)) === 0, 'sideways scroll');
    return 'turned';
  }, p);
  await step(`${name}: motif photographs open and close`, async () => {
    const motif = await prisma.motif.findFirst({
      where: { products: { some: { product: { status: 'ACTIVE', stock: { gt: 0 } } } } },
      orderBy: { products: { _count: 'desc' } },
      select: { slug: true, name: true },
    });
    await p.goto(`${BASE}/heritage/motifs/${motif.slug}`, { waitUntil: 'networkidle' });
    const section = p.getByRole('region', { name: /up close/i });
    await section.scrollIntoViewIfNeeded();
    const thumb = section.getByRole('button').first();
    await thumb.waitFor();
    await p.waitForTimeout(1200);
    await shot(p, `${name}-motif`);
    await thumb.click();
    const dialog = p.getByRole('dialog');
    await dialog.waitFor();
    await p.waitForTimeout(1200);
    await shot(p, `${name}-motif-open`);
    await p.keyboard.press('Escape');
    await dialog.waitFor({ state: 'hidden' });
    ok((await wide(p)) === 0, 'sideways scroll');
    return motif.name;
  }, p);
}

const big = await open({ width: 3840, height: 2160 });
await step('3840px: the added pieces keep to the layout', async () => {
  const p = big.page;
  for (const [path, name] of [['/contact', 'store'], ['/heritage/craftsmanship', 'book'], ['/shop', 'footer']]) {
    await p.goto(BASE + path, { waitUntil: 'networkidle' });
    const target = name === 'store' ? p.getByRole('heading', { name: /finding the store/i }) : name === 'book' ? p.locator('#making-book') : p.locator('footer');
    await target.scrollIntoViewIfNeeded();
    if (name !== 'footer') await p.mouse.wheel(0, 700);
    await p.waitForTimeout(2500);
    await shot(p, `4k-${name}`);
    ok((await wide(p)) === 0, path + ' scrolls sideways');
  }
  return 'ok';
}, big.page);

await step('nothing was fetched from another site, and no page error was thrown', async () => {
  ok(outside.size === 0, 'outside requests: ' + [...outside].join(', '));
  ok(errors.length === 0, errors.slice(0, 3).join(' | '));
  return 'clean';
});

const failed = summary();
await prisma.$disconnect();
for (const c of [phone, desk, admin, big]) await c.browser.close();
process.exit(failed ? 1 : 0);
