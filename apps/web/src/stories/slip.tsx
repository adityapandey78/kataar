import type { ReactNode } from 'react';
import type { Toast } from '@/common/types/helpers';
import '@/common/components/messages.css';

/** A toast that lies still, to be looked at. The living one is in `common/components/toasts.tsx`. */
export const Slip = ({
  tone,
  sign,
  words,
  way,
  close,
}: {
  tone: Toast['tone'];
  sign: ReactNode;
  words: string;
  way?: string;
  close: ReactNode;
}) => (
  <div className="toast" data-tone={tone}>
    <span className="toast-stub">{sign}</span>
    <div className="toast-rest">
      <p className="toast-words">
        <span>{words}</span>
      </p>
      <span className="toast-ways">
        {way && <span>{way}</span>}
        <span className="toast-close">{close}</span>
      </span>
    </div>
  </div>
);
