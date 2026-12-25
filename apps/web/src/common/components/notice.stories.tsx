import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { ButtonLink } from '@/common/components/button';
import { Connection } from '@/common/components/connection';
import { Notice } from '@/common/components/notice';
import { LoadError } from '@/common/components/waiting';

export default { title: 'Notices' } satisfies Meta;

const Go = ({ children }: { children: string }) => <ButtonLink href="/">{children}</ButtonLink>;

export const Notices: StoryObj = {
  render: () => (
    <div className="grid max-w-xl gap-8">
      <Notice title="Sales have closed" mark="sales" action={<Go>My tickets</Go>}>
        No more tickets are sold for this event. One you already have stays valid. If you are paying
        right now, you can still finish.
      </Notice>
      <Notice title="The opening has moved" mark="patience">
        Sales now open on Friday at 10:00 am. Your place is kept, so you do not have to do anything.
      </Notice>
      <Notice
        tone="careful"
        title="Add your bank account"
        mark="money"
        action={<Go>Set up payouts</Go>}
      >
        ₹84,300 is waiting for you. It stays yours, but it cannot leave until we know where to send
        it.
      </Notice>
      <Notice tone="failed" title="Seat C12 has been taken" mark="pity">
        Your other 3 places are still picked. Choose another one. Seats are kept for you only once
        you press Hold tickets.
      </Notice>
      <Notice tone="failed" title="Refund refused" action={<Go>Try the refund again</Go>}>
        Razorpay did not send ₹2,500 back, so you still owe it to the buyer. We do not try again by
        ourselves.
      </Notice>
      <LoadError onRetry={() => Promise.resolve()}>
        Your orders did not load. We could not reach Kataar. Check your connection and try again.
      </LoadError>
      <Notice tone="failed">Your name was not saved. It is longer than 80 characters.</Notice>
      <Connection live />
      <Connection live={false} />
    </div>
  ),
};
