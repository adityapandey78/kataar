import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { TextButton } from '@/common/components/text-button';
import { Toasts } from '@/common/components/toasts';
import { toast, toastFailed, undoAction } from '@/common/helpers/toast';
import type { Mark } from '@/common/types/components';
import '@/stories/stories.css';

export default { title: 'Toasts' } satisfies Meta;

const ANSWER_MS = 1_200;
const answer = () => new Promise<void>((done) => setTimeout(done, ANSWER_MS));

type Message = [where: string, text: string, show?: Mark | (() => void)];

const DONE: Message[] = [
  ['Buyer, tickets held', '2 tickets held for you until 7:42 pm', 'safe'],
  ['Buyer, paid', '2 tickets are yours: Midnight Qawwali', 'joy'],
  ['Buyer, paying', 'You let 2 tickets go. They are back on sale.', 'farewell'],
  ['Buyer, waiting room', 'You are in the queue', 'patience'],
  ['After an invitation', 'You joined Rang Bhavan', 'welcome'],
  ['Settings, security', 'Passkey added. Next time, sign in without a code.', 'safe'],
  ['Settings', 'Preferences saved', 'nod'],
  ['Orders', 'Refund on its way: ₹2,500', 'refund'],
  ['Payouts', 'Payouts will go to the account ending 4821', 'money'],
  ['Team', 'Removed from the team: Farah Khan', 'person'],
  [
    'Team. With Undo',
    'Role changed to Finance: Farah Khan',
    () => changeRole(() => Promise.resolve()),
  ],
];
const OPEN = { action: { label: 'Open it', target: '/dashboard' } };
const FAILED: Message[] = [
  [
    'Buyer, a seat was taken',
    'Nothing is held yet',
    () => toastFailed('Nothing is held yet', { icon: 'pity' }),
  ],
  [
    'Buyer, paying',
    'The payment did not open. Nothing was charged.',
    () => toastFailed('The payment did not open. Nothing was charged.', { icon: 'alert' }),
  ],
  [
    'An event, when they had left the page already',
    'Not saved: the description of Midnight Qawwali',
    () => toastFailed('Not saved: the description of Midnight Qawwali', OPEN),
  ],
  [
    'Settings',
    'Not saved: your preferences',
    () => toastFailed('Not saved: your preferences', OPEN),
  ],
  [
    'Team. Press Undo in it, and the undoing fails',
    'Role changed to Admin: Farah Khan',
    () => changeRole(() => Promise.reject(new Error('changed')), 'Admin'),
  ],
];

const changeRole = (putBack: () => Promise<void>, role = 'Finance') => {
  toast(`Role changed to ${role}: Farah Khan`, {
    action: undoAction({
      progressText: 'Changing it back',
      undo: async () => {
        await answer();
        await putBack();
        return { text: 'Role changed back to Support: Farah Khan' };
      },
      failure: () => ({
        text: 'Not undone. The role is now Finance: Farah Khan',
        action: { label: 'Open Team', target: '/dashboard' },
      }),
    }),
  });
};

const List = ({
  title,
  about,
  messages,
}: {
  title: string;
  about: string;
  messages: Message[];
}) => (
  <section>
    <h2 className="text-2xl font-bold">{title}</h2>
    <p className="text-mute">{about}</p>
    <ul className="toast-list">
      {messages.map(([where, words, show]) => (
        <li key={words}>
          <TextButton
            className="text-left"
            onClick={typeof show === 'function' ? show : () => toast(words, { icon: show })}
          >
            {words}
          </TextButton>
          <span className="text-mute">{where}</span>
        </li>
      ))}
    </ul>
  </section>
);

const Page = () => (
  <>
    <Toasts />
    <h1 className="display story-title">Toasts</h1>
    <p className="story-lead text-mute">
      Press a message to see it where it will appear. The line shows how long it stays. A mouse, a
      finger or the keyboard on it stops the line.
    </p>
    <div className="toast-lists">
      <List
        title="It worked"
        about="Goes by itself after 6 to 14 seconds, by its length."
        messages={DONE}
      />
      <List
        title="It failed"
        about="After 15 seconds only its amber stub is left. Press the stub to read it again."
        messages={FAILED}
      />
    </div>
  </>
);

export const OnADesktop: StoryObj = { name: 'On a desktop', render: () => <Page /> };

export const OnAPhone: StoryObj = {
  name: 'On a phone',
  render: () => <Page />,
  parameters: {
    viewport: {
      options: {
        phone: { name: 'Phone', type: 'mobile', styles: { width: '390px', height: '780px' } },
      },
    },
  },
  globals: { viewport: { value: 'phone', isRotated: false } },
};
