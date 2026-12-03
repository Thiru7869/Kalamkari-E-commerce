/**
 * The listing quick view: opens from its button only, reads the piece, steps,
 * returns focus, adds to the bag, works by touch, and leaves the card's own
 * link and the home shelf as they were.
 */
import { BASE, launch, step, ok, summary, prisma } from '../harness.mjs';

const dialog = (page) => page.getByRole('dialog');
const buttons = (page) => page.locator('button[data-quick-view]');

{
  const { browser, page, consoleErrors } = await launch();
  for (const path of ['/shop', '/types/sarees', '/types/dupattas', '/collections/new-arrivals', '/search?q=saree']) {
    await step(`desktop ${path}: button opens the window with details`, async () => {
      await page.goto(BASE + path, { waitUntil: 'networkidle' });
      const button = buttons(page).first();
      await button.focus();
      await page.keyboard.press('Enter');
      await dialog(page).getByText('Natural dyes').waitFor();
      await page.keyboard.press('Escape');
      await dialog(page).waitFor({ state: 'detached' });
      ok(await button.evaluate((el) => el === document.activeElement), 'focus did not return to the button');
    }, page);
  }

  await step('resting the mouse on a card opens nothing', async () => {
    await page.goto(BASE + '/types/sarees', { waitUntil: 'networkidle' });
    await page.locator('#catalogue article').first().hover();
    await page.waitForTimeout(2200);
    ok((await dialog(page).count()) === 0, 'a window opened on hover');
  }, page);

  await step('previous and next walk the page, and the ends stop', async () => {
    await buttons(page).first().click();
    const first = await dialog(page).getByRole('heading', { level: 2 }).innerText();
    const previous = dialog(page).getByRole('button', { name: 'Previous piece' });
    ok((await previous.getAttribute('aria-disabled')) === 'true', 'previous is not off at the start');
    await dialog(page).getByRole('button', { name: 'Next piece' }).click();
    await dialog(page).getByText('2 / ', { exact: false }).first().waitFor();
    const second = await dialog(page).getByRole('heading', { level: 2 }).innerText();
    ok(first !== second, 'the piece did not change');
    await page.keyboard.press('Escape');
  }, page);

  await step('a failed read says so and keeps the way to the full page', async () => {
    await page.route('**/api/quick-view/**', (route) => route.fulfill({ status: 500, body: '' }));
    await buttons(page).nth(1).click();
    await dialog(page).getByRole('alert').waitFor();
    await dialog(page).getByRole('link', { name: /full details|Details/ }).waitFor();
    await page.unroute('**/api/quick-view/**');
    await dialog(page).getByRole('button', { name: 'Try again' }).click();
    await dialog(page).getByText('Natural dyes').waitFor();
    await page.keyboard.press('Escape');
  }, page);

  await step('add to bag from the window writes the cart', async () => {
    const before = await prisma.cartItem.count();
    await buttons(page).first().click();
    await dialog(page).getByRole('button', { name: /Add to bag/ }).click();
    for (let i = 0; i < 40 && (await prisma.cartItem.count()) === before; i++) await page.waitForTimeout(250);
    ok((await prisma.cartItem.count()) === before + 1, 'no cart row was written');
  }, page);

  await step('the card itself still opens the product page', async () => {
    await page.goto(BASE + '/types/sarees', { waitUntil: 'networkidle' });
    await page.locator('#catalogue article h3 a').first().click();
    await page.waitForURL(/\/product\//);
    ok((await buttons(page).count()) === 0, 'related pieces gained a quick view');
  }, page);

  await step('the endpoint refuses an unknown or unpublished piece', async () => {
    ok((await page.request.get(BASE + '/api/quick-view/no-such-piece')).status() === 404, 'unknown slug');
    const draft = await prisma.product.findFirst({ where: { status: { not: 'ACTIVE' } } });
    if (draft) ok((await page.request.get(BASE + '/api/quick-view/' + draft.slug)).status() === 404, 'unpublished');
  }, page);

  await step('the home shelf still opens on a click', async () => {
    await page.goto(BASE + '/', { waitUntil: 'networkidle' });
    await page.locator('ul[aria-label="Pieces"] a').first().click();
    await dialog(page).getByText('Natural dyes').waitFor();
    ok((await dialog(page).getByRole('button', { name: 'Next piece' }).count()) === 0, 'home gained a stepper');
    await page.keyboard.press('Escape');
  }, page);

  await step('no unexpected browser errors', async () => {
    const real = consoleErrors.filter((e) => !/500|404|content security policy|report only/i.test(e));
    ok(real.length === 0, real[0]);
  }, page);
  await browser.close();
}

for (const width of [320, 390]) {
  const { browser, page } = await launch({ width, height: 760, touch: true });
  await step(`touch ${width}px: a visible 44px button opens a bottom sheet`, async () => {
    await page.goto(BASE + '/types/sarees', { waitUntil: 'networkidle' });
    const button = buttons(page).first();
    await button.scrollIntoViewIfNeeded();
    const box = await button.boundingBox();
    ok(box && box.width >= 44 && box.height >= 44, 'touch target too small');
    ok(Number(await button.evaluate((el) => getComputedStyle(el).opacity)) === 1, 'not visible on touch');
    await button.tap();
    await dialog(page).getByText('Natural dyes').waitFor();
    await page.waitForTimeout(600);
    const sheet = await dialog(page).boundingBox();
    ok(Math.abs(sheet.y + sheet.height - 760) <= 2 && Math.abs(sheet.width - width) <= 2, 'not a bottom sheet: ' + JSON.stringify(sheet));
    ok((await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) === 0, 'sideways scroll');
    await page.screenshot({ path: `.e2e-output/quick-view-${width}.png` });
  }, page);
  await step(`touch ${width}px: add and close stay in reach`, async () => {
    for (const name of [/Add to bag/, 'Close quick view', 'Next piece']) {
      const box = await dialog(page).getByRole('button', { name }).boundingBox();
      ok(box && box.y >= 0 && box.y + box.height <= 762, 'out of view: ' + name);
    }
    await dialog(page).getByRole('button', { name: 'Close quick view' }).tap();
    await dialog(page).waitFor({ state: 'detached' });
  }, page);
  await browser.close();
}

await prisma.$disconnect();
process.exit(summary() ? 1 : 0);
