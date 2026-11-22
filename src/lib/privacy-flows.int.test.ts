import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { prisma } from '@/lib/prisma';
import { testState, TestRedirect } from '@/test/state';
import { makeOrder, makeUser } from '@/test/fixtures';
import { unsubscribeByToken } from '@/app/actions/unsubscribe';
import { lookupOrder } from '@/app/actions/track-order';
import { subscribeNewsletter } from '@/app/actions/forms';
import { GET as exportSubscribers } from '@/app/admin/newsletter/export/route';
import { hasOrderAccess } from '@/lib/order-access';
import { signUnsubscribe, readUnsubscribe } from '@/lib/unsubscribe-token';
import { getAuthSecret } from '@/lib/env';
import { initialFormState } from '@/lib/form-state';

const tag = () => randomBytes(4).toString('hex');
const subscribe = (email: string) => prisma.newsletterSubscriber.create({ data: { email } });
const token = (email: string) => signUnsubscribe(email, getAuthSecret());

const unsubscribe = (t: string) => {
  const form = new FormData();
  form.set('token', t);
  return unsubscribeByToken(initialFormState, form);
};

describe('newsletter unsubscribe', () => {
  it('removes the subscriber the link names, and only that one', async () => {
    const leaving = `leave-${tag()}@example.test`;
    const staying = `stay-${tag()}@example.test`;
    await subscribe(leaving);
    await subscribe(staying);

    expect(await unsubscribe(token(leaving))).toMatchObject({ status: 'success' });

    expect(await prisma.newsletterSubscriber.count({ where: { email: leaving } })).toBe(0);
    expect(await prisma.newsletterSubscriber.count({ where: { email: staying } })).toBe(1);
  });

  it('is idempotent: pressing it again, or following an old link, is the same answer and changes nothing else', async () => {
    const email = `again-${tag()}@example.test`;
    const bystander = `by-${tag()}@example.test`;
    await subscribe(email);
    await subscribe(bystander);

    const first = await unsubscribe(token(email));
    const second = await unsubscribe(token(email));
    const neverSubscribed = await unsubscribe(token(`nobody-${tag()}@example.test`));

    // The same answer whether or not the address was on the list: the link
    // cannot be used to find out who is.
    expect(second).toEqual(first);
    expect(neverSubscribed).toEqual(first);
    expect(await prisma.newsletterSubscriber.count({ where: { email: bystander } })).toBe(1);
  });

  it('finds the subscriber whatever case the address was stored in', async () => {
    const email = `Mixed.Case-${tag()}@Example.test`;
    await subscribe(email);
    expect(await unsubscribe(token(email))).toMatchObject({ status: 'success' });
    expect(await prisma.newsletterSubscriber.count({ where: { email: { equals: email, mode: 'insensitive' } } })).toBe(0);
  });

  it('refuses a forged, swapped or missing token and deletes nothing', async () => {
    const victim = `victim-${tag()}@example.test`;
    await subscribe(victim);
    const [version, , signature] = token(victim).split('.');
    const swapped = [version, Buffer.from(victim).toString('base64url') + 'x', signature].join('.');

    for (const bad of ['', 'nonsense', swapped, signUnsubscribe(victim, 'not-the-real-secret-not-the-real-secret')]) {
      expect(await unsubscribe(bad)).toMatchObject({ status: 'error' });
    }
    expect(await prisma.newsletterSubscriber.count({ where: { email: victim } })).toBe(1);
  });

  it('is rate limited per address', async () => {
    const results: string[] = [];
    for (let i = 0; i < 22; i += 1) results.push((await unsubscribe('bad')).message ?? '');
    expect(results.slice(0, 20).every((m) => m.includes('not valid'))).toBe(true);
    expect(results[20]).toContain('Too many');
  });

  it('subscribing still works and is itself idempotent', async () => {
    const email = `new-${tag()}@example.test`;
    const form = () => {
      const f = new FormData();
      f.set('email', email);
      return f;
    };
    expect(await subscribeNewsletter(initialFormState, form())).toMatchObject({ status: 'success' });
    expect(await subscribeNewsletter(initialFormState, form())).toMatchObject({ status: 'success' });
    expect(await prisma.newsletterSubscriber.count({ where: { email } })).toBe(1);
  });
});

