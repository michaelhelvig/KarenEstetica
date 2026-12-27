/** @type {import('next').NextConfig} */
const nextConfig = {
  // El sistema es sólo el panel: la dirección principal lleva ahí (y, sin sesión, al login).
  async redirects() {
    return [{ source: '/', destination: '/admin', permanent: false }];
  },
};
export default nextConfig;
