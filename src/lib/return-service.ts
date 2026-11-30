import 'server-only';

import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { log } from '@/lib/log';
import { canMoveReturn, returnEligibility, returnLabel } from '@/lib/returns';
import { notifyReturnDecision, notifyReturnRequested } from '@/lib/mail';
import { site } from '@/content/site';

/**
 * The return lifecycle.
 *
 * A request is opened by the customer; everything after is the store's. Every
 * move is a conditional update on the status that was validated, so two admins
 * clicking at once cannot both win, and the things that must happen once — the
 * piece going back on sale, the customer's email — ride on the winner.
 *
 * "At most one open request per order" is enforced by a partial unique index in
 * the migration, not by a check here: two simultaneous requests would both pass
 * a read-then-insert check.
 *
 * So is "a piece comes back once": at most one request per order ever reaches
 * RECEIVED (`ReturnRequest_one_received_per_order`). Closing a received return
 * frees the order for another *open* request in the table, but that request can
 * never be received, so it can never put the same piece back on sale a second
 * time. `openReturn` refuses it up front so the customer is told straight away.
 */

export type OpenReturnResult =
  | { ok: true; id: string }
  | {
      ok: false;
      reason: 'not-found' | 'not-delivered' | 'window-closed' | 'already-open' | 'already-returned';
      days: number;
    };

export async function openReturn(params: {
  orderNumber: string;
  /**
   * The owner's id, or `null` for a guest order. A guest caller must already
   * have proved access with the signed order cookie (`guest-orders.ts`); `null`
   * then matches only orders that belong to no account, so a guest grant can
   * never open a return on an account holder's order.
   */
  userId: string | null;
  reason: string;
}): Promise<OpenReturnResult> {
  const days = site.shipping.returnWindowDays;
  const order = await prisma.order.findFirst({
    where: { number: params.orderNumber, userId: params.userId },
    select: {
      id: true,
      number: true,
      email: true,
      status: true,
      deliveredAt: true,
      // Has a piece already come back on this order? Then there is nothing left to return.
      returns: { where: { receivedAt: { not: null } }, select: { id: true }, take: 1 },
    },
  });
  if (!order) return { ok: false, reason: 'not-found', days };

  const eligible = returnEligibility({ ...order, pieceReceived: order.returns.length > 0 });
  if (!eligible.ok) return { ok: false, reason: eligible.reason, days };

  let created: { id: string };
  try {
    created = await prisma.$transaction(async (tx) => {
      const request = await tx.returnRequest.create({
        data: { orderId: order.id, reason: params.reason },
        select: { id: true },
      });
      await tx.orderEvent.create({
        data: {
          orderId: order.id,
          status: order.status,
          message: `Return requested by the customer — ${params.reason}`,
        },
      });
      return request;
    });
  } catch (error) {
    // The partial unique index: this order already has a live request.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return { ok: false, reason: 'already-open', days };
    }
    throw error;
  }

  log.info('return.requested', { order: order.number, return: created.id });
  await notifyReturnRequested({ number: order.number, email: order.email }, params.reason);
  return { ok: true, id: created.id };
}

export type MoveReturnResult =
  | { ok: true; to: string; stockReturned: boolean }
  | { ok: false; error: string };

const ALREADY_RECEIVED =
  'A piece has already been received back on this order, so nothing more can be received, or put back on sale, against it.';

type MoveOutcome =
  | { ok: false; error: string }
  | {
      ok: true;
      order: {
        id: string;
        number: string;
        email: string;
        status: string;
        items: { productId: string | null; quantity: number }[];
      };
      stockReturned: boolean;
    };

export async function moveReturn(params: {
  returnId: string;
  to: string;
  adminNote?: string | null;
  /** On RECEIVED only: put the piece back on sale. */
  returnToStock?: boolean;
}): Promise<MoveReturnResult> {
  const note = params.adminNote?.trim() || null;
  if (params.to === 'REJECTED' && !note) {
    return { ok: false, error: 'Say why the return is not accepted — the customer will read it.' };
  }

  let outcome: MoveOutcome;
  try {
    outcome = await prisma.$transaction(async (tx) => {
      const request = await tx.returnRequest.findUnique({
        where: { id: params.returnId },
        include: {
          order: {
            select: {
              id: true,
              number: true,
              email: true,
              status: true,
              items: { select: { productId: true, quantity: true } },
            },
          },
        },
      });
      if (!request) return { ok: false as const, error: 'Return not found.' };

      if (!canMoveReturn(request.status, params.to)) {
        return {
          ok: false as const,
          error: `A return that is ${returnLabel(request.status).toLowerCase()} cannot be moved to ${returnLabel(params.to).toLowerCase()}.`,
        };
      }

      // A piece comes back once. Stock goes up when a received return is marked as
      // saleable, so a second received return on the same order would put the same
      // piece on sale again. Said plainly here; the database enforces it too.
      if (params.to === 'RECEIVED') {
        const earlier = await tx.returnRequest.findFirst({
          where: { orderId: request.orderId, receivedAt: { not: null }, id: { not: request.id } },
          select: { id: true },
        });
        if (earlier) return { ok: false as const, error: ALREADY_RECEIVED };
      }

      const now = new Date();
      const toStock = params.to === 'RECEIVED' && params.returnToStock === true;
      const claim = await tx.returnRequest.updateMany({
        where: { id: request.id, status: request.status },
        data: {
          status: params.to,
          ...(note ? { adminNote: note } : {}),
          ...(params.to === 'APPROVED' || params.to === 'REJECTED' ? { decidedAt: now } : {}),
          ...(params.to === 'RECEIVED' ? { receivedAt: now, returnToStock: toStock } : {}),
        },
      });
      if (claim.count === 0) {
        return { ok: false as const, error: 'Somebody changed this return just now. Reload and look again.' };
      }

      // Only the winner gets here: the piece goes back on sale exactly once.
      if (toStock) {
        const lines = request.order.items
          .filter((item): item is { productId: string; quantity: number } => Boolean(item.productId))
          .sort((a, b) => a.productId.localeCompare(b.productId));
        for (const line of lines) {
          await tx.product.update({
            where: { id: line.productId },
            data: { stock: { increment: line.quantity } },
          });
        }
      }

      await tx.orderEvent.create({
        data: {
          orderId: request.order.id,
          status: request.order.status,
          message: `Return ${returnLabel(params.to).toLowerCase()}${toStock ? '; the piece has gone back into the catalogue' : ''}.`,
        },
      });

      return { ok: true as const, order: request.order, stockReturned: toStock };
    });
  } catch (error) {
    // The partial unique index on received requests: another return on this order
    // was received first, in a race the check inside the transaction could not see.
    // The whole transaction is rolled back, so no stock has been put back.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return { ok: false, error: ALREADY_RECEIVED };
    }
    throw error;
  }

  if (!outcome.ok) return outcome;

  log.info('return.moved', { order: outcome.order.number, return: params.returnId, to: params.to });

  if (params.to === 'APPROVED' || params.to === 'REJECTED' || params.to === 'RECEIVED') {
    await notifyReturnDecision(
      { number: outcome.order.number, email: outcome.order.email },
      params.to,
      note,
    );
  }
  return { ok: true, to: params.to, stockReturned: outcome.stockReturned };
}
