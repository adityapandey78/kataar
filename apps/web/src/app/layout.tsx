// Before every component. It names the layers of our styles, and whatever comes first decides their order: after them, Tailwind's base would win over all of ours
import '@/app/globals.css';
import type { Metadata, Viewport } from 'next';
import { Anek_Latin, Rozha_One } from 'next/font/google';
import { cookies } from 'next/headers';
import { connection } from 'next/server';
import type { ReactNode } from 'react';
import { Everywhere } from '@/common/components/everywhere';
import { NavigationIndicator } from '@/common/components/navigation-indicator';
import { QueryProvider } from '@/common/components/query-provider';
import { IS_DEMO } from '@/common/constants/demo';
import { WEB_URL } from '@/common/constants/web-url';
import { EARLY_PRESS_SCRIPT } from '@/common/helpers/early-press';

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

const displayFont = Rozha_One({
  weight: '400',
  subsets: ['latin', 'latin-ext', 'devanagari'],
  variable: '--font-rozha',
});
const bodyFont = Anek_Latin({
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
      data-gate-url={IS_DEMO ? '/v1/gate' : (process.env.GATE_URL ?? 'http://localhost:4200')}
      className={`${displayFont.variable} ${bodyFont.variable}`}
    >
      <body className="bg-canvas font-sans text-ink antialiased">
        <script dangerouslySetInnerHTML={{ __html: EARLY_PRESS_SCRIPT }} />
        {/* Before the page, so that the keyboard finds them first */}
        <QueryProvider>
          <Everywhere />
          <Notice />
          {children}
          <NavigationIndicator />
        </QueryProvider>
      </body>
    </html>
  );
};

const Notice = async () => {
  // Not `IS_DEMO`: only this way the bundler knows that no other build needs them
  if (process.env.DEMO === '1') {
    const { DemoNotice } = await import('@/modules/demo/components/demo-notice');
    const { readNotice } = await import('@/modules/demo/helpers/read-notice');
    return <DemoNotice {...readNotice(await cookies())} />;
  }
  return null;
};

export default RootLayout;
