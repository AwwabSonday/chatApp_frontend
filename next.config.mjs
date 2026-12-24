/** @type {import('next').NextConfig} */
export default {
  poweredByHeader: false,
  experimental: { proxyClientMaxBodySize: '42mb' }, // a 30 MB video in base64, as in the API
  rewrites: async () => [{ source: '/api/:path*', destination: `${process.env.API_URL ?? 'http://localhost:5000'}/api/:path*` }],
}
