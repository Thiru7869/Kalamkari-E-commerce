/**
 * The production deployment checks: what would make a live deployment wrong in a
 * way nobody sees until a customer does.
 *
 * Kept apart from `env.ts` on purpose. That file is imported by the edge
 * middleware (through the rate limiter), and everything in it ships in the
 * middleware bundle; these checks run at build and at server start and have no
 * business there.
 */

import { DEV_AUTH_SECRET, isProductionDeployment } from '@/lib/env';

type Env = Record<string, string | undefined>;

const LOCAL_HOST = /^(localhost|127\.|0\.0\.0\.0|\[?::1\]?$)/i;

function hostOf(value: string): string | null {
  try {
    return new URL(value).hostname;
  } catch {
    return null;
  }
}

const blank = (value: string | undefined) => !value || !value.trim();

/**
 * Everything that would make a live deployment wrong in a way nobody sees
 * until a customer does. Returns one sentence per problem, each naming the
 * variable and what to do; never a value. An empty list means fine, and is
 * always the answer outside the production deployment.
 */
export function productionEnvProblems(env: Env = process.env): string[] {
  if (!isProductionDeployment(env)) return [];
  const problems: string[] = [];

  const secret = env.AUTH_SECRET || env.NEXTAUTH_SECRET;
  if (blank(secret)) {
    problems.push('AUTH_SECRET is not set. Generate one with `npx auth secret`.');
  } else if (secret!.length < 32) {
    problems.push('AUTH_SECRET is shorter than 32 characters. Generate a new one with `npx auth secret`.');
  } else if (secret === DEV_AUTH_SECRET) {
    problems.push('AUTH_SECRET is the development value. Generate a fresh one for production.');
  }

  const site = env.NEXT_PUBLIC_SITE_URL?.trim();
  if (!site) {
    problems.push(
      'NEXT_PUBLIC_SITE_URL is not set. It is the origin behind every canonical tag, sitemap entry and ' +
        'Open Graph image; set it to the https:// address customers use.',
    );
  } else {
    const host = hostOf(site);
    if (!host) problems.push('NEXT_PUBLIC_SITE_URL is not a valid URL. Use the full https:// origin.');
    else if (LOCAL_HOST.test(host)) problems.push('NEXT_PUBLIC_SITE_URL points at localhost. Set the public https:// origin.');
    else if (!site.startsWith('https://')) problems.push('NEXT_PUBLIC_SITE_URL must start with https:// in production.');
  }

  // Auth.js trusts the request host here, so this is not required — but a stale
  // localhost value would send every sign-in link to the visitor's own machine.
  for (const name of ['NEXTAUTH_URL', 'AUTH_URL'] as const) {
    const value = env[name]?.trim();
    if (value) {
      const host = hostOf(value);
      if (!host || LOCAL_HOST.test(host)) {
        problems.push(`${name} is set to a localhost or invalid address. Remove it or set the public https:// origin.`);
      }
    }
  }

  for (const name of ['DATABASE_URL', 'DIRECT_DATABASE_URL'] as const) {
    const value = env[name]?.trim();
    if (!value) {
      problems.push(`${name} is not set.`);
    } else {
      const host = hostOf(value);
      if (host && LOCAL_HOST.test(host)) {
        problems.push(`${name} points at a local database. Use the production database's connection string.`);
      }
    }
  }

  const razorpayNames = ['RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'RAZORPAY_WEBHOOK_SECRET'] as const;
  const razorpaySet = razorpayNames.filter((n) => !blank(env[n]));
  if (razorpaySet.length > 0 && razorpaySet.length < razorpayNames.length) {
    const missing = razorpayNames.filter((n) => blank(env[n]));
    problems.push(
      `Razorpay is partly configured; missing ${missing.join(', ')}. Set all three, or clear the others ` +
        'to run on cash on delivery. Online payment taken without the webhook secret is never confirmed.',
    );
  }
  if (!blank(env.EMAIL_SERVER_HOST)) {
    for (const name of ['EMAIL_SERVER_USER', 'EMAIL_SERVER_PASSWORD', 'EMAIL_FROM'] as const) {
      if (blank(env[name])) problems.push(`${name} is not set, but EMAIL_SERVER_HOST is. Mail cannot be sent without it.`);
    }
  }

  return problems;
}

/** Throws one error listing every problem. Call where a failure should stop the deployment. */
export function assertProductionEnv(env: Env = process.env): void {
  const problems = productionEnvProblems(env);
  if (problems.length === 0) return;
  throw new Error(
    `Production configuration is not safe to run:\n${problems.map((p) => `  - ${p}`).join('\n')}\n` +
      'See DEPLOYMENT.md, "Environment variables on Vercel".',
  );
}
