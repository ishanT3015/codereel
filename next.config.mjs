/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ['opentype.js', '@vercel/sandbox'],
  outputFileTracingIncludes: {
    '/api/**/*': ['./engine/**/*', './node_modules/@fontsource/*/files/*-latin-*.woff', './node_modules/@fontsource/noto-sans-jp/*.css'],
  },
};
export default nextConfig;
