import * as drawings from '@/common/components/icons';

export const Icons = { ...drawings };
export type IconName = keyof typeof Icons;

/** What each drawing stands for, in the designer's order. One drawing has one meaning everywhere. */
export const MEANINGS: Readonly<Record<string, Partial<Record<IconName, string>>>> = {
  'Places in the organizer app': { Calendar: 'Today, a date', Poster: 'Events', Receipt: 'Orders', Rupee: 'Money', People: 'Team, on sale' },
  Facts: { Pin: 'Venue', Seat: 'Your seat, a free seat', Clock: 'Time left, sales open', Ticket: 'Tickets, sold' },
  Actions: {
    Plus: 'Create, add, zoom in, one more',
    Minus: 'Zoom out, one fewer',
    Whole: 'All of them, full screen',
    Cross: 'Close, clear, taken',
    Tick: 'Copied, chosen',
    Back: 'Back to a list',
    Next: 'Next month',
    Search: 'Every search field',
    Filter: 'Sort',
    Edit: 'Change',
    Copy: 'Copy a link',
    Share: 'Invite, share',
    Heart: 'Save for later',
    HeartFull: 'Saved',
    Download: 'Download',
    Return: 'Refund, going back, undo',
    Rope: 'Close sales, sales closed',
    Open: 'Opens the public page',
    Trash: 'Remove',
    Mail: 'Email a code, send again',
    Key: 'Passkey, API key',
    Code: 'Show the entry code',
    Settings: 'Settings',
    Swap: 'Switch side or organization',
    Leave: 'Sign out',
    Bell: 'Ring when it is my turn',
    Play: 'Play a video',
    Pause: 'Pause it',
    SoundOn: 'Sound is on',
    SoundOff: 'Sound is off',
  },
  States: { Alert: 'Failed, needs you. Always amber', Info: 'What is wrong with a field, refunded', Help: 'What is this?', Offline: 'No connection' },
  Categories: { Music: 'Music', Nightlife: 'Nightlife', Comedy: 'Comedy', Theatre: 'Theatre', Dance: 'Dance', Sports: 'Sports', Outdoors: 'Outdoors', Festivals: 'Festivals', Workshops: 'Workshops', Food: 'Food', Talks: 'Talks', Exhibitions: 'Exhibitions', Other: 'Other' },
};
