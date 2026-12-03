import type { NextConfig } from 'next';

/**
 * Where the Next.js server forwards `/api/v1/*`. The browser only ever talks to this web origin,
 * so the session cookie is first-party everywhere (localhost, *.run.app, a custom domain) and the
 * API needs no CORS. Read at BUILD time: build one image per environment with
 * `--build-arg API_INTERNAL_URL=https://vcraft-api-xxxxx.a.run.app`.
 */
const API_INTERNAL_URL = (process.env.API_INTERNAL_URL ?? 'http://localhost:3001').replace(
  /\/$/,
  '',
);

const nextConfig: NextConfig = {
  // Small self-contained server bundle for the Docker image (Cloud Run).
  output: 'standalone',
  poweredByHeader: false,
  // The repo root has its own package-lock.json; pin the app root so Turbopack and standalone output agree.
  turbopack: { root: __dirname },
  outputFileTracingRoot: __dirname,
  experimental: {
    // Avoid scanning all ~1,500 lucide icons and full motion barrel on every route compile.
    optimizePackageImports: ['lucide-react', 'motion'],
  },
  images: {
    // Thumbnails are produced by the API (sharp → WebP); no second optimiser needed.
    unoptimized: true,
  },
  async rewrites() {
    return [{ source: '/api/v1/:path*', destination: `${API_INTERNAL_URL}/api/v1/:path*` }];
  },
};

export default nextConfig;
