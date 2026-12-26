import type { NextConfig } from 'next';

/** `pnpm build:demo`: the website without a server of ours. See docs/architecture.md. */
const isDemo = process.env.DEMO === '1';

const securityHeaders = [
  // Made-up events are nothing that a search should find
  ...(isDemo ? [{ key: 'X-Robots-Tag', value: 'noindex' }] : []),
  {
    key: 'Content-Security-Policy',
    value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'",
  },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
];

/** Nobody has a password there, so whoever wants to sign in goes through one of the two doors. */
const demoConfig: NextConfig = {
  // Beside the other build, except where Vercel looks for it
  distDir: process.env.VERCEL ? '.next' : '.next/demo',
  // Only here `route.demo.ts` is a route
  pageExtensions: ['demo.ts', 'tsx', 'ts'],
  transpilePackages: ['@kataar/demo', '@kataar/shared'],
  redirects: () =>
    Promise.resolve([
      { source: '/sign-in', destination: '/demo/buyer', permanent: false },
      { source: '/:store/sign-in', destination: '/demo/buyer?store=:store', permanent: false },
      {
        source: '/:door(login|signup|forgot-password)',
        destination: '/demo/organizer',
        permanent: false,
      },
    ]),
};

const config: NextConfig = {
  poweredByHeader: false,
  transpilePackages: ['@kataar/shared'],
  env: {
    DEMO: isDemo ? '1' : '',
    ...(isDemo && { NEXT_PUBLIC_RAZORPAY_SCRIPT_URL: '/v1/checkout.js' }),
  },
  // No generated AGENTS.md.
  agentRules: false,
  experimental: { agentUpgrade: false },
  // `pnpm typecheck` checks types with TypeScript 7, which has no JavaScript API for Next's own check to call.
  typescript: { ignoreBuildErrors: true },
  headers: () => Promise.resolve([{ source: '/:path*', headers: securityHeaders }]),
  ...(isDemo && demoConfig),
};

export default config;
