import { BASE, launch, prisma, step, ok, summary } from '../harness.mjs';

const desk = await launch({ width: 1440, height: 800 });
const phone = await launch({ width: 390, height: 844, touch: true });
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const dots = (page) => page.getByRole('navigation', { name: 'Page sections' });
/** Wait for a smooth scroll to finish: a key pressed while it runs is overridden by it. */
async function settled(page) {
  let was = -1;
  for (let i = 0; i < 40; i++) {
    const y = await page.evaluate(() => window.scrollY);
    if (y === was) return;
    was = y;
    await page.waitForTimeout(300);
  }
}

console.log('\n[Home: section dots]');
await step('desktop: one dot per section, the first current', async () => {
  await desk.page.goto(BASE + '/', { waitUntil: 'networkidle' });
  await dots(desk.page).waitFor();
  const links = dots(desk.page).getByRole('link');
  const n = await links.count();
  ok(n >= 7, `only ${n} dots`);
  ok((await links.first().getAttribute('aria-current')) === 'location', 'the first dot is not current');
  ok((await overflow(desk.page)) === 0, 'page scrolls sideways');
  return `${n} dots`;
}, desk.page);
await step('desktop: a dot scrolls to its section and becomes current; the name shows on hover', async () => {
  const link = dots(desk.page).getByRole('link', { name: 'Our family' });
  await link.hover();
  await desk.page.waitForTimeout(400);
  const shown = await link.locator('span', { hasText: 'Our family' }).evaluate((el) => getComputedStyle(el).opacity);
  ok(shown === '1', 'label opacity ' + shown);
  await link.click();
  await desk.page.waitForFunction(() => {
    const top = document.getElementById('family-heading').getBoundingClientRect().top;
    return top >= 0 && top < window.innerHeight * 0.4;
  }, null, { timeout: 10000 });
  await settled(desk.page);
  ok((await link.getAttribute('aria-current')) === 'location', 'the clicked dot is not current');
  return 'family section in view';
}, desk.page);
await step('desktop: a dot works from the keyboard and the last section is current at the foot', async () => {
  await dots(desk.page).getByRole('link', { name: 'Shop by type' }).press('Enter');
  await desk.page.waitForFunction(() => {
    const top = document.getElementById('types-heading').getBoundingClientRect().top;
    return top >= 0 && top < window.innerHeight * 0.4;
  }, null, { timeout: 10000 });
  await settled(desk.page);
  await desk.page.keyboard.press('End');
  const last = dots(desk.page).getByRole('link', { name: 'Before you buy' });
  await desk.page.waitForFunction(
    () => document.querySelector('a[href="#before-you-buy-heading"]')?.getAttribute('aria-current') === 'location',
    null,
    { timeout: 10000 },
  );
  ok((await last.count()) === 1, 'no last dot');
  return 'keyboard jump and foot of page';
}, desk.page);
await step('phone: no dots', async () => {
  await phone.page.goto(BASE + '/', { waitUntil: 'networkidle' });
  ok(!(await phone.page.locator('nav[aria-label="Page sections"]').isVisible()), 'dots shown on a phone');
  return 'hidden';
}, phone.page);

console.log('\n[Collections and footer]');
await step('collections: three cards with the database counts, type tiles, and the rest of the store', async () => {
  await desk.page.goto(BASE + '/collections', { waitUntil: 'networkidle' });
  const main = await desk.page.locator('main').innerText();
  const premium = await prisma.product.count({ where: { status: 'ACTIVE', stock: { gt: 0 }, masterpiece: true } });
  const card = await desk.page.locator('main a[href="/collections/premium"]').innerText();
  ok(card.includes(premium === 1 ? '1 piece available' : `${premium} pieces available`), `premium card says "${card}", database ${premium}`);
  for (const href of ['/types/sarees', '/types/paintings', '/care', '/process']) {
    ok((await desk.page.locator(`main a[href="${href}"]`).count()) > 0, 'no link to ' + href);
  }
  ok(/Explore the store/.test(main), 'no explore section');
  ok((await desk.page.locator('h1').count()) === 1, 'not exactly one h1');
  return `premium ${premium}`;
}, desk.page);
await step('collections on a phone: no sideways scroll', async () => {
  await phone.page.goto(BASE + '/collections', { waitUntil: 'networkidle' });
  ok((await overflow(phone.page)) === 0, 'page scrolls sideways');
  return 'fits 390px';
}, phone.page);
await step('footer: four groups of links, fitting at 390, 1024 and 1440', async () => {
  const widths = [];
  for (const width of [390, 1024, 1440]) {
    await desk.page.setViewportSize({ width, height: 800 });
    await desk.page.goto(BASE + '/contact', { waitUntil: 'networkidle' });
    const heads = await desk.page.getByRole('navigation', { name: 'Footer' }).getByRole('heading').count();
    ok(heads === 4, `${heads} groups`);
    ok((await overflow(desk.page)) === 0, `sideways scroll at ${width}`);
    widths.push(width);
  }
  return widths.join(', ');
}, desk.page);

console.log('\n[The opening]');
await step('shown on a first visit, not again on the next', async () => {
  // A context of its own: `launch` turns the opening off for every other test.
  const context = await desk.browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(BASE + '/', { waitUntil: 'networkidle' });
  ok(await page.locator('.site-intro').isVisible(), 'no curtain on a first visit');
  await page.keyboard.press('Escape');
  await page.reload({ waitUntil: 'networkidle' });
  ok((await page.evaluate(() => document.documentElement.dataset.intro)) === 'off', 'not turned off before paint');
  await page.waitForTimeout(9000);
  ok(!(await page.locator('.site-intro').isVisible()), 'curtain shown again');
  ok(!(await page.locator('.site-welcome').isVisible()), 'welcome shown again');
  ok(errors.length === 0, 'script errors: ' + errors.join(' | ').slice(0, 200));
  await context.close();
  return 'once';
}, desk.page);

const failed = summary();
await prisma.$disconnect(); await desk.browser.close(); await phone.browser.close();
process.exit(failed ? 1 : 0);
