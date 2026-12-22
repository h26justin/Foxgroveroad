import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // Client-side router cache. Dynamic pages default to 0s (every nav
    // re-fetches). 30s keeps back/forward and quick tab switches instant
    // while bounding how stale cross-user changes can look; mutations call
    // revalidatePath, so a user's own edits show on the next nav anyway.
    staleTimes: {
      dynamic: 30,
      static: 180,
    },
    serverActions: {
      // Attachment uploads allow files up to 10MB (see
      // app/(app)/attachments/actions.ts); the extra 1MB covers multipart
      // overhead so a 10MB file gets our friendly error, not a framework 413.
      bodySizeLimit: '11mb',
    },
    // proxy.ts buffers request bodies up to this size (default 10MB).
    proxyClientMaxBodySize: '11mb',
  },
  async headers() {
    const security = [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      { key: 'X-Frame-Options', value: 'DENY' },
      // Frame-ancestors only: a full script CSP would need nonces for
      // Next's inline bootstrap scripts.
      { key: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
      {
        key: 'Permissions-Policy',
        value: 'camera=(self), microphone=(), geolocation=(), payment=(), usb=()',
      },
      {
        key: 'Strict-Transport-Security',
        value: 'max-age=63072000; includeSubDomains',
      },
    ]
    return [
      { source: '/:path*', headers: security },
      // Token-in-URL pages: never leak the token via Referer, never index.
      {
        source: '/arrival/:path*',
        headers: [
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
      {
        source: '/invite/:path*',
        headers: [
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
      {
        source: '/api/calendar/:path*',
        headers: [
          { key: 'Referrer-Policy', value: 'no-referrer' },
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
    ]
  },
  // Allow next/image to optimise images served from Supabase Storage.
  // The host is project-specific; *.supabase.co covers any project ref.
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '*.supabase.co',
        pathname: '/storage/v1/object/**',
      },
    ],
  },
};

export default nextConfig;
