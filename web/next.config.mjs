/** @type {import('next').NextConfig} */
const nextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // Proxy API calls so auth cookies stay first-party (same origin as the site).
  rewrites: async () => [
    { source: "/api/:path*", destination: `${process.env.API_URL || "http://localhost:4000"}/api/:path*` },
  ],
};

export default nextConfig;
