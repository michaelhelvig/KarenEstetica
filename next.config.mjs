/** @type {import('next').NextConfig} */
const nextConfig = {
  // El panel estaba en /admin: los links guardados y las apps ya instaladas siguen llegando.
  async redirects() {
    return [
      { source: '/admin', destination: '/', permanent: false },
      { source: '/admin/:path*', destination: '/:path*', permanent: false },
    ];
  },
};
export default nextConfig;
