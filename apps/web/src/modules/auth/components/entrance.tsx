'use client';
import Link from 'next/link';
import { type CSSProperties, type ReactNode, useEffect, useRef } from 'react';
import { Notice } from '@/common/components/notice';
import { Queue } from '@/common/components/queue';
import { SoundSwitch } from '@/common/components/sound-switch';
import { NOTICE_TONE } from '@/common/constants/looks';

interface Props {
  /** Nothing while it is not known who came: then the loader stands alone. */
  title: string | null;
  /** How far along someone is, from 0 to 1: the line gets shorter as they go. */
  progress?: number;
  error?: string | null;
  children: ReactNode;
  footer?: ReactNode;
}

const GLOW = { '--glow': '#7a1240', '--glow-x': '15%' } as CSSProperties;

/** The frame around every page an organizer sees before the office: front of house, lights still down. */
export const Entrance = ({ title, progress = 0, error, children, footer }: Props) => {
  const heading = useRef<HTMLHeadingElement>(null);
  const shown = useRef(title);
  useEffect(() => {
    if (shown.current === title) {
      return;
    }
    shown.current = title;
    // The form that had the focus is gone. The heading tells everyone what replaced it, unless a new field took over.
    if (document.activeElement === document.body) {
      heading.current?.focus();
    }
  }, [title]);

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
        <Link href="/" className="display inline-flex min-h-11 items-center text-[1.75rem]">
          Kataar
        </Link>
        <div className="grid gap-10 pt-10 lg:grid-cols-[minmax(0,1fr)_27rem] lg:items-end lg:gap-20 lg:pt-[14vh]">
          <div>
            <h1
              ref={heading}
              tabIndex={-1}
              className="display outline-none text-[clamp(3.25rem,9vw,8rem)]"
            >
              {title}
            </h1>
            <Queue
              total={32}
              left={Math.round(32 * (1 - progress))}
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
