import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { prisma } from '@/lib/prisma';
import { testState } from '@/test/state';
import { makeOrder, makeProduct, makeUser, stockOf } from '@/test/fixtures';
import { requestReturn } from '@/app/actions/account';
import { moveReturnAction, recordManualRefundAction } from '@/app/actions/admin-refunds';
import { initialFormState } from '@/lib/form-state';
import { site } from '@/content/site';

/**
 * The return lifecycle through the real actions and a real database: who may
 * ask, when, how many at once, and what each store decision does and sends.
 */

const DAY = 24 * 60 * 60 * 1000;
const REASON = 'The border was torn when it arrived.';

async function asCustomer() {
  const user = await makeUser('CUSTOMER');
  testState.session = { user: { id: user.id, role: 'CUSTOMER' } };
  return user;
}
async function asAdmin() {
  const admin = await makeUser('ADMIN');
  testState.session = { user: { id: admin.id, role: 'ADMIN' } };
  return admin;
}

/** A delivered cash order belonging to `userId`, delivered `daysAgo` days ago. */
async function deliveredOrder(userId: string, daysAgo = 1, lines?: { productId: string; quantity: number }[]) {
  const order = await makeOrder({ status: 'DELIVERED', paymentMethod: 'COD', userId, lines });
  return prisma.order.update({ where: { id: order.id }, data: { deliveredAt: new Date(Date.now() - daysAgo * DAY) } });
}

const ask = (number: string, reason = REASON) => {
  const form = new FormData();
  form.set('number', number);
  form.set('reason', reason);
  return requestReturn(initialFormState, form);
};

const returnsOf = (orderId: string) => prisma.returnRequest.findMany({ where: { orderId }, orderBy: { requestedAt: 'asc' } });
const mailTo = (order: { email: string }, pattern: RegExp) =>
  testState.sent.filter((m) => m.to === order.email && pattern.test(m.subject));

describe('asking for a return', () => {
  it('opens a request, writes the timeline, and tells both the customer and the store', async () => {
    const user = await asCustomer();
    const order = await deliveredOrder(user.id);

    expect(await ask(order.number)).toMatchObject({ status: 'success' });

    const [request] = await returnsOf(order.id);
    expect(request).toMatchObject({ status: 'REQUESTED', reason: REASON, returnToStock: false });
    expect(await prisma.orderEvent.count({ where: { orderId: order.id, message: { contains: 'Return requested' } } })).toBe(1);
    expect(mailTo(order, /Return request for order/)).toHaveLength(1);
    expect(testState.sent.filter((m) => m.to === 'store@example.test' && /Return request/.test(m.subject))).toHaveLength(1);
  });

  it('refuses a visitor who is not signed in', async () => {
    const owner = await makeUser();
    const order = await deliveredOrder(owner.id);
    testState.session = null;
    expect(await ask(order.number)).toMatchObject({ status: 'error' });
    expect(await returnsOf(order.id)).toHaveLength(0);
  });

  it('refuses somebody else’s order as if it did not exist', async () => {
    const owner = await makeUser();
    const order = await deliveredOrder(owner.id);
    await asCustomer();
    const state = await ask(order.number);
    expect(state).toMatchObject({ status: 'error', message: 'That order is not on your account.' });
    expect(await returnsOf(order.id)).toHaveLength(0);
  });

  it.each(['CONFIRMED', 'IN_PRODUCTION', 'SHIPPED', 'CANCELLED'])('refuses an order that is %s, not delivered', async (status) => {
    const user = await asCustomer();
    const order = await makeOrder({ status, paymentMethod: 'COD', userId: user.id });
    expect(await ask(order.number)).toMatchObject({ status: 'error' });
    expect(await returnsOf(order.id)).toHaveLength(0);
  });

  it('measures the window from delivery, and says what the window is', async () => {
    const days = site.shipping.returnWindowDays;
    const user = await asCustomer();

    const inside = await deliveredOrder(user.id, days - 1);
    expect(await ask(inside.number)).toMatchObject({ status: 'success' });

    const outside = await deliveredOrder(user.id, days + 1);
    const refused = await ask(outside.number);
    expect(refused.status).toBe('error');
    expect(refused.message).toContain(`${days} days`);
    expect(await returnsOf(outside.id)).toHaveLength(0);
  });

  it('allows one open request per order, and the database enforces it', async () => {
    const user = await asCustomer();
    const order = await deliveredOrder(user.id);
    await ask(order.number);

    const again = await ask(order.number, 'Asking a second time about the same thing.');
    expect(again).toMatchObject({ status: 'error' });
    expect(again.message).toMatch(/already have a return open/i);

    await expect(prisma.returnRequest.create({ data: { orderId: order.id, reason: 'direct insert' } })).rejects.toThrow();
    expect(await returnsOf(order.id)).toHaveLength(1);
  });

  it('three simultaneous requests open exactly one', async () => {
    const user = await asCustomer();
    const order = await deliveredOrder(user.id);
    const results = await Promise.all([ask(order.number), ask(order.number), ask(order.number)]);

    expect(results.filter((r) => r.status === 'success')).toHaveLength(1);
    expect(await returnsOf(order.id)).toHaveLength(1);
    expect(mailTo(order, /Return request for order/)).toHaveLength(1);
  });

  it('rejects a reason too short to be useful', async () => {
    const user = await asCustomer();
    const order = await deliveredOrder(user.id);
    expect(await ask(order.number, 'bad')).toMatchObject({ status: 'error' });
    expect(await returnsOf(order.id)).toHaveLength(0);
  });
});

