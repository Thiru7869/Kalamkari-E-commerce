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
  // Mail is required, not optional. Without it email sign-in refuses to run in
  // production (so nobody, the admin included, can sign in by link), customers get
  // no receipt, and the store's own new-order notice is only printed to a log.
  if (blank(env.EMAIL_SERVER_HOST)) {
    problems.push(
      'EMAIL_SERVER_HOST is not set. Without mail nobody can sign in by email link (the admin included), ' +
        'customers get no receipts and the store is not told about new orders. Set the EMAIL_SERVER_* variables and EMAIL_FROM.',
    );
  } else {
    for (const name of ['EMAIL_SERVER_USER', 'EMAIL_SERVER_PASSWORD', 'EMAIL_FROM'] as const) {
      if (blank(env[name])) problems.push(`${name} is not set, but EMAIL_SERVER_HOST is. Mail cannot be sent without it.`);
    }
  }

  // Without a shared store every serverless instance keeps its own counters, so a
  // script that reaches several instances outruns every limit on the site.
  for (const name of ['UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN'] as const) {
    if (blank(env[name])) {
      problems.push(
        `${name} is not set. Rate limits (checkout, sign-in, forms, the assistant) are then per server instance ` +
          'and do not hold on a serverless host.',
      );
    }
  }

  // Online orders take a piece off sale before they are paid. The scheduled job
  // that releases unpaid ones refuses every call without this secret.
  if (razorpaySet.length === razorpayNames.length) {
    const cron = env.CRON_SECRET?.trim() ?? '';
    if (!cron) {
      problems.push(
        'CRON_SECRET is not set, but Razorpay is. The job that releases unpaid online orders refuses to run ' +
          'without it, so an abandoned payment would hold a piece off sale indefinitely.',
      );
    } else if (cron.length < 32) {
      problems.push('CRON_SECRET is shorter than 32 characters. Generate a long random value.');
    }
  }

  // The AI assistant spends money per message and sends what visitors type to
  // Anthropic. It may only be switched on with a key and an explicit daily cap.
  if (env.NEXT_PUBLIC_ASSISTANT_AI === '1') {
    if (blank(env.ANTHROPIC_API_KEY)) {
      problems.push('NEXT_PUBLIC_ASSISTANT_AI is 1 but ANTHROPIC_API_KEY is not set.');
    }
    const cap = Number(env.ASSISTANT_DAILY_LIMIT?.trim());
    if (!Number.isInteger(cap) || cap <= 0) {
      problems.push(
        'NEXT_PUBLIC_ASSISTANT_AI is 1 but ASSISTANT_DAILY_LIMIT is not a positive whole number. ' +
          'Set the most AI answers the store will pay for in one day.',
      );
    }
  }

  return problems;
}

/** The seller identity fields a production deployment must publish. */
export type SellerDetails = {
  registeredAddress: readonly string[];
  grievanceOfficer: string;
  grievanceContact: string;
};

/**
 * The business details a live store must publish before it takes an order.
 *
 * These are facts only the store can supply, so the code never fills them in.
 * It refuses to run the production deployment until they have been filled in
 * `src/content/site.ts`. Not checked: `legalName` (empty means it is the same as
 * the trading name, per site.ts) and GSTIN (whether one is needed depends on the
 * business, which is for the store and its adviser to say).
 */
export function productionContentProblems(details: SellerDetails, env: Env = process.env): string[] {
  if (!isProductionDeployment(env)) return [];
  const problems: string[] = [];
  const missing = (value: string) => !value.trim();

  if (!details.registeredAddress.some((line) => line.trim())) {
    problems.push('site.business.registeredAddress is empty in src/content/site.ts.');
  }
  if (missing(details.grievanceOfficer)) problems.push('site.business.grievanceOfficer is empty in src/content/site.ts.');
  if (missing(details.grievanceContact)) problems.push('site.business.grievanceContact is empty in src/content/site.ts.');
  return problems;
}

/** Problems a pre-launch deployment may carry. Each message starts with the name it is about. */
const DEFERRABLE = ['NEXT_PUBLIC_SITE_URL', 'NEXTAUTH_URL', 'AUTH_URL', 'EMAIL_', 'UPSTASH_', 'site.business.'];

/**
 * Throws one error listing every problem. Call where a failure should stop the deployment.
 *
 * With `prelaunch` (`site.prelaunch`) the deferrable problems are printed as a
 * warning instead. A live Razorpay key ignores it: real money means a real launch.
 */
export function assertProductionEnv(
  env: Env = process.env,
  details?: SellerDetails,
  { prelaunch = false }: { prelaunch?: boolean } = {},
): void {
  let problems = [
    ...productionEnvProblems(env),
    ...(details ? productionContentProblems(details, env) : []),
  ];
  if (prelaunch && !env.RAZORPAY_KEY_ID?.trim().startsWith('rzp_live_')) {
    const deferred = problems.filter((p) => DEFERRABLE.some((name) => p.startsWith(name)));
    if (deferred.length > 0) {
      console.warn(['Pre-launch: fix before taking real orders:', ...deferred.map((p) => `  - ${p}`)].join('\n'));
      problems = problems.filter((p) => !deferred.includes(p));
    }
  }
  if (problems.length === 0) return;
  throw new Error(
    `Production configuration is not safe to run:\n${problems.map((p) => `  - ${p}`).join('\n')}\n` +
      'See docs/deployment.md, "Environment variables on Vercel".',
  );
}
