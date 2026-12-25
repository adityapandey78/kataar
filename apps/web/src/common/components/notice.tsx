import { Figure } from '@/common/components/moods';
import { NOTICE_TONE } from '@/common/constants/looks';
import { SIGN } from '@/common/constants/moods';
import type { NoticeProps } from '@/common/types/components';
import '@/common/components/messages.css';

/** A ticket printed on the page, with something the reader must know. */
export const Notice = ({
  tone = NOTICE_TONE.CALM,
  mark = tone === NOTICE_TONE.CALM ? SIGN.NOTE : SIGN.ALERT,
  title,
  text,
  children = text,
  action,
}: NoticeProps) => {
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
