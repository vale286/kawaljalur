/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ['node:sqlite', 'sanitize-html'],
  images: {
    unoptimized: true,
  },
};

export default nextConfig;

