import type { Meta, StoryObj } from '@storybook/nextjs-vite';
import { useEffect, useSyncExternalStore } from 'react';
import { Button } from '@/common/components/button';
import { SoundOn } from '@/common/components/icons';
import { SoundSwitch } from '@/common/components/sound-switch';
import type { Sound } from '@/common/constants/sounds';
import { subscribeToSound, playSound, soundIsOn, prepareSound } from '@/common/helpers/sound';
import '@/stories/stories.css';

export default { title: 'Sounds' } satisfies Meta;

const ABOUT: Record<Sound, [title: string, when: string]> = {
  press: ['Press', 'Raised buttons, plus and minus, switches'],
  seat: ['Seat taken', 'You choose a seat'],
  drop: ['Seat given back', 'You drop it again'],
  limit: ['No further', 'The ticket limit. At most once in two seconds'],
  hold: ['Held', 'Your seats are held'],
  print: ['Ticket', 'Your ticket slides out in three pulls and is torn off by hand'],
  stamp: ['On sale', 'An event goes on sale, or its sales open'],
  bell: ['Your turn', 'You are next in the queue'],
};

export const Sounds: StoryObj = {
  render: () => {
    const on = useSyncExternalStore(subscribeToSound, soundIsOn);
    // Or the first press is silent
    useEffect(prepareSound, [on]);
    return (
      <>
        <h1 className="display story-title">Sounds</h1>
        <p className="story-lead text-mute">
          Soft keys and ticket paper, as quiet as on the site. Each sound answers a press.
        </p>
        <div className="sound-switch">
          <SoundSwitch />
        </div>
        <ul className="sound-list">
          {(Object.entries(ABOUT) as [Sound, [string, string]][]).map(([sound, [title, when]]) => (
            <li key={sound}>
              <strong className="text-lg">{title}</strong>
              <span className="text-mute">{when}</span>
              <Button
                size="small"
                tone="quiet"
                disabled={!on}
                aria-label={`Play ${title}`}
                onClick={() => playSound(sound)}
              >
                <SoundOn />
                Play
              </Button>
            </li>
          ))}
        </ul>
      </>
    );
  },
};
