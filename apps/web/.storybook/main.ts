import type { StorybookConfig } from '@storybook/nextjs-vite';

const config: StorybookConfig = {
  framework: '@storybook/nextjs-vite',
  stories: ['../src/**/*.stories.tsx'],
  storySorts: [
    [
      'Icons',
      'Toasts',
      'Sounds',
      'Buttons',
      'Fields',
      'Chips',
      'Notices',
      'Empty places',
      'Tickets',
      'Posters',
    ],
  ],
  staticDirs: [{ from: '../src/app/icon.svg', to: '/favicon.svg' }],
  // Nothing about this project leaves the machine, and nobody is told about updates
  core: { disableTelemetry: true, disableWhatsNewNotifications: true },
  typescript: { reactDocgen: false },
  // To look at and to choose from. None of the tools for testing props are used
  features: {
    actions: false,
    backgrounds: false,
    componentsManifest: false,
    controls: false,
    docgenServer: false,
    highlight: false,
    interactions: false,
    measure: false,
    menuOnboardingChecklist: false,
    outline: false,
    sidebarOnboardingChecklist: false,
  },
  // The chosen story in our grey. No marks for what is not committed yet: they mean nothing to whoever looks at icons
  managerHead: (head) => `${head}<style>
    .sidebar-item[data-selected="true"], .sidebar-item[data-selected="true"]::before { background: #232026 !important; }
    [aria-label^="Show new stories"], [data-testid="tree-change-status-button"] { display: none !important; }
  </style>`,
  // Dark from the first moment, before any style has arrived
  previewHead: (head) =>
    `${head}<link rel="icon" href="./favicon.svg"><style>html,.sb-wrapper{background:#0a090b!important}</style>`,
};

export default config;
