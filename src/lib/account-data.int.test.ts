import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { prisma } from '@/lib/prisma';
import { testState, TestRedirect } from '@/test/state';
import { makeOrder, makeProduct, makeUser } from '@/test/fixtures';
import { GET as exportRoute } from '@/app/account/export/route';
import { deleteMyAccount } from '@/app/actions/account';
import { initialFormState } from '@/lib/form-state';

/**
 * Export and deletion of a customer's own data, against a real database.
 */

const tag = () => randomBytes(4).toString('hex');

/** Everything a customer can have, so deletion has something to remove and to keep. */
async function customerWithEverything() {
  const user = await prisma.user.create({
    data: { email: `cust-${tag()}@example.test`, name: 'Asha Rao', phone: '9876543210' },
  });
  const piece = await makeProduct({ stock: 3 });

  await prisma.address.create({
    data: { userId: user.id, fullName: 'Asha Rao', phone: '9876543210', line1: `${tag()} Temple Street`, city: 'Srikalahasti', state: 'Andhra Pradesh', postalCode: '517644' },
  });
  await prisma.wishlistItem.create({ data: { userId: user.id, productId: piece.id } });
  await prisma.cart.create({ data: { userId: user.id } });
  await prisma.account.create({ data: { userId: user.id, type: 'oauth', provider: 'google', providerAccountId: `g-${tag()}` } });
  await prisma.session.create({ data: { sessionToken: `s-${tag()}`, userId: user.id, expires: new Date(Date.now() + 86_400_000) } });
  await prisma.review.create({ data: { productId: piece.id, userId: user.id, rating: 5, body: 'Lovely work, truly.' } });
  await prisma.product.update({ where: { id: piece.id }, data: { ratingSum: { increment: 5 }, ratingCount: { increment: 1 } } });
  await prisma.newsletterSubscriber.create({ data: { email: user.email!.toUpperCase() } });
  await prisma.commissionRequest.create({
    data: { userId: user.id, name: 'Asha Rao', email: user.email!, pieceType: 'saree', brief: 'A tree of life border.' },
  });
  await prisma.enquiry.create({ data: { name: 'Asha', email: user.email!, subject: 'Care question', message: 'How do I wash it?' } });
  const order = await makeOrder({ status: 'DELIVERED', paymentMethod: 'COD', userId: user.id, lines: [{ productId: piece.id, quantity: 1 }] });

  return { user, piece, order };
}

const signedInAs = (user: { id: string; role?: string }) => {
  testState.session = { user: { id: user.id, role: user.role ?? 'CUSTOMER' } };
};

const confirm = (email: string) => {
  const form = new FormData();
  form.set('confirmEmail', email);
  return form;
};

async function deleteAs(email: string) {
  try {
    return { state: await deleteMyAccount(initialFormState, confirm(email)), redirect: null as string | null };
  } catch (error) {
    if (error instanceof TestRedirect) return { state: null, redirect: error.url };
    throw error;
  }
}

describe('exporting your data', () => {
  it('refuses a visitor who is not signed in', async () => {
    const response = await exportRoute();
    expect(response.status).toBe(401);
    expect(response.headers.get('cache-control')).toBe('no-store');
  });

  it('returns the caller’s own data as a private, uncached download, and nobody else’s', async () => {
    const mine = await customerWithEverything();
    const theirs = await customerWithEverything();
    signedInAs(mine.user);

    const response = await exportRoute();
    expect(response.status).toBe(200);
    expect(response.headers.get('content-disposition')).toContain('attachment');
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    expect(response.headers.get('content-type')).toContain('application/json');

    const text = await response.text();
    const data = JSON.parse(text);
    expect(data.account.email).toBe(mine.user.email);
    expect(data.addresses).toHaveLength(1);
    expect(data.orders.map((o: { number: string }) => o.number)).toEqual([mine.order.number]);
    expect(data.wishlist).toHaveLength(1);
    expect(data.reviews).toHaveLength(1);
    expect(data.commissions).toHaveLength(1);
    expect(data.enquiries).toHaveLength(1);
    expect(data.newsletter.subscribed).toBe(true);
    expect(data.account.signInMethods).toEqual(['email', 'google']);

    // Nothing of the other customer, anywhere in the file.
    for (const secret of [theirs.user.email!, theirs.user.id, theirs.order.number, theirs.piece.slug]) {
      expect(text).not.toContain(secret);
    }
    // And nothing that is the store's rather than the customer's.
    expect(text).not.toMatch(/razorpay|sessionToken|adminNote/i);
  });

  it('cannot be pointed at somebody else: the route takes no input, only the session', async () => {
    const a = await customerWithEverything();
    const b = await customerWithEverything();
    signedInAs(a.user);
    const first = JSON.parse(await (await exportRoute()).text());
    signedInAs(b.user);
    const second = JSON.parse(await (await exportRoute()).text());
    expect(first.account.email).toBe(a.user.email);
    expect(second.account.email).toBe(b.user.email);
    expect(exportRoute.length).toBe(0);
  });

  it('is rate limited per account', async () => {
    const { user } = await customerWithEverything();
    signedInAs(user);
    const statuses: number[] = [];
    for (let i = 0; i < 7; i += 1) statuses.push((await exportRoute()).status);
    expect(statuses.slice(0, 5)).toEqual([200, 200, 200, 200, 200]);
    expect(statuses.slice(5)).toEqual([429, 429]);
  });
});

