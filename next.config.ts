import type { NextConfig } from 'next';

// Security headers for every route.
// Content-Security-Policy is intentionally NOT set here: Next.js injects inline
// bootstrap scripts (and dev needs eval), so a safe CSP requires per-request
// nonces via middleware/proxy, which forces dynamic rendering. Add it as a
// separate, tested change.
const securityHeaders = [
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()',
  },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }];
  },
};

export default nextConfig;
