import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { prisma } from '@/lib/prisma';
import { testState } from '@/test/state';
import { makeOrder, makeProduct, makeUser, orderOf, stockOf } from '@/test/fixtures';
import { cancelOrder, deleteAddress, saveAddress, setDefaultAddress, updateProfile } from '@/app/actions/account';
import {
  markEnquiryHandled,
  setCommissionStatus,
  setProductStatus,
  setProductStock,
  updateOrderStatus,
  updateShipping,
} from '@/app/actions/admin';
import { updateCommissionStatus } from '@/app/actions/forms';
import { initialFormState } from '@/lib/form-state';

/**
 * Who may do what, checked from outside: the actions are called as a stranger
 * and as a different customer would call them, and the database is read back.
 */

const tag = () => randomBytes(4).toString('hex');

const as = (user: { id: string; role?: string } | null) => {
  testState.session = user ? { user: { id: user.id, role: user.role ?? 'CUSTOMER' } } : null;
};

const addressForm = (over: Record<string, string> = {}) => {
  const form = new FormData();
  const fields: Record<string, string> = {
    fullName: 'Somebody Else',
    phone: '9876543210',
    line1: '99 Changed Street',
    city: 'Chennai',
    state: 'Tamil Nadu',
    postalCode: '600001',
    ...over,
  };
  for (const [k, v] of Object.entries(fields)) form.set(k, v);
  return form;
};

async function addressFor(userId: string, isDefault = false) {
  return prisma.address.create({
    data: { userId, fullName: 'Asha Rao', phone: '9876543210', line1: `${tag()} Temple Street`, city: 'Srikalahasti', state: 'Andhra Pradesh', postalCode: '517644', isDefault },
  });
}

describe("one customer cannot touch another's data", () => {
  it('cannot edit, default or delete another customer’s address', async () => {
    const owner = await makeUser();
    const intruder = await makeUser();
    const address = await addressFor(owner.id, true);
    const before = await prisma.address.findUniqueOrThrow({ where: { id: address.id } });
    as(intruder);

    const edit = await saveAddress(initialFormState, addressForm({ id: address.id }));
    expect(edit).toMatchObject({ status: 'error' });
    expect(await setDefaultAddress(address.id)).toMatchObject({ ok: false });
    expect(await deleteAddress(address.id)).toMatchObject({ ok: false });

    expect(await prisma.address.findUniqueOrThrow({ where: { id: address.id } })).toEqual(before);
    // And the intruder did not end up with it either.
    expect(await prisma.address.count({ where: { userId: intruder.id } })).toBe(0);
  });

  it('cannot cancel another customer’s order, and the piece stays sold', async () => {
    const owner = await makeUser();
    const intruder = await makeUser();
    const piece = await makeProduct({ stock: 1 });
    const order = await makeOrder({ status: 'CONFIRMED', paymentMethod: 'COD', userId: owner.id, lines: [{ productId: piece.id, quantity: 1 }] });
    await prisma.product.update({ where: { id: piece.id }, data: { stock: 0 } });
    as(intruder);

    const form = new FormData();
    form.set('number', order.number);
    expect(await cancelOrder(initialFormState, form)).toMatchObject({ status: 'error', message: 'That order is not on your account.' });

    expect((await orderOf(order.id)).status).toBe('CONFIRMED');
    expect(await stockOf(piece.id)).toBe(0);
    expect(testState.sent).toHaveLength(0);
  });

  it('cannot cancel an order that has no owner either (a guest’s is not up for grabs)', async () => {
    const guestOrder = await makeOrder({ status: 'CONFIRMED', paymentMethod: 'COD', userId: null });
    as(await makeUser());
    const form = new FormData();
    form.set('number', guestOrder.number);
    expect(await cancelOrder(initialFormState, form)).toMatchObject({ status: 'error' });
    expect((await orderOf(guestOrder.id)).status).toBe('CONFIRMED');
  });

  it('cannot change its own role by sending one: a profile save writes name and phone only', async () => {
    const user = await makeUser();
    as(user);
    const form = new FormData();
    form.set('name', 'Asha Rao');
    form.set('phone', '9876543210');
    form.set('role', 'ADMIN');
    await updateProfile(initialFormState, form);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).role).toBe('CUSTOMER');
  });

  it('every account action refuses a visitor who is not signed in', async () => {
    as(null);
    expect(await saveAddress(initialFormState, addressForm())).toMatchObject({ status: 'error' });
    expect(await setDefaultAddress('x')).toMatchObject({ ok: false });
    expect(await deleteAddress('x')).toMatchObject({ ok: false });
    const form = new FormData();
    form.set('number', 'SVL-AAAAAAAA');
    expect(await cancelOrder(initialFormState, form)).toMatchObject({ status: 'error' });
  });
});

