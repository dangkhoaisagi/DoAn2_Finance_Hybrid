/** @type {import('next').NextConfig} */
const nextConfig = {
  distDir:
    process.env.VERCEL || process.env.DOCKER_BUILD
      ? ".next"
      : process.env.NODE_ENV === "production"
        ? ".next-build"
        : ".next",
  ...(process.env.DOCKER_BUILD ? { output: "standalone" } : {}),
  experimental: {
    proxyTimeout: 120000,
  },
  async rewrites() {
    const apiBase = (process.env.BACKEND_URL || "http://127.0.0.1:8000").replace(/\/+$/, "");
    return [
      {
        source: "/api/:path*",
        destination: `${apiBase}/api/:path*`,
      },
      {
        source: "/artifacts/:path*",
        destination: `${apiBase}/artifacts/:path*`,
      },
      {
        source: "/uploads/:path*",
        destination: `${apiBase}/uploads/:path*`,
      },
    ];
  },
};

export default nextConfig;
