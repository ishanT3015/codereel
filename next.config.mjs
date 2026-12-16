/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ['@vercel/sandbox'],
  outputFileTracingIncludes: {
    '/api/**/*': ['./kits/**/*.md', './kits/**/*.json', './lib/**/*'],
  },
};
export default nextConfig;
