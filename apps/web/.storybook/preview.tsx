import type { Preview } from '@storybook/nextjs-vite';
import { Anek_Latin, Rozha_One } from 'next/font/google';
import { Memory } from '@/common/components/query-provider';
import './preview.css';

// The same as in `src/app/layout.tsx`, which cannot be used here because it reads the server's settings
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
document.documentElement.classList.add(display.variable, text.variable);
document.documentElement.lang = 'en-IN';

const preview: Preview = {
  initialGlobals: { colours: 'store' },
  globalTypes: {
    colours: {
      description: 'Whose colours',
      toolbar: {
        dynamicTitle: true,
        items: [
          { value: 'store', title: 'Store' },
          { value: 'dark', title: 'Organizer, dark' },
          { value: 'light', title: 'Organizer, light' },
        ],
      },
    },
  },
  parameters: {
    layout: 'fullscreen',
    nextjs: { appDirectory: true },
  },
  decorators: [
    (Story, { globals: { colours } }) => (
      <Memory>
        <div
          className={colours === 'store' ? undefined : 'workspace min-h-dvh'}
          data-theme={colours}
        >
          <main className="mx-auto w-full max-w-[84rem] px-5 pt-8 pb-20 lg:px-10 lg:pt-12">
            <Story />
          </main>
        </div>
      </Memory>
    ),
  ],
};

export default preview;
