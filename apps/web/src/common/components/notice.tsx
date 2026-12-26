import { MarkIcon } from '@/common/components/moods';
import { NOTICE_TONE } from '@/common/constants/looks';
import { SIGN } from '@/common/constants/moods';
import type { NoticeProps } from '@/common/types/components';
import '@/common/components/messages.css';

export const Notice = ({
  tone = NOTICE_TONE.CALM,
  icon = tone === NOTICE_TONE.CALM ? SIGN.NOTE : SIGN.ALERT,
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
        <MarkIcon mark={icon} />
      </span>
      <div className="notice-words">
        {title && <p className="notice-title">{title}</p>}
        <div>{children}</div>
      </div>
      {action && <div className="notice-way">{action}</div>}
    </div>
  );
};
