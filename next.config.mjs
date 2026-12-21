/** @type {import('next').NextConfig} */
export default {
  poweredByHeader: false,
  experimental: { proxyClientMaxBodySize: '14mb' }, // a 10 MB parcel in base64, as in the API
  rewrites: async () => [{ source: '/api/:path*', destination: `${process.env.API_URL ?? 'http://localhost:4000'}/api/:path*` }],
}
