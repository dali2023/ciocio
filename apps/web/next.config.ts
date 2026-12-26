import type { NextConfig } from 'next';
import { join } from 'node:path';

const api = process.env.API_URL ?? 'http://localhost:4000';
const dev = process.env.NODE_ENV !== 'production';
const csp = [
  "default-src 'self'", `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ''}`, "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob: https:", "font-src 'self' data:",
  `connect-src 'self'${dev ? ' ws:' : ''}`, 'frame-src https://www.google.com https://maps.google.com', "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'none'",
].join('; ');
const config: NextConfig = {
  output: 'standalone', agentRules: false, outputFileTracingRoot: join(__dirname, '../..'), poweredByHeader: false, compress: false, turbopack: { root: join(__dirname, '../..') },
  images: { formats: ['image/avif', 'image/webp'], qualities: [75, 85], localPatterns: [{ pathname: '/images/**' }, { pathname: '/media/**' }] },
  async rewrites() { return [{ source: '/api/:path*', destination: `${api}/api/:path*` }, { source: '/media/:path*', destination: `${api}/media/:path*` }]; },
  async headers() {
    return [
      { source: '/((?!api|media).*)', headers: [{ key: 'Content-Security-Policy', value: csp }, { key: 'X-Content-Type-Options', value: 'nosniff' }, { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' }, { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(self)' }] },
      { source: '/sw.js', headers: [{ key: 'Cache-Control', value: 'no-cache' }] },
    ];
  },
};
export default config;
