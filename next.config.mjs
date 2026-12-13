/** @type {import('next').NextConfig} */
const nextConfig = {
  outputFileTracingIncludes: {
    '/api/**': ['./data/corridors/**', './data/snapshot/**'],
  },
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
