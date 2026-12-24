import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { Button } from '@/common/components/button';
import { CopyButton } from '@/common/components/copy-button';
import { Code, Key, Plus, Return } from '@/common/components/icons';
import { TextButton } from '@/common/components/text-button';

export default { title: 'Buttons' } satisfies Meta;

export const Buttons: StoryObj = {
  render: () => (
    <div className="grid gap-8">
      <div className="flex flex-wrap items-center gap-5">
        <Button tone="rani">Hold 2 tickets</Button>
        <Button>Show ticket</Button>
        <Button tone="quiet">New key</Button>
        <Button tone="danger">Refund ₹1,800</Button>
        <Button disabled>Switched off</Button>
        <Button busy>Working</Button>
        <TextButton>Try again</TextButton>
        <TextButton busy>Log out</TextButton>
      </div>
      <div className="flex flex-wrap items-center gap-5">
        <Button tone="rani">
          <Code />
          Show code
        </Button>
        <Button>
          <Key />
          Use a passkey
        </Button>
        <Button tone="quiet">
          <Key />
          New key
        </Button>
        <Button tone="danger">
          <Return />
          Refund ₹1,800
        </Button>
        <CopyButton value="https://kataar.in/rang-bhavan">Copy link</CopyButton>
      </div>
      <div className="flex flex-wrap items-center gap-5">
        <Button size="small">Create event</Button>
        <Button size="small">
          <Plus className="size-4" />
          Create event
        </Button>
        <Button size="small" className="w-11 !px-0" aria-label="Zoom in">
          <Plus />
        </Button>
      </div>
    </div>
  ),
};
