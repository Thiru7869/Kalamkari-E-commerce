import { fileURLToPath } from 'node:url';

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Do not announce the framework on every response.
  poweredByHeader: false,

  images: {
    formats: ['image/avif', 'image/webp'],
    // 90 is for the large photographs of a piece, where soft brushwork shows.
    qualities: [75, 90],
    // Only these local paths are optimised: the static catalogue images, the
    // photographs uploaded through the admin (served from the database by
    // /media/product/<id>), and anything the bundler emits. A new image
    // directory has to be added here, or next/image answers 400 for it.
    localPatterns: [
      { pathname: '/images/**' },
      { pathname: '/icons/**' },
      { pathname: '/media/product/**' },
      { pathname: '/_next/static/media/**' },
    ],
    // Studio photography is portrait-heavy (sarees on the loom, hanging panels),
    // so the small end of the ladder is denser than Next's default.
    deviceSizes: [360, 420, 640, 768, 1024, 1280, 1600, 1920, 2560, 3840],
    imageSizes: [64, 96, 128, 200, 256, 384, 512, 828],
  },

  experimental: {
    optimizePackageImports: ['lucide-react'],
  },

  // A React fix the bundled build lacks: without it the shop and home pages
  // failed to hydrate at random (error 418). See the loader.
  webpack(config, { isServer }) {
    if (!isServer) {
      config.module.rules.push({
        test: /next[\\/]dist[\\/]compiled[\\/]react-dom[\\/]cjs[\\/]react-dom-client\.(production|development)\.js$/,
        use: [{ loader: fileURLToPath(new URL('./scripts/webpack/react-hydration-replay-loader.cjs', import.meta.url)) }],
      });
    }
    return config;
  },

  async redirects() {
    // The shop used to be the home page. Old links of the shape /?dye=… carry a
    // shop filter, so they go to /shop with the query string intact (Next keeps
    // it). A bare / is the home page and is not matched.
    const legacyShopQueries = [
      'dye', 'motif', 'fabric', 'min', 'max', 'sort', 'collection', 'q', 'page',
    ].map((key) => ({
      source: '/',
      has: [{ type: 'query', key }],
      destination: '/shop',
      permanent: true,
    }));

    return [
      ...legacyShopQueries,
      // The store no longer takes commissions. Both URLs were live and linked
      // from emails and elsewhere, so they go to the shop rather than a 404.
      { source: '/custom', destination: '/shop', permanent: true },
      { source: '/commission', destination: '/shop', permanent: true },
    ];
  },

  async headers() {
    // HSTS makes a browser refuse plain http for this host for the whole
    // max-age, and it cannot be taken back from a visitor's machine. So it is
    // sent only by the live production deployment (VERCEL_ENV, not NODE_ENV:
    // every `next build` and every Vercel preview is NODE_ENV=production). The
    // domain is not final, so: six months, no `includeSubDomains`, no `preload`.
    // Widen it only once the domain is fixed and every subdomain is known to be
    // https. Read when headers() runs, which is at build.
    const hsts =
      process.env.VERCEL_ENV === 'production'
        ? [{ key: 'Strict-Transport-Security', value: 'max-age=15552000' }]
        : [];

    return [
      {
        source: '/:path*',
        headers: [
          ...hsts,
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          // Names the endpoint `report-to csp` above refers to.
          { key: 'Reporting-Endpoints', value: 'csp="/api/csp-report"' },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=(), interest-cohort=()',
          },
          {
            // Report-only to begin with. Turning this into an enforcing
            // `Content-Security-Policy` is a one-word change, but it should be
            // made only after a period of watching real traffic — a CSP that
            // blocks a payment widget is worse than no CSP at all.
            //
            // Two allowances are load-bearing and not laziness:
            //
            //   'unsafe-inline' in script-src — the JSON-LD blocks on the home,
            //   product and contact pages are inline <script> tags, and Next's
            //   own bootstrap is inline too. Removing it needs a nonce plumbed
            //   through middleware, which is the natural next step once the
            //   report stream is quiet.
            //
            //   (There used to be an 'unsafe-eval' here for three.js. three is gone
            //   and nothing in the production bundle evaluates strings, so it has
            //   been dropped; `src/lib/security-headers.test.ts` pins its absence.)
            //
            // Violations are reported to /api/csp-report (both `report-uri` and
            // the Reporting API's `report-to`), which logs origin and path only.
            // The policy stays REPORT-ONLY until the store explicitly approves
            // enforcing it, and then only after a clean test-mode Razorpay
            // checkout (docs/launch-checklist.md). Do not add a nonce system or
            // flip this header without that approval.
            //
            // Everything else is closed: no plugins, no framing, no form posts
            // to another origin, and connect/img/frame limited to what the site
            // actually uses (Razorpay's checkout when payments are switched on).
            key: 'Content-Security-Policy-Report-Only',
            value: [
              "default-src 'self'",
              "base-uri 'self'",
              "object-src 'none'",
              "frame-ancestors 'self'",
              "form-action 'self'",
              "script-src 'self' 'unsafe-inline' https://checkout.razorpay.com",
              "style-src 'self' 'unsafe-inline'",
              "img-src 'self' data: blob:",
              "font-src 'self' data:",
              "connect-src 'self' https://api.razorpay.com https://lumberjack.razorpay.com",
              "frame-src https://api.razorpay.com https://checkout.razorpay.com",
              "worker-src 'self' blob:",
              "manifest-src 'self'",
              'report-uri /api/csp-report',
              'report-to csp',
              /*
                `upgrade-insecure-requests` is deliberately absent.

                The spec says it is ignored when delivered in a report-only
                policy, and Chrome says so out loud: every page load logged
                "The Content Security Policy directive
                'upgrade-insecure-requests' is ignored when delivered in a
                report-only policy" to the console. A directive that does
                nothing but print an error on every navigation is worse than
                no directive, because it trains everyone to ignore the console.

                Add it back in the same commit that promotes this header to an
                enforcing `Content-Security-Policy`, where it starts working.
              */
            ].join('; '),
          },
        ],
      },
      {
        // The service worker must never be cached, or installed clients get stuck
        // on a stale shell after a deploy.
        source: '/sw.js',
        headers: [
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
          { key: 'Service-Worker-Allowed', value: '/' },
        ],
      },
    ];
  },
};

export default nextConfig;
