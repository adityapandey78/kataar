'use client';
import { Button } from '@/common/components/button';
import { SoundSwitch } from '@/common/components/sound-switch';
import { BUTTON_TONE } from '@/common/constants/looks';

const ErrorPage = () => {
  return (
    <main className="mx-auto max-w-[84rem] px-5 pt-32 lg:px-10">
      <h1 className="display text-[clamp(3.75rem,10vw,9rem)]">This page did not load</h1>
      <p className="mt-6 mb-8 max-w-lg text-lg text-mute">
        Something went wrong on our side. Tickets you have bought are safe. If you are holding
        tickets, their clock keeps running, so try again now.
      </p>
      <Button tone={BUTTON_TONE.PRIMARY} onClick={() => window.location.reload()}>
        Try again
      </Button>
      <div className="mt-16">
        <SoundSwitch />
      </div>
    </main>
  );
};

export default ErrorPage;
