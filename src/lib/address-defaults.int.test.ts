import { describe, expect, it } from 'vitest';
import { prisma } from '@/lib/prisma';
import { testState } from '@/test/state';
import { makeUser } from '@/test/fixtures';
import { deleteAddress, setDefaultAddress } from '@/app/actions/account';

/**
 * The positive path of the address book's default: authorisation.int.test.ts
 * covers who may NOT touch an address, this covers what happens when the owner does.
 */

const as = (user: { id: string }) => {
  testState.session = { user: { id: user.id, role: 'CUSTOMER' } };
};

const address = (userId: string, line1: string, isDefault: boolean) =>
  prisma.address.create({
    data: {
      userId,
      fullName: 'Test Customer',
      phone: '9876543210',
      line1,
      city: 'Srikalahasti',
      state: 'Andhra Pradesh',
      postalCode: '517644',
      isDefault,
    },
  });

const defaults = async (userId: string) =>
  (await prisma.address.findMany({ where: { userId, isDefault: true }, select: { line1: true } })).map((a) => a.line1);

describe('the default address', () => {
  it('moves to the address the owner picks, and exactly one stays default', async () => {
    const owner = await makeUser();
    await address(owner.id, '1 First Street', true);
    const second = await address(owner.id, '2 Second Street', false);
    as(owner);

    expect(await setDefaultAddress(second.id)).toEqual({ ok: true });
    expect(await defaults(owner.id)).toEqual(['2 Second Street']);
  });

  it('does not touch another customer’s default', async () => {
    const owner = await makeUser();
    const other = await makeUser();
    await address(other.id, '9 Other Road', true);
    const mine = await address(owner.id, '3 Third Street', false);
    as(owner);

    expect(await setDefaultAddress(mine.id)).toEqual({ ok: true });
    expect(await defaults(other.id)).toEqual(['9 Other Road']);
  });

  it('removing the default hands it to a remaining address', async () => {
    const owner = await makeUser();
    const first = await address(owner.id, '1 First Street', true);
    await address(owner.id, '2 Second Street', false);
    as(owner);

    expect(await deleteAddress(first.id)).toEqual({ ok: true });
    expect(await defaults(owner.id)).toEqual(['2 Second Street']);
  });
});
