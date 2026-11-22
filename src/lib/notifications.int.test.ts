import { describe, expect, it } from 'vitest';
import { prisma } from '@/lib/prisma';
import { testState } from '@/test/state';
import { makeOrder, makeUser } from '@/test/fixtures';
import { updateOrderStatus, updateShipping } from '@/app/actions/admin';
import { cancelOrder } from '@/app/actions/account';
import { initialFormState } from '@/lib/form-state';

/**
 * Every state change a customer would care about sends them exactly one email,
 * a repeated click sends nothing more, and a mail host that is down never turns
 * a completed action into a failure.
 */

async function asAdmin() {
  const admin = await makeUser('ADMIN');
  testState.session = { user: { id: admin.id, role: 'ADMIN' } };
}
const mailTo = (order: { email: string }, pattern: RegExp) =>
  testState.sent.filter((m) => m.to === order.email && pattern.test(m.subject));

describe('order notifications', () => {
  it('dispatch emails the courier and tracking once, however often the button is pressed', async () => {
    const order = await makeOrder({ status: 'PACKED', paymentMethod: 'COD' });
    await asAdmin();
    await updateShipping(order.number, 'DTDC', 'TRK-778899');

    const results = await Promise.all([
      updateOrderStatus(order.number, 'SHIPPED'),
      updateOrderStatus(order.number, 'SHIPPED'),
      updateOrderStatus(order.number, 'SHIPPED'),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);

    const mail = mailTo(order, /is on its way/);
    expect(mail).toHaveLength(1);
    expect(mail[0].text).toContain('DTDC');
    expect(mail[0].text).toContain('TRK-778899');
  });

  it('delivery emails once and a second click is refused', async () => {
    const order = await makeOrder({ status: 'SHIPPED', paymentMethod: 'COD' });
    await asAdmin();
    expect((await updateOrderStatus(order.number, 'DELIVERED')).ok).toBe(true);
    expect((await updateOrderStatus(order.number, 'DELIVERED')).ok).toBe(false);
    expect(mailTo(order, /delivered/i)).toHaveLength(1);
  });

  it('cancellation by an admin emails once, and says a refund is due only when one is', async () => {
    const paid = await makeOrder({ status: 'CONFIRMED', paymentStatus: 'PAID', paymentMethod: 'RAZORPAY', razorpayOrderId: 'order_n1' });
    const unpaid = await makeOrder({ status: 'CONFIRMED', paymentMethod: 'COD' });
    await asAdmin();

    await Promise.all([updateOrderStatus(paid.number, 'CANCELLED'), updateOrderStatus(paid.number, 'CANCELLED')]);
    await updateOrderStatus(unpaid.number, 'CANCELLED');

    const paidMail = mailTo(paid, /cancelled/);
    expect(paidMail).toHaveLength(1);
    expect(paidMail[0].text).toContain('a refund is due');
    const unpaidMail = mailTo(unpaid, /cancelled/);
    expect(unpaidMail).toHaveLength(1);
    expect(unpaidMail[0].text).toContain('Nothing was charged');
  });

  it('cancellation by the customer emails once on a double submit', async () => {
    const user = await makeUser();
    const order = await makeOrder({ status: 'CONFIRMED', paymentMethod: 'COD', userId: user.id });
    testState.session = { user: { id: user.id, role: 'CUSTOMER' } };
    const form = () => {
      const f = new FormData();
      f.set('number', order.number);
      return f;
    };
    await Promise.all([cancelOrder(initialFormState, form()), cancelOrder(initialFormState, form())]);
    expect(mailTo(order, /cancelled/)).toHaveLength(1);
  });

  it('a mail host that is down fails nothing: the order still moves and the timeline is written', async () => {
    const order = await makeOrder({ status: 'PACKED', paymentMethod: 'COD' });
    await asAdmin();
    await updateShipping(order.number, 'DTDC', 'TRK-1');
    testState.mailFails = true;

    expect(await updateOrderStatus(order.number, 'SHIPPED')).toMatchObject({ ok: true });
    expect((await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).status).toBe('SHIPPED');
    expect(await prisma.orderEvent.count({ where: { orderId: order.id, status: 'SHIPPED' } })).toBe(1);
  });
});
