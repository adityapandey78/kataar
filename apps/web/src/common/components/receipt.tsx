'use client';
import { useState } from 'react';
import { Amount } from '@/common/components/amount';
import { formatMoney } from '@/common/helpers/format';
import type { Receipt } from '@/common/services/sales';

const LINES = [
  { key: 'salesMinor', name: 'Tickets sold', sign: 1, about: 'Every ticket paid for through Kataar, refunded ones included.' },
  { key: 'refundedMinor', name: 'Refunded', sign: -1, about: 'Paid orders your team gave back to the buyer.' },
  { key: 'feeMinor', name: "Kataar's fee", sign: -1, about: 'What Kataar charges on each paid ticket. A refund brings it back to you.' },
  { key: 'gstMinor', name: 'GST on the fee', sign: -1, about: "The tax on Kataar's fee, which we pass on to the government." },
] as const;
const YOURS = 'What is left of your ticket sales, and belongs to you.';

/** Money as a paper receipt. Pointing at a line, or moving the keyboard to it, says what it is. */
export function ReceiptPaper({ receipt, title }: { receipt: Receipt; title: string }) {
  const [about, setAbout] = useState(YOURS);
  const explain = (text: string) => ({ onPointerEnter: () => setAbout(text), onFocus: () => setAbout(text), onClick: () => setAbout(text) });
  const { currency } = receipt;
  return (
    <div className="receipt">
      <div className="receipt-paper px-6 pt-7 pb-9">
        <p className="display text-2xl">{title}</p>
        <ul className="figures mt-5 text-[1.0625rem]">
          {LINES.map(({ key, name, sign, about: text }) => (
            <li key={key}>
              <button type="button" {...explain(text)} className="receipt-line flex min-h-11 w-full items-baseline gap-2 py-2.5 text-left">
                <span>{name}</span>
                <span aria-hidden className="receipt-dots grow" />
                {/* Minus nothing is nothing */}
                <span className="font-bold">{formatMoney(receipt[key] === 0 ? 0 : sign * receipt[key], currency)}</span>
              </button>
            </li>
          ))}
          <li className="mt-3 border-t-2 border-dashed border-current pt-3">
            <button type="button" {...explain(YOURS)} className="receipt-line w-full py-1.5 text-left">
              <span className="block font-bold">Yours</span>
              <span className="mt-1.5 block">
                <Amount minor={receipt.yoursMinor} currency={currency} max={4.5} />
              </span>
            </button>
          </li>
        </ul>
        <output className="mt-4 block min-h-[4.2em] text-[0.9375rem] leading-snug">{about}</output>
      </div>
    </div>
  );
}