describe('deleting your account', () => {
  it('needs a session', async () => {
    const { user } = await customerWithEverything();
    testState.session = null;
    expect((await deleteAs(user.email!)).state).toMatchObject({ status: 'error', message: 'Please sign in.' });
    expect(await prisma.user.count({ where: { id: user.id } })).toBe(1);
  });

  it('needs the address retyped, and refuses a different one without deleting anything', async () => {
    const { user } = await customerWithEverything();
    signedInAs(user);

    expect((await deleteAs('   ')).state?.status).toBe('error');
    const wrong = (await deleteAs('someone-else@example.test')).state;
    expect(wrong).toMatchObject({ status: 'error', errors: { confirmEmail: expect.any(String) } });
    expect(await prisma.user.count({ where: { id: user.id } })).toBe(1);
    expect(await prisma.address.count({ where: { userId: user.id } })).toBe(1);
    expect(testState.sent).toHaveLength(0);
  });

  it('cannot be aimed at another account: the id is the session’s, never the form’s', async () => {
    const victim = await customerWithEverything();
    const attacker = await makeUser();
    signedInAs(attacker);

    // Typing the victim's address does not make it the victim's account.
    const result = await deleteAs(victim.user.email!);
    expect(result.state).toMatchObject({ status: 'error' });
    expect(await prisma.user.count({ where: { id: victim.user.id } })).toBe(1);
    expect(await prisma.address.count({ where: { userId: victim.user.id } })).toBe(1);
  });

  it('refuses an administrator', async () => {
    const admin = await makeUser('ADMIN');
    signedInAs(admin);
    const { state } = await deleteAs(admin.email!);
    expect(state).toMatchObject({ status: 'error', message: expect.stringContaining('administrator') });
    expect(await prisma.user.count({ where: { id: admin.id } })).toBe(1);
  });

  it.each(['PENDING', 'CONFIRMED', 'IN_PRODUCTION', 'PACKED', 'SHIPPED'])(
    'is blocked while an order is %s, and nothing is touched',
    async (status) => {
      const { user } = await customerWithEverything();
      await makeOrder({ status, paymentMethod: 'COD', userId: user.id });
      signedInAs(user);

      const { state } = await deleteAs(user.email!);
      expect(state).toMatchObject({ status: 'error', message: expect.stringContaining('has not been delivered or cancelled') });
      expect(await prisma.user.count({ where: { id: user.id } })).toBe(1);
      expect(await prisma.review.count({ where: { userId: user.id } })).toBe(1);
      expect(testState.sent).toHaveLength(0);
    },
  );

  it('is blocked while a return is still open', async () => {
    const { user, order } = await customerWithEverything();
    await prisma.returnRequest.create({ data: { orderId: order.id, reason: 'The border tore when it arrived.' } });
    signedInAs(user);
    expect((await deleteAs(user.email!)).state).toMatchObject({ status: 'error', message: expect.stringContaining('return') });
    expect(await prisma.user.count({ where: { id: user.id } })).toBe(1);
  });

  it('is not blocked by a cancelled order that is waiting on a refund, or a settled return', async () => {
    const { user, order } = await customerWithEverything();
    await prisma.returnRequest.create({ data: { orderId: order.id, reason: 'Returned and closed already.', status: 'CLOSED' } });
    await makeOrder({ status: 'CANCELLED', paymentStatus: 'REFUND_PENDING', paymentMethod: 'RAZORPAY', userId: user.id });
    signedInAs(user);
    expect((await deleteAs(user.email!)).redirect).toBe('/account/deleted');
  });

  it('erases the account and what hangs off it, keeps the orders unlinked and whole, and tells them once', async () => {
    const mine = await customerWithEverything();
    const other = await customerWithEverything();
    // A second reviewer of the same piece, so the average has something left to describe.
    await prisma.review.create({ data: { productId: mine.piece.id, userId: other.user.id, rating: 3, body: 'Rather good, I think.' } });
    await prisma.product.update({ where: { id: mine.piece.id }, data: { ratingSum: { increment: 3 }, ratingCount: { increment: 1 } } });

    const orderBefore = await prisma.order.findUniqueOrThrow({ where: { id: mine.order.id }, include: { items: true } });
    signedInAs(mine.user);
    testState.cookies.set('authjs.session-token', 'a-session-token');
    testState.cookies.set('__Secure-authjs.session-token', 'a-secure-token');

    const { redirect } = await deleteAs(mine.user.email!.toUpperCase());
    expect(redirect).toBe('/account/deleted');

    // Gone.
    expect(await prisma.user.count({ where: { id: mine.user.id } })).toBe(0);
    for (const table of ['address', 'wishlistItem', 'cart', 'account', 'session', 'review'] as const) {
      const where = { userId: mine.user.id };
      expect(await (prisma[table] as unknown as { count: (a: unknown) => Promise<number> }).count({ where }), table).toBe(0);
    }
    expect(await prisma.newsletterSubscriber.count({ where: { email: { equals: mine.user.email!, mode: 'insensitive' } } })).toBe(0);

    // Kept, and no longer pointing at an account that does not exist.
    const orderAfter = await prisma.order.findUniqueOrThrow({ where: { id: mine.order.id }, include: { items: true } });
    expect(orderAfter.userId).toBeNull();
    expect(orderAfter.addressId).toBeNull();
    expect({ ...orderAfter, userId: null, addressId: null, updatedAt: null }).toEqual({
      ...orderBefore,
      userId: null,
      addressId: null,
      updatedAt: null,
    });
    const commission = await prisma.commissionRequest.findFirstOrThrow({ where: { email: mine.user.email! } });
    expect(commission.userId).toBeNull();
    expect(commission.brief).toBe('A tree of life border.');

    // The piece's average no longer counts the deleted review, and still counts the other.
    const piece = await prisma.product.findUniqueOrThrow({ where: { id: mine.piece.id } });
    expect([piece.ratingSum, piece.ratingCount]).toEqual([3, 1]);

    // The other customer is untouched.
    expect(await prisma.user.count({ where: { id: other.user.id } })).toBe(1);
    expect(await prisma.address.count({ where: { userId: other.user.id } })).toBe(1);
    expect(await prisma.newsletterSubscriber.count({ where: { email: { equals: other.user.email!, mode: 'insensitive' } } })).toBe(1);
    expect((await prisma.order.findUniqueOrThrow({ where: { id: other.order.id } })).userId).toBe(other.user.id);

    // The browser's session cookies are cleared, and one confirmation went to the address.
    expect(testState.cookies.has('authjs.session-token')).toBe(false);
    expect(testState.cookies.has('__Secure-authjs.session-token')).toBe(false);
    const mail = testState.sent.filter((m) => m.to === mine.user.email);
    expect(mail).toHaveLength(1);
    expect(mail[0].text).toContain('WHAT WE KEEP');
  });

  it('a double click deletes once and sends one confirmation', async () => {
    const { user } = await customerWithEverything();
    signedInAs(user);
    const results = await Promise.all([deleteAs(user.email!), deleteAs(user.email!)]);
    expect(results.filter((r) => r.redirect === '/account/deleted')).toHaveLength(1);
    expect(testState.sent.filter((m) => m.to === user.email)).toHaveLength(1);
  });

  it('is rate limited per account', async () => {
    const { user } = await customerWithEverything();
    signedInAs(user);
    for (let i = 0; i < 3; i += 1) await deleteAs('wrong@example.test');
    const fourth = await deleteAs(user.email!);
    expect(fourth.state?.status).toBe('error');
    expect(await prisma.user.count({ where: { id: user.id } })).toBe(1);
  });

  it('a mail host that is down does not undo the deletion', async () => {
    const { user } = await customerWithEverything();
    signedInAs(user);
    testState.mailFails = true;
    expect((await deleteAs(user.email!)).redirect).toBe('/account/deleted');
    expect(await prisma.user.count({ where: { id: user.id } })).toBe(0);
  });
});
