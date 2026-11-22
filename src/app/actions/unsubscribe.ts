'use server';

import { prisma } from '@/lib/prisma';
import { getAuthSecret } from '@/lib/env';
import { log } from '@/lib/log';
import { limitByIp, RATE_LIMITED_MESSAGE } from '@/lib/rate-limit';
import { readUnsubscribe } from '@/lib/unsubscribe-token';
import type { FormState } from '@/lib/form-state';

/**
 * Withdraw from the newsletter by signed link, without signing in.
 *
 * Idempotent: the address is removed if it is there and the answer is the same
 * if it is not, so pressing the button twice, or following an old link, is
 * never an error, and the response cannot be used to learn who is subscribed.
 */
export async function unsubscribeByToken(_prev: FormState, formData: FormData): Promise<FormState> {
  if (!(await limitByIp('unsubscribe')).ok) {
    return { status: 'error', message: RATE_LIMITED_MESSAGE };
  }

  const email = readUnsubscribe(String(formData.get('token') ?? ''), getAuthSecret());
  if (!email) {
    return {
      status: 'error',
      message: 'That link is not valid. Use the link at the bottom of the email, or write to the store.',
    };
  }

  const removed = await prisma.newsletterSubscriber.deleteMany({
    where: { email: { equals: email, mode: 'insensitive' } },
  });
  log.info('newsletter.unsubscribed', { removed: removed.count });

  return { status: 'success', message: 'You have been unsubscribed. We will not write to you again.' };
}
