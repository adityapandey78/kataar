import type { LogoProps } from '@/common/types/components';

/** The K is a curtain that opens on its band. Every cloth is drawn from its upper left corner. */
const CURTAIN =
  'M0 4H22V92H0ZM29 4H51C51 31 28 40 28 48S51 65 51 92H29C29 65 22 56 22 48S29 31 29 4ZM58 4H80C80 31 35 40 35 48S80 65 80 92H58C58 65 28 56 28 48S58 31 58 4Z';
const LETTERS =
  'M90 41C90 27 101 19 119 19C139 19 150 29 150 48V92H128V87C123 91 116 93 109 93C94 93 86 86 86 74C86 59 101 53 128 51V47C128 33 125 27 119 27C114 27 112 31 112 41ZM128 60C115 62 109 66 109 74C109 81 113 85 119 85C123 85 126 84 128 81ZM165 4H187V20H202V32H187V70C187 80 190 84 197 84C200 84 202 83.5 204 83V91C200 92.5 195 93 189 93C173 93 165 86 165 71V32H154V20H165ZM212 41C212 27 223 19 241 19C261 19 272 29 272 48V92H250V87C245 91 238 93 231 93C216 93 208 86 208 74C208 59 223 53 250 51V47C250 33 247 27 241 27C236 27 234 31 234 41ZM250 60C237 62 231 66 231 74C231 81 235 85 241 85C245 85 248 84 250 81ZM285 41C285 27 296 19 314 19C334 19 345 29 345 48V92H323V87C318 91 311 93 304 93C289 93 281 86 281 74C281 59 296 53 323 51V47C323 33 320 27 314 27C309 27 307 31 307 41ZM323 60C310 62 304 66 304 74C304 81 308 85 314 85C318 85 321 84 323 81ZM354 20H376V92H354ZM383 20H405C405 42 376 54 376 66C376 56 383 42 383 20Z';

/** The K alone, where there is no room for the name. */
export const Mark = ({ className = '' }: LogoProps) => (
  <svg aria-hidden viewBox="0 4 80 88" className={className}>
    <path fill="var(--curtain, #ff3d7f)" d={CURTAIN} />
    <path fill="var(--band, #ffb84d)" d="M0 42H42V54H0Z" />
  </svg>
);

/** The whole name: the K is a curtain on its band, the other letters are in the colour of the text. */
export const Logo = ({ className = '' }: LogoProps) => (
  <svg aria-hidden viewBox="0 0 405 97" className={className}>
    <path fill="var(--curtain, #ff3d7f)" d={CURTAIN} />
    <path fill="var(--band, #ffb84d)" d="M0 42H42V54H0Z" />
    <path fill="currentColor" d={LETTERS} />
  </svg>
);