describe('admin actions, called by people who are not administrators', () => {
  async function scene() {
    const piece = await makeProduct({ stock: 2 });
    const order = await makeOrder({ status: 'CONFIRMED', paymentMethod: 'COD' });
    const commission = await prisma.commissionRequest.create({ data: { name: 'A', email: `a-${tag()}@example.test`, pieceType: 'saree', brief: 'A border of peacocks.' } });
    const enquiry = await prisma.enquiry.create({ data: { name: 'A', email: `a-${tag()}@example.test`, subject: 'Hello there', message: 'A longer question here.' } });
    return { piece, order, commission, enquiry };
  }

  /** The admin actions answer `{ ok }`; the one in forms.ts answers a form state. */
  const refused = (r: object) =>
    ('ok' in r && r.ok === false) || ('status' in r && r.status === 'error');
  const succeeded = (r: object) =>
    ('ok' in r && r.ok === true) || ('status' in r && r.status === 'success');

  async function attemptEverything(s: Awaited<ReturnType<typeof scene>>) {
    return [
      await updateOrderStatus(s.order.number, 'CANCELLED'),
      await updateShipping(s.order.number, 'DTDC', 'TRK-1'),
      await setCommissionStatus(s.commission.id, 'DECLINED'),
      await markEnquiryHandled(s.enquiry.id, true),
      await setProductStatus(s.piece.id, 'ARCHIVED'),
      await setProductStock(s.piece.id, 999),
      await updateCommissionStatus(s.commission.id, 'DECLINED', 'hijacked'),
    ];
  }

  async function untouched(s: Awaited<ReturnType<typeof scene>>) {
    expect((await orderOf(s.order.id)).status).toBe('CONFIRMED');
    expect((await orderOf(s.order.id)).courier).toBeNull();
    expect((await prisma.commissionRequest.findUniqueOrThrow({ where: { id: s.commission.id } })).status).toBe('NEW');
    expect((await prisma.enquiry.findUniqueOrThrow({ where: { id: s.enquiry.id } })).handled).toBe(false);
    const piece = await prisma.product.findUniqueOrThrow({ where: { id: s.piece.id } });
    expect(piece.stock).toBe(2);
    expect(piece.status).not.toBe('ARCHIVED');
    expect(testState.sent).toHaveLength(0);
  }

  it('does nothing for an anonymous caller', async () => {
    const s = await scene();
    as(null);
    for (const result of await attemptEverything(s)) {
      expect(refused(result), JSON.stringify(result)).toBe(true);
    }
    await untouched(s);
  });

  it('does nothing for a signed-in customer', async () => {
    const s = await scene();
    as(await makeUser('CUSTOMER'));
    for (const result of await attemptEverything(s)) {
      expect(refused(result), JSON.stringify(result)).toBe(true);
    }
    await untouched(s);
  });

  it('an administrator can, so the refusals above are about the role and not a broken action', async () => {
    const s = await scene();
    as(await makeUser('ADMIN'));
    const results = await attemptEverything(s);
    expect(results.filter(succeeded).length).toBeGreaterThanOrEqual(5);
  });
});