describe('the store’s decisions', () => {
  async function requested() {
    const user = await asCustomer();
    const piece = await makeProduct({ stock: 0 });
    const order = await deliveredOrder(user.id, 1, [{ productId: piece.id, quantity: 1 }]);
    await ask(order.number);
    const [request] = await returnsOf(order.id);
    await asAdmin();
    testState.sent.length = 0;
    return { order, request, piece };
  }

  it('approves with a note and tells the customer once', async () => {
    const { order, request } = await requested();
    expect(await moveReturnAction({ returnId: request.id, to: 'APPROVED', adminNote: 'Please photograph the border.' })).toMatchObject({ ok: true });

    expect((await returnsOf(order.id))[0]).toMatchObject({ status: 'APPROVED', adminNote: 'Please photograph the border.' });
    expect((await returnsOf(order.id))[0].decidedAt).not.toBeNull();
    const mail = mailTo(order, /Return approved/);
    expect(mail).toHaveLength(1);
    expect(mail[0].text).toContain('Please photograph the border.');
    expect(mail[0].text).not.toMatch(/\b\d{6}\b/); // no invented address or postcode
  });

  it('will not reject without telling the customer why', async () => {
    const { order, request } = await requested();
    expect(await moveReturnAction({ returnId: request.id, to: 'REJECTED' })).toMatchObject({ ok: false });
    expect((await returnsOf(order.id))[0].status).toBe('REQUESTED');
    expect(testState.sent).toHaveLength(0);

    expect(await moveReturnAction({ returnId: request.id, to: 'REJECTED', adminNote: 'Washed before it came back.' })).toMatchObject({ ok: true });
    expect(mailTo(order, /Return for order/)).toHaveLength(1);
  });

  it('lets a customer ask again after a rejection', async () => {
    const { order, request } = await requested();
    await moveReturnAction({ returnId: request.id, to: 'REJECTED', adminNote: 'Not a defect.' });

    const customer = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    testState.session = { user: { id: customer.userId!, role: 'CUSTOMER' } };
    expect(await ask(order.number, 'I have attached a clearer photograph of the tear.')).toMatchObject({ status: 'success' });
    expect(await returnsOf(order.id)).toHaveLength(2);
  });

  it('refuses moves the table does not allow', async () => {
    const { order, request } = await requested();
    for (const to of ['RECEIVED', 'CLOSED', 'REQUESTED', 'NOPE']) {
      expect(await moveReturnAction({ returnId: request.id, to })).toMatchObject({ ok: false });
    }
    expect((await returnsOf(order.id))[0].status).toBe('REQUESTED');
    expect(testState.sent).toHaveLength(0);
  });

  it('puts the piece back on sale exactly once, even when two admins press the button together', async () => {
    const { order, request, piece } = await requested();
    await moveReturnAction({ returnId: request.id, to: 'APPROVED' });
    testState.sent.length = 0;

    const results = await Promise.all([
      moveReturnAction({ returnId: request.id, to: 'RECEIVED', returnToStock: true }),
      moveReturnAction({ returnId: request.id, to: 'RECEIVED', returnToStock: true }),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);

    expect(await stockOf(piece.id)).toBe(1);
    expect((await returnsOf(order.id))[0]).toMatchObject({ status: 'RECEIVED', returnToStock: true });
    expect(mailTo(order, /Return received/)).toHaveLength(1);

    // And it cannot be received again later.
    expect(await moveReturnAction({ returnId: request.id, to: 'RECEIVED', returnToStock: true })).toMatchObject({ ok: false });
    expect(await stockOf(piece.id)).toBe(1);
  });

  it('leaves the stock alone when the piece is not saleable', async () => {
    const { request, piece } = await requested();
    await moveReturnAction({ returnId: request.id, to: 'APPROVED' });
    await moveReturnAction({ returnId: request.id, to: 'RECEIVED', returnToStock: false });
    expect(await stockOf(piece.id)).toBe(0);
  });

  it('can be closed without the piece arriving, which frees the order for another request', async () => {
    const { order, request } = await requested();
    await moveReturnAction({ returnId: request.id, to: 'APPROVED' });
    expect(await moveReturnAction({ returnId: request.id, to: 'CLOSED' })).toMatchObject({ ok: true });

    const customer = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    testState.session = { user: { id: customer.userId!, role: 'CUSTOMER' } };
    expect(await ask(order.number, 'The parcel was never collected, sending a new request.')).toMatchObject({ status: 'success' });
  });

  it('completes: received, refunded with a deduction, closed', async () => {
    const { order, request } = await requested();
    await moveReturnAction({ returnId: request.id, to: 'APPROVED' });
    await moveReturnAction({ returnId: request.id, to: 'RECEIVED', returnToStock: false });

    const refunded = await recordManualRefundAction({
      orderNumber: order.number,
      amount: '4850',
      reason: 'Return, less postage',
      reference: 'UTR-RET-1',
      returnRequestId: request.id,
    });
    expect(refunded).toMatchObject({ ok: true });
    await moveReturnAction({ returnId: request.id, to: 'CLOSED' });

    const refund = await prisma.refund.findFirstOrThrow({ where: { orderId: order.id } });
    expect(refund).toMatchObject({ amount: 485_000, returnRequestId: request.id, status: 'MANUAL' });
    expect((await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).paymentStatus).toBe('PARTIALLY_REFUNDED');
    expect((await returnsOf(order.id))[0].status).toBe('CLOSED');
    // Closing does not email: the receipt and the refund already told them.
    expect(mailTo(order, /closed/i)).toHaveLength(0);
  });

  it('will not attach a refund to a return that belongs to another order', async () => {
    const { request } = await requested();
    const other = await makeOrder({ status: 'DELIVERED', paymentMethod: 'COD' });
    const result = await recordManualRefundAction({
      orderNumber: other.number,
      amount: '100',
      reason: 'wrong return',
      reference: 'UTR-X-1',
      returnRequestId: request.id,
    });
    expect(result).toMatchObject({ ok: false });
    expect(await prisma.refund.count({ where: { orderId: other.id } })).toBe(0);
  });

  it('answers an unknown return without throwing', async () => {
    await asAdmin();
    expect(await moveReturnAction({ returnId: `nope-${randomBytes(3).toString('hex')}`, to: 'APPROVED' })).toMatchObject({ ok: false });
  });
});

/** A delivered one-piece order whose return was approved, received (optionally back on sale) and closed. */
async function received(returnToStock = true) {
  const user = await asCustomer();
  const piece = await makeProduct({ stock: 0 });
  const order = await deliveredOrder(user.id, 1, [{ productId: piece.id, quantity: 1 }]);
  await ask(order.number);
  const [first] = await returnsOf(order.id);
  await asAdmin();
  await moveReturnAction({ returnId: first.id, to: 'APPROVED' });
  await moveReturnAction({ returnId: first.id, to: 'RECEIVED', returnToStock });
  await moveReturnAction({ returnId: first.id, to: 'CLOSED' });
  testState.session = { user: { id: user.id, role: 'CUSTOMER' } };
  return { user, piece, order, first };
}

describe('a piece comes back once', () => {
  const asOwner = (userId: string) => {
    testState.session = { user: { id: userId, role: 'CUSTOMER' } };
  };

  it('CLOSED → REQUESTED is refused once the piece was received: no second request exists to receive', async () => {
    const { order, piece } = await received();
    expect(await stockOf(piece.id)).toBe(1);

    const again = await ask(order.number, 'Asking again about the same piece, after it came back.');
    expect(again).toMatchObject({ status: 'error' });
    expect(again.message).toMatch(/already come back to us/i);
    expect(await returnsOf(order.id)).toHaveLength(1);
    expect(await stockOf(piece.id)).toBe(1);
  });

  it('is refused for several simultaneous attempts too', async () => {
    const { order } = await received();
    const results = await Promise.all([ask(order.number), ask(order.number), ask(order.number)]);
    expect(results.every((r) => r.status === 'error')).toBe(true);
    expect(await returnsOf(order.id)).toHaveLength(1);
  });

  it('the database refuses a second received request even when the service is bypassed', async () => {
    const { order } = await received();

    // The open-request index lets a new REQUESTED row in once the first is CLOSED...
    const second = await prisma.returnRequest.create({ data: { orderId: order.id, reason: 'inserted directly' } });
    // ...but it can never be received, so it can never put the piece on sale again.
    await expect(
      prisma.returnRequest.update({ where: { id: second.id }, data: { status: 'RECEIVED', receivedAt: new Date() } }),
    ).rejects.toThrow();
    await expect(
      prisma.returnRequest.update({
        where: { id: second.id },
        data: { status: 'RECEIVED', receivedAt: new Date(), returnToStock: true },
      }),
    ).rejects.toThrow();
    expect((await prisma.returnRequest.findUniqueOrThrow({ where: { id: second.id } })).receivedAt).toBeNull();
  });

  it('refuses stock to be returned by a request that was never received', async () => {
    const user = await asCustomer();
    const order = await deliveredOrder(user.id);
    await expect(
      prisma.returnRequest.create({ data: { orderId: order.id, reason: 'x', status: 'APPROVED', returnToStock: true } }),
    ).rejects.toThrow();
  });

  it('repeated admin attempts to put the same piece back on sale cannot raise the stock twice', async () => {
    const { order, piece } = await received();
    // A second request that got in around the service (a stale form, a script, a hand-edit).
    const second = await prisma.returnRequest.create({ data: { orderId: order.id, reason: 'inserted directly' } });
    await asAdmin();
    expect(await moveReturnAction({ returnId: second.id, to: 'APPROVED' })).toMatchObject({ ok: true });

    for (let attempt = 0; attempt < 3; attempt += 1) {
      const result = await moveReturnAction({ returnId: second.id, to: 'RECEIVED', returnToStock: true });
      expect(result).toMatchObject({ ok: false });
      expect(result.ok === false && result.error).toMatch(/already been received back on this order/i);
    }
    expect(await stockOf(piece.id)).toBe(1);
    expect((await prisma.returnRequest.findUniqueOrThrow({ where: { id: second.id } })).status).toBe('APPROVED');

    // Nor can the first one, once received and closed, be moved again.
    const first = (await returnsOf(order.id))[0];
    expect(await moveReturnAction({ returnId: first.id, to: 'RECEIVED', returnToStock: true })).toMatchObject({ ok: false });
    expect(await stockOf(piece.id)).toBe(1);
  });

  it('two admins receiving the same request at the same moment: one wins, and stock goes up once', async () => {
    const user = await asCustomer();
    const piece = await makeProduct({ stock: 0 });
    const order = await deliveredOrder(user.id, 1, [{ productId: piece.id, quantity: 1 }]);
    await ask(order.number);
    const [first] = await returnsOf(order.id);
    await asAdmin();
    await moveReturnAction({ returnId: first.id, to: 'APPROVED' });
    await moveReturnAction({ returnId: first.id, to: 'CLOSED' }); // never arrived: frees the order
    const second = await prisma.returnRequest.create({ data: { orderId: order.id, reason: 'new request, piece did arrive' } });
    await moveReturnAction({ returnId: second.id, to: 'APPROVED' });

    const results = await Promise.all([
      moveReturnAction({ returnId: second.id, to: 'RECEIVED', returnToStock: true }),
      moveReturnAction({ returnId: second.id, to: 'RECEIVED', returnToStock: true }),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(await stockOf(piece.id)).toBe(1);
  });

  it('keeps the legitimate paths: a rejected or never-arrived return can be asked for again, and received once', async () => {
    const user = await asCustomer();
    const piece = await makeProduct({ stock: 0 });
    const order = await deliveredOrder(user.id, 1, [{ productId: piece.id, quantity: 1 }]);

    await ask(order.number); // 1: rejected
    let [req] = await returnsOf(order.id);
    await asAdmin();
    await moveReturnAction({ returnId: req.id, to: 'REJECTED', adminNote: 'Not a defect.' });

    asOwner(user.id);
    expect(await ask(order.number, 'Here is a clearer photograph of the tear.')).toMatchObject({ status: 'success' }); // 2: never arrives
    [, req] = await returnsOf(order.id);
    await asAdmin();
    await moveReturnAction({ returnId: req.id, to: 'APPROVED' });
    await moveReturnAction({ returnId: req.id, to: 'CLOSED' });

    asOwner(user.id);
    expect(await ask(order.number, 'The courier came back; the piece is ready to go now.')).toMatchObject({ status: 'success' }); // 3: arrives
    [, , req] = await returnsOf(order.id);
    await asAdmin();
    await moveReturnAction({ returnId: req.id, to: 'APPROVED' });
    expect(await moveReturnAction({ returnId: req.id, to: 'RECEIVED', returnToStock: true })).toMatchObject({ ok: true });
    await moveReturnAction({ returnId: req.id, to: 'CLOSED' });
    expect(await stockOf(piece.id)).toBe(1);

    asOwner(user.id);
    expect(await ask(order.number, 'A fourth request, after the piece came back.')).toMatchObject({ status: 'error' }); // 4: refused
    expect((await returnsOf(order.id)).map((r) => r.status)).toEqual(['REJECTED', 'CLOSED', 'CLOSED']);
    expect(await stockOf(piece.id)).toBe(1);
  });

  it('a refund still attaches to a received return, and does not reopen the door', async () => {
    const { order, first } = await received(false);
    await asAdmin();
    const refunded = await recordManualRefundAction({
      orderNumber: order.number,
      amount: '1000',
      reason: 'Partial refund after the return',
      reference: 'UTR-ONCE-1',
      returnRequestId: first.id,
    });
    expect(refunded).toMatchObject({ ok: true });
    asOwner(order.userId!);
    expect(await ask(order.number, 'Trying to open another after a partial refund.')).toMatchObject({ status: 'error' });
  });
});

describe('refund and return history is protected from deletion', () => {
  it('an order that has a refund cannot be deleted, and the refund survives the attempt', async () => {
    const order = await makeOrder({ status: 'DELIVERED', paymentMethod: 'COD' });
    await asAdmin();
    await recordManualRefundAction({ orderNumber: order.number, amount: '100', reason: 'goodwill', reference: 'UTR-KEEP-1' });
    const refund = await prisma.refund.findFirstOrThrow({ where: { orderId: order.id } });

    await expect(prisma.order.delete({ where: { id: order.id } })).rejects.toThrow();
    expect(await prisma.refund.findUnique({ where: { id: refund.id } })).not.toBeNull();
    expect(await prisma.order.findUnique({ where: { id: order.id } })).not.toBeNull();
  });

  it('an order that has a return cannot be deleted either', async () => {
    const user = await asCustomer();
    const order = await deliveredOrder(user.id);
    await ask(order.number);
    await expect(prisma.order.delete({ where: { id: order.id } })).rejects.toThrow();
    expect(await returnsOf(order.id)).toHaveLength(1);
  });

  it('an order with neither can still be deleted (the restriction is only on financial history)', async () => {
    const plain = await makeOrder({ status: 'DELIVERED', paymentMethod: 'COD' });
    await expect(prisma.order.delete({ where: { id: plain.id } })).resolves.toBeTruthy();
  });

  it('deleting a return request keeps the refund that named it', async () => {
    const { order, first } = await received(false);
    await asAdmin();
    await recordManualRefundAction({
      orderNumber: order.number,
      amount: '500',
      reason: 'Return, less postage',
      reference: 'UTR-KEEP-2',
      returnRequestId: first.id,
    });
    await prisma.returnRequest.delete({ where: { id: first.id } });
    const refund = await prisma.refund.findFirstOrThrow({ where: { orderId: order.id } });
    expect(refund.returnRequestId).toBeNull();
    expect(refund.amount).toBe(50_000);
  });
});
