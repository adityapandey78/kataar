import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { Button } from '@/common/components/button';
import { Empty } from '@/common/components/empty';
import { ActionLink } from '@/common/components/text-button';

export default { title: 'Empty places' } satisfies Meta;

export const EmptyPlaces: StoryObj = {
  name: 'Empty places',
  render: () => (
    <div className="grid gap-16">
      <Empty
        title="No tickets yet"
        size="part"
        reason="none"
        action={<Button>Explore events</Button>}
      >
        Nothing in your pocket so far. When you buy a ticket, it lands here with its entry code.
      </Empty>
      <Empty
        title="Nothing matches that"
        reason="gap"
        action={<ActionLink href="/explore">Clear the filters</ActionLink>}
      >
        No event fits all of your filters. Take one away, or clear them all.
      </Empty>
      <Empty title="No drafts" reason="full">
        An event you save without putting it on sale waits here.
      </Empty>
      <Empty
        title="Your role cannot see payouts"
        reason="rope"
        action={<ActionLink href="/dashboard">Back to today</ActionLink>}
      >
        An owner or admin can change that.
      </Empty>
    </div>
  ),
};
