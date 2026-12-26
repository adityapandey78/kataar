'use client';
import Link from 'next/link';
import type { CSSProperties } from 'react';
import { Logo } from '@/common/components/logo';
import { Notice } from '@/common/components/notice';
import { Queue } from '@/common/components/queue';
import { SoundSwitch } from '@/common/components/sound-switch';
import { NOTICE_TONE } from '@/common/constants/looks';
import { useHeadingFocus } from '@/common/hooks/use-heading-focus';
import type { EntranceProps } from '@/modules/auth/types/components';

const GLOW = { '--glow': '#7a1240', '--glow-x': '15%' } as CSSProperties;
const STROKE_COUNT = 32;

/** A page keeps the same one from step to step, because it moves the focus to a new title. */
export const Entrance = ({ title, progress = 0, error, children, footer }: EntranceProps) => {
  const headingRef = useHeadingFocus(title);
  if (title === null) {
    return (
      <main className="ambient min-h-dvh" style={GLOW}>
        {children}
      </main>
    );
  }
  return (
    <main className="ambient min-h-dvh" style={GLOW}>
      <div className="mx-auto max-w-[84rem] px-5 pt-5 pb-16 lg:px-10 lg:pt-8">
        <Link href="/" aria-label="Kataar" className="inline-flex min-h-11 items-center">
          <Logo className="h-7" />
        </Link>
        <div className="grid gap-10 pt-10 lg:grid-cols-[minmax(0,1fr)_27rem] lg:items-end lg:gap-20 lg:pt-[14vh]">
          <div>
            <h1
              ref={headingRef}
              tabIndex={-1}
              className="display outline-none text-[clamp(3.25rem,9vw,8rem)]"
            >
              {title}
            </h1>
            <Queue
              total={STROKE_COUNT}
              left={Math.round(STROKE_COUNT * (1 - progress))}
              className="mt-7 max-w-xl lg:mt-10 lg:h-7"
            />
          </div>
          <div className="rise" key={title}>
            {error && (
              <div className="mb-6">
                <Notice tone={NOTICE_TONE.FAILED}>{error}</Notice>
              </div>
            )}
            {children}
            {footer && <div className="mt-7 text-mute">{footer}</div>}
          </div>
        </div>
        <div className="pt-14">
          <SoundSwitch />
        </div>
      </div>
    </main>
  );
};
