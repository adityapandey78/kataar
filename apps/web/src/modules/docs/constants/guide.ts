export const GUIDE = {
  start: 'Start',
  errors: 'Errors',
  twice: 'Never twice',
  lists: 'Lists, money and time',
  webhooks: 'Webhooks',
} as const;
export type GuideId = keyof typeof GUIDE;
