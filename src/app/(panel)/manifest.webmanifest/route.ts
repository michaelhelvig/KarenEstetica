export const dynamic = 'force-static';

export function GET() {
  const manifest = {
    id: '/admin', // no cambiar: es lo que identifica a las apps ya instaladas, de cuando el panel estaba en /admin
    name: 'Karen Turnos',
    short_name: 'Karen Turnos',
    description: 'Panel de turnos de Karen Estética Canina.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#FFF4F7',
    theme_color: '#F8C9D8',
    lang: 'es-AR',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
  return new Response(JSON.stringify(manifest), { headers: { 'Content-Type': 'application/manifest+json' } });
}
