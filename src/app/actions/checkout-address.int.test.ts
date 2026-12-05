import { describe, expect, it } from 'vitest';
import { prisma } from '@/lib/prisma';
import { addToCart } from '@/app/actions/cart';
import { placeOrder } from '@/app/actions/checkout';
import { MAX_SAVED_ADDRESSES } from '@/lib/address-match';
import { testState, TestRedirect } from '@/test/state';
import { makeProduct, makeUser } from '@/test/fixtures';

/** What "Save this address" leaves in the address book across several orders. */

async function order(userId: string, over: Record<string, string> = {}) {
  testState.session = { user: { id: userId, role: 'CUSTOMER' } };
  const product = await makeProduct({ stock: 5 });
  expect((await addToCart(product.id, 1)).ok).toBe(true);
  const form = new FormData();
  const fields = {
    fullName: 'Asha Rao',
    email: `asha-${userId}@example.test`,
    phone: '9876543210',
    line1: '12 Temple Street',
    city: 'Srikalahasti',
    state: 'Andhra Pradesh',
    postalCode: '517644',
    country: 'India',
    paymentMethod: 'COD',
    saveAddress: 'on',
    ...over,
  };
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  await expect(placeOrder({ status: 'idle' }, form)).rejects.toBeInstanceOf(TestRedirect);
}

const saved = (userId: string) => prisma.address.count({ where: { userId } });

describe('saving the address at checkout', () => {
  it('keeps one copy of an address used twice, and adds a different one', async () => {
    const user = await makeUser();
    await order(user.id);
    await order(user.id, { line1: '12  TEMPLE street ' });
    expect(await saved(user.id)).toBe(1);
    await order(user.id, { line1: '40 Car Street' });
    expect(await saved(user.id)).toBe(2);
  });

  it('places the order but saves nothing more once the book is full', async () => {
    const user = await makeUser();
    await prisma.address.createMany({
      data: Array.from({ length: MAX_SAVED_ADDRESSES }, (_, i) => ({
        userId: user.id, fullName: 'Asha Rao', phone: '9876543210', line1: `${i} Old Street`,
        city: 'Srikalahasti', state: 'Andhra Pradesh', postalCode: '517644',
      })),
    });
    await order(user.id);
    expect(await saved(user.id)).toBe(MAX_SAVED_ADDRESSES);
    expect(await prisma.order.count({ where: { userId: user.id } })).toBe(1);
  });
});
