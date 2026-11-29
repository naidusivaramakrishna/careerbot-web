import type { NextConfig } from 'next';

// Parse the backend server URL so Next.js <Image> allows it in all environments.
// NEXT_PUBLIC_SERVER_URL is set per environment in .env.local / .env.production etc.
const _serverUrl = process.env.NEXT_PUBLIC_SERVER_URL || 'http://localhost:8000';
const _parsed = new URL(_serverUrl);
const _serverRemotePattern = {
  protocol: _parsed.protocol.replace(':', '') as 'http' | 'https',
  hostname: _parsed.hostname,
  ...(_parsed.port ? { port: _parsed.port } : {}),
  pathname: '/**',
};

const nextConfig: NextConfig = {
  reactStrictMode: false, // ✅ Make sure this is here

  // prom-client (src/lib/observability) is loaded from node_modules at runtime
  // instead of being bundled into every route chunk: one copy per process,
  // and it never ends up in a client or edge bundle.
  serverExternalPackages: ['prom-client'],

  // Dev-server rewrites proxy default is 30s; mock-test/generate routinely
  // takes 30-60s (Azure OpenAI generation + verify chain) so requests get
  // killed mid-flight with ECONNRESET. Raise to 5.5 minutes (an ATS scan can take that long); the proxy waits 10 s longer than the client's 330 s timeout so the client reports the timeout.
  experimental: {
    proxyTimeout: 340000,
  },

  // Let a trailing slash on an /api URL reach the backend as it was written (AB#2996).
  //
  // Next.js strips a trailing slash from EVERY url with a 308 before it applies the rewrite below. The backend
  // declares routes with the slash (POST /api/v1/parser/parse_resume/, /api/v1/resumes/, /api/v1/jobs/ ...), and
  // FastAPI answers the slash-less spelling with a 307 to the slash URL, built from the Host header the proxy sent:
  // the backend's own internal name (careerbot-api-nightly:8000). The browser cannot reach that, so the ATS upload
  // died with "Failed to fetch". Skipping the redirect sends the exact url through; the redirect rule in redirects()
  // puts the canonical "no trailing slash" behaviour back for every page, so only /api changes.
  skipTrailingSlashRedirect: true,

  eslint: {
    ignoreDuringBuilds: true,
  },

  // `next build` type-checks the app (web Stage 5 BC1): a type error fails the build, also the dockerfile build and
  // the nightly image. tsconfig.build.json is the app-only scope (src without tests, mocks and reviews/); the root
  // tsconfig.json still covers tests for the editor and the CI tsc gate.
  typescript: {
    ignoreBuildErrors: false,
    tsconfigPath: 'tsconfig.build.json',
  },


  images: {
    minimumCacheTTL: 60,
    // Bypass Next.js image optimization for localhost backend images — they may
    // return empty buffers when the backend is down, causing LRUCache size=0 crash.
    // Always unoptimized (not just dev): in production/Docker builds the optimizer
    // runs server-side and "localhost" inside the container doesn't reach the host
    // backend, causing 400s on every templated image.
    unoptimized: true,
    remotePatterns: [
      _serverRemotePattern,
      {
        protocol: "http",
        hostname: "localhost",
        port: "8000",
        pathname: "/uploads/profile_pictures/**",
      },
      {
        protocol: "http",
        hostname: "localhost",
        port: "8000",
        pathname: "/**",
      },
      {
        protocol: "http",
        hostname: "127.0.0.1",
        port: "8000",
        pathname: "/**",
      },
      {
        protocol: "http",
        hostname: "localhost",
        port: "3000",
        pathname: "/uploads/profile_pictures/**",
      },
      {
        protocol: "https",
        hostname: "lh3.googleusercontent.com",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "media.licdn.com",
        pathname: "/**",
      }
    ],
  },
  
  // Interview notes moved from /notes/* to /prep/* (the generator is now /prep/notes).
  // Old links, bookmarks and stored notification URLs keep working.
  async redirects() {
    return [
      { source: '/notes', destination: '/prep', permanent: true },
      { source: '/notes/generate', destination: '/prep/notes', permanent: true },
      { source: '/notes/:path*', destination: '/prep/:path*', permanent: true },
      // skipTrailingSlashRedirect (above) turns off Next's own "/page/" -> "/page" redirect for every url; this keeps
      // it for everything except /api, whose trailing slash must reach the backend untouched. Last, so the specific
      // rules above win.
      { source: '/:path((?!api(?:/|$)).+)/', destination: '/:path', permanent: true },
    ];
  },

  async rewrites() {
    // BACKEND_URL lets local devs override the proxy target when WSL's
    // automatic localhost-forwarding for podman ports breaks (set in .env.local).
    const backendUrl = process.env.BACKEND_URL || 'http://localhost:8000';
    return [
      {
        // Forward /api/* to backend EXCEPT routes handled locally by Next.js.
        // Negative lookahead skips: ats-score, auth, backend, generate-description, generate-docx, rasa.
        source: '/api/:path((?!ats-score|auth|backend|generate-description|generate-docx|rasa|run-code).+)',
        destination: `${backendUrl}/api/:path`,
      },
      {
        // Template preview pictures are files in careerbot-api, and staging sends /assets to this web app.
        source: '/assets/templates/previews/:path*',
        destination: `${backendUrl}/assets/templates/previews/:path*`,
      },
    ];
  },

  // Fix for uuid v13.0.0 and Node.js built-in modules
  webpack: (config, { webpack, isServer }) => {
    // Use NormalModuleReplacementPlugin to handle node: protocol imports
    config.plugins.push(
      new webpack.NormalModuleReplacementPlugin(
        /^node:/,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (resource: any) => {
          resource.request = resource.request.replace(/^node:/, '');
        }
      )
    );

    // Resolve uuid module
    config.resolve.alias = {
      ...config.resolve.alias,
      'uuid': require.resolve('uuid'),
    };

    // Exclude browser-only packages from server bundle (prevents SSR prerender errors)
    if (isServer) {
      config.externals = [
        ...(Array.isArray(config.externals) ? config.externals : []),
        'mespeak',
        'jsdom',
        'html-to-docx',
      ];
    }

    return config;
  },
};

export default nextConfig;
