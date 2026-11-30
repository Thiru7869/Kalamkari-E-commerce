'use server';

import { revalidatePath } from 'next/cache';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { auth } from '@/auth';
import { notifyEnquiry } from '@/lib/mail';
import { limitByIp, limitByKey, RATE_LIMITED_MESSAGE } from '@/lib/rate-limit';
import {
  enquirySchema,
  newsletterSchema,
  reviewSchema,
} from '@/lib/validation';

// FormState and initialFormState live in lib/form-state.ts: a 'use server'
// module may only export async functions, and a single non-function export
// breaks every action in the graph.
import type { FormState } from '@/lib/form-state';

function fieldErrors(error: import('zod').ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path[0];
    if (typeof key === 'string' && !out[key]) out[key] = issue.message;
  }
  return out;
}

/* -------------------------------------------------------------------------- */

export async function submitEnquiry(_prev: FormState, formData: FormData): Promise<FormState> {
  // Every accepted enquiry emails the store and the sender, so an open form is
  // an open mail relay. Checked before anything is parsed or stored.
  if (!(await limitByIp('enquiry')).ok) {
    return { status: 'error', message: RATE_LIMITED_MESSAGE };
  }

  const parsed = enquirySchema.safeParse(Object.fromEntries(formData));

  if (!parsed.success) {
    return {
      status: 'error',
      message: 'Please check the highlighted fields.',
      errors: fieldErrors(parsed.error),
    };
  }

  // Honeypot filled — accept silently so the bot does not learn anything.
  if (parsed.data.website) return { status: 'success', message: 'Thank you — we will be in touch.' };

  const enquiry = await prisma.enquiry.create({
    data: {
      name: parsed.data.name,
      email: parsed.data.email,
      phone: parsed.data.phone || null,
      subject: parsed.data.subject,
      message: parsed.data.message,
    },
  });

  // The store has no reason to sit refreshing /admin. Notification failures are
  // swallowed inside the mail layer: the enquiry is already saved, and telling
  // the visitor it failed would be both untrue and useless to them.
  await notifyEnquiry({
    name: enquiry.name,
    email: enquiry.email,
    phone: enquiry.phone,
    subject: enquiry.subject,
    message: enquiry.message,
  });

  return {
    status: 'success',
    message:
      'Thank you. Your message has reached the store — someone will reply, usually within a day or two.',
  };
}

/* -------------------------------------------------------------------------- */

export async function subscribeNewsletter(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  if (!(await limitByIp('newsletter')).ok) {
    return { status: 'error', message: RATE_LIMITED_MESSAGE };
  }

  const parsed = newsletterSchema.safeParse(Object.fromEntries(formData));

  if (!parsed.success) {
    return { status: 'error', message: 'Please enter a valid email address.' };
  }
  if (parsed.data.website) return { status: 'success', message: 'Thank you.' };

  // Idempotent: re-subscribing is not an error the visitor needs to see.
  await prisma.newsletterSubscriber.upsert({
    where: { email: parsed.data.email },
    update: {},
    create: { email: parsed.data.email },
  });

  return { status: 'success', message: 'Thank you. We write rarely, and only about the work.' };
}

/* -------------------------------------------------------------------------- */

export async function submitReview(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await auth();
  if (!session?.user?.id) {
    return { status: 'error', message: 'Please sign in to leave a review.' };
  }

  if (!(await limitByKey('review', session.user.id)).ok) {
    return { status: 'error', message: RATE_LIMITED_MESSAGE };
  }

  const parsed = reviewSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) {
    return {
      status: 'error',
      message: 'Please check the highlighted fields.',
      errors: fieldErrors(parsed.error),
    };
  }

  const userId = session.user.id;
  const { productId, rating, title, body } = parsed.data;

  const product = await prisma.product.findUnique({
    where: { id: productId },
    select: { slug: true },
  });
  if (!product) return { status: 'error', message: 'That piece is no longer listed.' };

  const existing = await prisma.review.findUnique({
    where: { productId_userId: { productId, userId } },
  });
  if (existing) {
    return { status: 'error', message: 'You have already reviewed this piece.' };
  }

  // Reviews are restricted to people who actually received the piece. On a
  // one-of-one catalogue an unverified review is close to worthless — there is
  // only ever one buyer, so "someone who owns this" is the only voice that can
  // say anything about it that the product page does not already say.
  const purchased = await prisma.orderItem.findFirst({
    where: { productId, order: { userId, status: 'DELIVERED' } },
    select: { id: true },
  });

  if (!purchased) {
    return {
      status: 'error',
      message:
        'Reviews are written by the person the piece went to. Once your order is marked delivered, this opens up.',
    };
  }

  // Two submissions racing past the `existing` check above (a double click on
  // a slow connection) meet the unique index on (productId, userId); the
  // loser gets the same answer as a later duplicate instead of an error page.
  try {
    await prisma.$transaction([
    prisma.review.create({
      data: {
        productId,
        userId,
        rating,
        title: title || null,
        body,
        verified: true,
      },
    }),
    // Denormalised aggregates, kept in the same transaction as the write that
    // invalidates them.
    prisma.product.update({
      where: { id: productId },
      data: { ratingSum: { increment: rating }, ratingCount: { increment: 1 } },
    }),
    ]);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return { status: 'error', message: 'You have already reviewed this piece.' };
    }
    throw error;
  }

  // The product page is ISR with a 300s window; without this the confirmation
  // below would be untrue for up to five minutes.
  revalidatePath(`/product/${product.slug}`);

  return { status: 'success', message: 'Thank you for writing. Your review is now published.' };
}
