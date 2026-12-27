import type { Metadata, Viewport } from 'next';
import { Baloo_2, DM_Sans } from 'next/font/google';
import './globals.css';

const display = Baloo_2({ subsets: ['latin'], weight: ['600', '800'], variable: '--font-display' });
const body = DM_Sans({ subsets: ['latin'], variable: '--font-body' });

export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#F8C9D8', viewportFit: 'cover' };

export const metadata: Metadata = {
  icons: { icon: '/icons/icon-192.png', apple: '/icons/icon-192.png' },
  title: 'Karen Estética Canina',
  description: 'Panel privado de Karen Estética Canina.',
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-AR" className={`${display.variable} ${body.variable}`}>
      <body>{children}</body>
    </html>
  );
}
