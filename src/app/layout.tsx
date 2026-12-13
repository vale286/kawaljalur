import type { Metadata } from 'next';
import { Plus_Jakarta_Sans } from 'next/font/google';
import 'leaflet/dist/leaflet.css';
import './globals.css';

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-plus-jakarta',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'KawalJalur: Dukungan Keputusan Rute Logistik dan BPBD',
  description:
    'Memetakan paparan bahaya geologi di koridor logistik utama Indonesia menggunakan data MAGMA Indonesia (PVMBG) dan OpenStreetMap.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className={plusJakartaSans.variable}>
      <body className="font-sans antialiased bg-slate-100 text-slate-900 overflow-hidden">
        {children}
      </body>
    </html>
  );
}

