import { addons } from 'storybook/manager-api';
import { create } from 'storybook/theming/create';

const INK = '#f8f3ea';
const CANVAS = '#0a090b';
const RAISED = '#161418';
const LINE = '#343038';
const MUTE = '#aca5ad';

/** The frame around the stories, in the colours of the site. The one chosen thing is ink, as in the site's own tabs. */
const theme = create({
  base: 'dark',
  brandTitle: 'Kataar',
  brandUrl: './',
  brandTarget: '_self',
  fontBase: '"Anek Latin", system-ui, sans-serif',
  colorPrimary: INK,
  colorSecondary: '#ff3d7f',
  appBg: CANVAS,
  appContentBg: CANVAS,
  appPreviewBg: CANVAS,
  appHoverBg: '#232026',
  appBorderColor: LINE,
  appBorderRadius: 6,
  textColor: INK,
  textInverseColor: CANVAS,
  textMutedColor: MUTE,
  barBg: CANVAS,
  barTextColor: MUTE,
  barHoverColor: INK,
  barSelectedColor: INK,
  buttonBg: RAISED,
  buttonBorder: LINE,
  inputBg: '#050406',
  inputBorder: LINE,
  inputTextColor: INK,
  inputBorderRadius: 6,
});

addons.setConfig({
  theme,
  enableShortcuts: false,
  sidebar: { showRoots: false },
  layoutCustomisations: { showPanel: () => false },
});