describe('the subscribers export', () => {
  it('is refused to anonymous visitors and to customers, with nothing in the body', async () => {
    await subscribe(`secret-${tag()}@example.test`);
    const customer = await makeUser('CUSTOMER');

    for (const session of [null, { user: { id: customer.id, role: 'CUSTOMER' } }]) {
      testState.session = session;
      const response = await exportSubscribers();
      expect(response.status).toBe(403);
      const text = await response.text();
      expect(text).not.toContain('@example.test');
      expect(response.headers.get('content-type')).not.toContain('csv');
    }
  });

  it('gives an administrator a CSV with each address and a working personal unsubscribe link', async () => {
    const email = `list-${tag()}@example.test`;
    await subscribe(email);
    const admin = await makeUser('ADMIN');
    testState.session = { user: { id: admin.id, role: 'ADMIN' } };

    const response = await exportSubscribers();
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/csv');
    expect(response.headers.get('content-disposition')).toContain('attachment');
    expect(response.headers.get('cache-control')).toBe('private, no-store');

    const csv = await response.text();
    const [header, ...rows] = csv.trim().split('\r\n');
    expect(header).toBe('"email","subscribed_at","unsubscribe_url"');
    const row = rows.find((r) => r.includes(email))!;
    expect(row).toBeTruthy();

    const url = row.split(',').pop()!.replace(/"/g, '');
    const t = new URL(url).searchParams.get('t');
    expect(readUnsubscribe(t, getAuthSecret())).toBe(email.toLowerCase());
  });

  it('writes a hostile address as text, not as a formula', async () => {
    const admin = await makeUser('ADMIN');
    testState.session = { user: { id: admin.id, role: 'ADMIN' } };
    await prisma.newsletterSubscriber.create({ data: { email: '=HYPERLINK("http://evil.example","click")@x.in' } });

    const csv = await (await exportSubscribers()).text();
    expect(csv).toContain(`"'=HYPERLINK(""http://evil.example"",""click"")@x.in"`);
    expect(csv).not.toMatch(/(^|,)"=HYPERLINK/m);
  });
});

describe('guest order tracking', () => {
  const lookup = async (number: string, email: string) => {
    const form = new FormData();
    form.set('number', number);
    form.set('email', email);
    try {
      return { state: await lookupOrder(initialFormState, form), redirect: null as string | null };
    } catch (error) {
      if (error instanceof TestRedirect) return { state: null, redirect: error.url };
      throw error;
    }
  };

  it('on a match, grants access and redirects to a URL that carries the reference and no email', async () => {
    const order = await makeOrder({ status: 'CONFIRMED', paymentMethod: 'COD' });
    expect(await hasOrderAccess(order.number)).toBe(false);

    const { redirect } = await lookup(order.number.toLowerCase(), order.email);
    expect(redirect).toBe(`/orders/track?number=${order.number}`);
    expect(redirect).not.toMatch(/@|email/);
    expect(await hasOrderAccess(order.number)).toBe(true);
  });

  it('gives the same answer, and no access, for a wrong email and a wrong reference', async () => {
    const order = await makeOrder({ status: 'CONFIRMED', paymentMethod: 'COD' });
    const wrongEmail = await lookup(order.number, 'someone-else@example.test');
    const wrongNumber = await lookup('SVL-ZZZZZZZZ', order.email);

    expect(wrongEmail.state).toMatchObject({ status: 'error' });
    expect(wrongNumber.state).toEqual(wrongEmail.state);
    expect(await hasOrderAccess(order.number)).toBe(false);
  });

  it('one order’s access does not open another', async () => {
    const mine = await makeOrder({ status: 'CONFIRMED', paymentMethod: 'COD' });
    const theirs = await makeOrder({ status: 'CONFIRMED', paymentMethod: 'COD' });
    await lookup(mine.number, mine.email);
    expect(await hasOrderAccess(mine.number)).toBe(true);
    expect(await hasOrderAccess(theirs.number)).toBe(false);
  });

  it('is limited per order, so guessing emails for one reference stops', async () => {
    const order = await makeOrder({ status: 'CONFIRMED', paymentMethod: 'COD' });
    const answers: (string | undefined)[] = [];
    for (let i = 0; i < 12; i += 1) {
      testState.headers = { 'x-forwarded-for': `198.51.100.${i + 1}` }; // a different address each time
      answers.push((await lookup(order.number, `guess-${i}@example.test`)).state?.message);
    }
    expect(answers.slice(0, 10).every((m) => m?.includes('could not find'))).toBe(true);
    expect(answers[10]).toContain('Too many');
    // And the right pair is now refused too: the limit is on the reference, not the guess.
    expect((await lookup(order.number, order.email)).redirect).toBeNull();
  });
});
