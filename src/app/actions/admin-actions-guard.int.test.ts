import { describe, expect, it } from 'vitest';
import { prisma } from '@/lib/prisma';
import { testState } from '@/test/state';
import { makeOrder, makeProduct, makeUser } from '@/test/fixtures';
import {
  markEnquiryHandled,
  setCommissionStatus,
  setProductStatus,
  setProductStock,
  updateOrderStatus,
  updateShipping,
} from '@/app/actions/admin';
import { ADMIN_DENIED_MESSAGE, ADMIN_RATE_LIMITED_MESSAGE } from '@/lib/admin-guard';
import { LIMITS as RATE_LIMITS } from '@/lib/rate-limit-core';

/**
 * The admin actions in `actions/admin.ts` share the guard the newer admin
 * actions use: the role is checked first, and an admin writing faster than a
 * person can is stopped. Both happen before anything is read or written.
 */

const as = async (role: 'ADMIN' | 'CUSTOMER') => {
  const user = await makeUser(role);
  testState.session = { user: { id: user.id, role } };
  return user;
};

describe('authorisation on every admin action', () => {
  it('refuses a visitor who is not signed in, and a customer, and changes nothing', async () => {
    const order = await makeOrder({ status: 'CONFIRMED', paymentMethod: 'COD' });
    const piece = await makeProduct({ stock: 3 });
    const attempts = () => [
      () => updateOrderStatus(order.number, 'SHIPPED'),
      () => updateShipping(order.number, 'Courier', 'TRACK1'),
      () => setCommissionStatus('x', 'ACCEPTED'),
      () => markEnquiryHandled('x', true),
      () => setProductStatus(piece.id, 'ARCHIVED'),
      () => setProductStock(piece.id, 99),
    ];

    for (const role of [null, 'CUSTOMER'] as const) {
      if (role) await as(role);
      else testState.session = null;
      for (const attempt of attempts()) {
        expect(await attempt()).toEqual({ ok: false, error: ADMIN_DENIED_MESSAGE });
      }
    }

    const after = await prisma.order.findUniqueOrThrow({ where: { id: order.id } });
    expect(after).toMatchObject({ status: 'CONFIRMED', courier: null, trackingNumber: null });
    expect(await prisma.product.findUniqueOrThrow({ where: { id: piece.id } })).toMatchObject({ stock: 3, status: 'ACTIVE' });
  });

  it('still lets an admin through', async () => {
    const order = await makeOrder({ status: 'CONFIRMED', paymentMethod: 'COD' });
    await as('ADMIN');
    expect(await updateShipping(order.number, 'BlueDart', 'AWB123')).toMatchObject({ ok: true });
    expect(await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).toMatchObject({
      courier: 'BlueDart',
      trackingNumber: 'AWB123',
    });
  });
});

describe('the admin write rate limit', () => {
  it('stops an admin past the limit before anything is written, and says why', async () => {
    const order = await makeOrder({ status: 'CONFIRMED', paymentMethod: 'COD' });
    await as('ADMIN');
    const { limit } = RATE_LIMITS.adminWrite;

    for (let i = 0; i < limit; i += 1) {
      const result = await updateShipping(order.number, 'Courier', `TRACK-${i}`);
      expect(result, `call ${i + 1} of ${limit}`).toMatchObject({ ok: true });
    }

    const over = await updateShipping(order.number, 'Courier', 'TRACK-OVER');
    expect(over).toEqual({ ok: false, error: ADMIN_RATE_LIMITED_MESSAGE });
    expect((await prisma.order.findUniqueOrThrow({ where: { id: order.id } })).trackingNumber).toBe(`TRACK-${limit - 1}`);

    // One budget across the file's actions, not one per action.
    expect(await markEnquiryHandled('anything', true)).toEqual({ ok: false, error: ADMIN_RATE_LIMITED_MESSAGE });
  });

  it('counts each admin separately', async () => {
    const order = await makeOrder({ status: 'CONFIRMED', paymentMethod: 'COD' });
    await as('ADMIN');
    for (let i = 0; i < RATE_LIMITS.adminWrite.limit; i += 1) await updateShipping(order.number, 'C', `T${i}`);
    expect(await updateShipping(order.number, 'C', 'blocked')).toMatchObject({ ok: false });

    await as('ADMIN'); // a different account
    expect(await updateShipping(order.number, 'C', 'other-admin')).toMatchObject({ ok: true });
  });

  it('does not spend an admin’s budget on a customer’s refused attempts', async () => {
    const order = await makeOrder({ status: 'CONFIRMED', paymentMethod: 'COD' });
    const customer = await as('CUSTOMER');
    for (let i = 0; i < RATE_LIMITS.adminWrite.limit + 5; i += 1) await updateShipping(order.number, 'C', 'x');
    // Same user id, now promoted: nothing was counted against it while it was a customer.
    await prisma.user.update({ where: { id: customer.id }, data: { role: 'ADMIN' } });
    testState.session = { user: { id: customer.id, role: 'ADMIN' } };
    expect(await updateShipping(order.number, 'C', 'first-real-write')).toMatchObject({ ok: true });
  });
});
