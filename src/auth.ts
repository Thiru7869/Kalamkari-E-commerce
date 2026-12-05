import NextAuth, { type DefaultSession } from 'next-auth';
import { PrismaAdapter } from '@auth/prisma-adapter';
import Google from 'next-auth/providers/google';
import Nodemailer from 'next-auth/providers/nodemailer';
import { prisma } from '@/lib/prisma';
import { assertSignInAllowed } from '@/lib/rate-limit';
import { log } from '@/lib/log';
import { googleEmailIsVerified, MAGIC_LINK_MAX_AGE_SECONDS } from '@/lib/auth-policy';

declare module 'next-auth' {
  interface Session {
    user: {
      id: string;
      role: string;
    } & DefaultSession['user'];
  }
  interface User {
    role?: string;
  }
}

// Auth.js rewrites every request to this origin when set. A localhost value
// copied from a local `.env` into Vercel would break sign-in, so drop it there.
if (process.env.VERCEL) {
  for (const name of ['NEXTAUTH_URL', 'AUTH_URL']) {
    if (/\/\/(localhost|127\.)/.test(process.env[name] ?? '')) delete process.env[name];
  }
}

const hasGoogle = Boolean(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET);
const hasSmtp = Boolean(process.env.EMAIL_SERVER_HOST);

/**
 * Email sign-in.
 *
 * With SMTP configured this behaves normally. Without it — the default state of
 * a fresh clone — the link is written to the server console instead, so the
 * whole authenticated half of the site is testable locally with no mail
 * account. This override is refused outright in production, because a silently
 * console-logged sign-in link there would be a live account-takeover vector.
 */
const smtpServer = hasSmtp
  ? {
      host: process.env.EMAIL_SERVER_HOST,
      port: Number(process.env.EMAIL_SERVER_PORT ?? 587),
      auth: {
        user: process.env.EMAIL_SERVER_USER,
        pass: process.env.EMAIL_SERVER_PASSWORD,
      },
    }
  : // Never dialled when sendVerificationRequest is overridden below.
    { host: 'localhost', port: 587, auth: { user: '', pass: '' } };

const smtpFrom = process.env.EMAIL_FROM ?? 'no-reply@example.com';

// The provider's own sender, used when SMTP is configured.
const defaultProvider = Nodemailer({
  server: smtpServer,
  from: smtpFrom,
  maxAge: MAGIC_LINK_MAX_AGE_SECONDS,
});

const emailProvider = Nodemailer({
  server: smtpServer,
  from: smtpFrom,
  maxAge: MAGIC_LINK_MAX_AGE_SECONDS,
  async sendVerificationRequest(params) {
    // The sign-in form calls `signIn()` in process from a server action, never
    // touching /api/auth/signin, so a middleware rule would not see it. The
    // limit lives here, where every route to sending a link passes.
    await assertSignInAllowed(params.identifier);

    if (hasSmtp) {
      return defaultProvider.sendVerificationRequest(params);
    }

    if (process.env.NODE_ENV === 'production') {
      throw new Error(
        'Email sign-in is enabled but no SMTP server is configured. Set EMAIL_SERVER_HOST and related variables.',
      );
    }
    console.log(
      [
        '',
        '  ┌─ Sign-in link (development only — no SMTP configured) ─────────',
        `  │  to:  ${params.identifier}`,
        `  │  ${params.url}`,
        '  └────────────────────────────────────────────────────────────────',
        '',
      ].join('\n'),
    );
  },
});

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: PrismaAdapter(prisma),
  // The Email provider requires database sessions; JWT is not an option here.
  session: { strategy: 'database', maxAge: 60 * 60 * 24 * 30 },
  pages: {
    signIn: '/signin',
    verifyRequest: '/signin/check-email',
    error: '/signin',
  },
  providers: [
    emailProvider,
    ...(hasGoogle
      ? [
          Google({
            clientId: process.env.AUTH_GOOGLE_ID!,
            clientSecret: process.env.AUTH_GOOGLE_SECRET!,
            allowDangerousEmailAccountLinking: true,
          }),
        ]
      : []),
  ],
  callbacks: {
    // Email linking across providers is on (see `googleEmailIsVerified`), so a
    // Google identity is accepted only when Google vouches for the address.
    signIn({ account, profile }) {
      if (account?.provider === 'google' && !googleEmailIsVerified(profile)) {
        log.warn('auth.google_unverified_email');
        return false;
      }
      return true;
    },
    session({ session, user }) {
      session.user.id = user.id;
      session.user.role = (user as { role?: string }).role ?? 'CUSTOMER';
      return session;
    },
  },
  events: {
    async signIn({ user }) {
      if (!user.id) return;
      // Claim any guest cart for this account.
      //
      // This runs here, in a route handler, because it deletes the guest
      // cookie — and cookie mutation is illegal during a Server Component
      // render, which is where the cart is otherwise read from. See the note
      // on `resolveCart` in lib/cart.ts.
      //
      // A failure here must never block sign-in: losing a bag is recoverable,
      // being unable to log in is not.
      try {
        const { mergeGuestCart } = await import('@/lib/cart');
        await mergeGuestCart(user.id);
      } catch (error) {
        log.error('auth.guest_cart_merge_failed', { error });
      }

      // And the pieces they saved before signing in. Separate from the bag so
      // that one failing cannot take the other with it.
      try {
        const { mergeGuestWishlist } = await import('@/lib/cart');
        await mergeGuestWishlist(user.id);
      } catch (error) {
        log.error('auth.guest_wishlist_merge_failed', { error });
      }
    },
  },
  trustHost: true,
});

/** Which sign-in methods the deployment actually has configured. */
export const authProviders = { google: hasGoogle, email: true, smtp: hasSmtp };
