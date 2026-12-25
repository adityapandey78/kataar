'use client';
import { type ReactNode, useState } from 'react';
import { Amount } from '@/common/components/amount';
import { Strokes } from '@/common/components/strokes';
import { formatMoney } from '@/common/helpers/format';
import type { Receipt } from '@/common/services/sales';

const LINES = [
  {
    key: 'salesMinor',
    name: 'Tickets sold',
    sign: 1,
    about: 'Every ticket paid for through Kataar, refunded ones included.',
  },
  {
    key: 'refundedMinor',
    name: 'Refunded',
    sign: -1,
    about: 'Paid orders your team gave back to the buyer.',
  },
  {
    key: 'feeMinor',
    name: "Kataar's fee",
    sign: -1,
    about: 'What Kataar charges on each paid ticket. A refund brings it back to you.',
  },
  {
    key: 'gstMinor',
    name: 'GST on the fee',
    sign: -1,
    about: "The tax on Kataar's fee, which we pass on to the government.",
  },
] as const;
const YOURS = 'What is left of your ticket sales, and belongs to you.';
const aboutLine = (wanted: (typeof LINES)[number]['key']) =>
  LINES.find(({ key }) => key === wanted)!.about;
/** The same words, for a page that has no receipt. */
export const ABOUT_MONEY = { fee: aboutLine('feeMinor'), gst: aboutLine('gstMinor') };

interface SlipLine {
  key: string;
  name: ReactNode;
  /** Left out while it is on its way. */
  minor?: number;
  /** Said below the total when someone points at the line, or moves the keyboard to it. */
  about?: string;
}

interface SlipProps {
  title: string;
  lines: SlipLine[];
  total: SlipLine;
  currency: string;
  /** Shown below the total until a line is pointed at. */
  children?: ReactNode;
}

/** Money as paper: a line for each part, and what they come to. */
export const PaperSlip = ({ title, lines, total, currency, children }: SlipProps) => {
  const [about, setAbout] = useState<string | null>(null);
  const explained = (text: string, look: string, content: ReactNode) => {
    const explain = () => setAbout(text);
    return (
      <button
        type="button"
        onPointerEnter={explain}
        onFocus={explain}
        onClick={explain}
        className={`receipt-line w-full text-left ${look}`}
      >
        {content}
      </button>
    );
  };
  const wrap = ({ about: text }: SlipLine, look: string, content: ReactNode) =>
    text === undefined ? <span className={look}>{content}</span> : explained(text, look, content);
  return (
    <div className="receipt">
      <div className="receipt-paper px-6 pt-7 pb-9">
        <p className="display text-2xl">{title}</p>
        <ul className="figures mt-5 text-[1.0625rem]">
          {lines.map((line) => (
            <li key={line.key}>
              {wrap(
                line,
                'flex min-h-11 items-baseline gap-2 py-2.5',
                <>
                  <span className="min-w-0 break-words">{line.name}</span>
                  <span aria-hidden className="receipt-dots grow" />
                  <span className="font-bold">
                    {line.minor === undefined ? (
                      <Strokes w="6ch" />
                    ) : (
                      formatMoney(line.minor, currency)
                    )}
                  </span>
                </>,
              )}
            </li>
          ))}
          <li className="mt-3 border-t-2 border-dashed border-current pt-3">
            {wrap(
              total,
              'block py-1.5',
              <>
                <span className="block font-bold">{total.name}</span>
                <span className="mt-1.5 block">
                  {total.minor === undefined ? (
                    <span className="display block text-[4.5rem]">
                      <Strokes w="3em" />
                    </span>
                  ) : (
                    <Amount minor={total.minor} currency={currency} max={4.5} />
                  )}
                </span>
              </>,
            )}
          </li>
        </ul>
        {total.about === undefined ? (
          <div className="mt-4 text-[0.9375rem] leading-snug">{children}</div>
        ) : (
          <output className="mt-4 block min-h-[4.2em] text-[0.9375rem] leading-snug">
            {about ?? total.about}
          </output>
        )}
      </div>
    </div>
  );
};

/** What was sold, what was taken from it, and what is left. */
export const ReceiptPaper = ({ receipt, title }: { receipt: Receipt; title: string }) => {
  // Minus nothing is nothing
  const lines = LINES.map(({ sign, ...line }) => ({
    ...line,
    minor: receipt[line.key] === 0 ? 0 : sign * receipt[line.key],
  }));
  return (
    <PaperSlip
      title={title}
      lines={lines}
      total={{ key: 'yoursMinor', name: 'Yours', minor: receipt.yoursMinor, about: YOURS }}
      currency={receipt.currency}
    />
  );
};

/** The slip before the amounts are printed on it. */
export const BlankReceipt = ({ title }: { title: string }) => (
  <PaperSlip
    title={title}
    lines={LINES.map(({ key, name }) => ({ key, name, about: '' }))}
    total={{ key: 'yoursMinor', name: 'Yours', about: YOURS }}
    currency=""
  />
);
