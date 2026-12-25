// Before every component. It names the layers of our styles, and whatever comes first decides their order: after them, Tailwind's base would win over all of ours
import '@/app/globals.css';
import type { Metadata, Viewport } from 'next';
import { Anek_Latin, Rozha_One } from 'next/font/google';
import { connection } from 'next/server';
import type { ReactNode } from 'react';
import { Everywhere } from '@/common/components/everywhere';
import { Going } from '@/common/components/going';
import { Memory } from '@/common/components/memory';
import { WEB_URL } from '@/common/constants/web-url';
import { BEFORE_THE_CODE } from '@/common/helpers/early-press';

export const metadata: Metadata = {
  metadataBase: new URL(WEB_URL),
  title: { default: 'Kataar', template: '%s | Kataar' },
  description: 'Find something to go to, and keep every ticket in one place.',
  openGraph: { siteName: 'Kataar', type: 'website' },
};
export const viewport: Viewport = {
  themeColor: '#0a090b',
  colorScheme: 'dark',
  viewportFit: 'cover',
};

const display = Rozha_One({
  weight: '400',
  subsets: ['latin', 'latin-ext', 'devanagari'],
  variable: '--font-rozha',
});
const text = Anek_Latin({
  axes: ['wdth'],
  subsets: ['latin', 'latin-ext'],
  variable: '--font-anek',
});

const RootLayout = async ({ children }: { children: ReactNode }) => {
  await connection(); // The addresses are read per request, so one build runs in every environment
  return (
    <html
      lang="en-IN"
      data-api-url={process.env.API_URL ?? 'http://localhost:4100'}
      data-gate-url={process.env.GATE_URL ?? 'http://localhost:4200'}
      className={`${display.variable} ${text.variable}`}
    >
      <body className="bg-canvas font-sans text-ink antialiased">
        <script dangerouslySetInnerHTML={{ __html: BEFORE_THE_CODE }} />
        {/* Before the page, so that the keyboard finds them first */}
        <Memory>
          <Everywhere />
          {children}
          <Going />
        </Memory>
      </body>
    </html>
  );
};

export default RootLayout;
