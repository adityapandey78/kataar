import type { ReactNode } from 'react';
import { Figure, type Mark } from '@/common/components/moods';
import { NOTICE_TONE, type NoticeTone } from '@/common/constants/looks';
import { SIGN } from '@/common/constants/moods';
import '@/common/components/messages.css';

/** What a page has to say, when it is found out elsewhere. */
export interface Told {
  title?: string;
  text: string;
  mark?: Mark;
}

interface Props {
  /** `careful`: they should know this first. `failed`: it did not work, and is announced. */
  tone?: NoticeTone;
  /** A face only beside a title, and never for money. */
  mark?: Mark;
  /** What happened, in six words. Left out when one sentence says it all. */
  title?: string;
  /** What it means for them, what to do, and by when. `text` is for a `Told`, handed over whole. */
  children?: ReactNode;
  text?: string;
  /** The one way out, when it is not the button beside the notice. */
  action?: ReactNode;
}

/** A ticket printed on the page, with something the reader must know. */
export const Notice = ({
  tone = NOTICE_TONE.CALM,
  mark = tone === NOTICE_TONE.CALM ? SIGN.NOTE : SIGN.ALERT,
  title,
  text,
  children = text,
  action,
}: Props) => {
  return (
    <div
      role={tone === NOTICE_TONE.FAILED ? 'alert' : undefined}
      data-tone={tone}
      className="notice"
    >
      <span aria-hidden className="notice-stub">
        <Figure of={mark} />
      </span>
      <div className="notice-words">
        {title && <p className="notice-title">{title}</p>}
        <div>{children}</div>
      </div>
      {action && <div className="notice-way">{action}</div>}
    </div>
  );
};
