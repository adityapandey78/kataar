'use client';
import { type ReactNode, useState } from 'react';
import { Amount } from '@/common/components/amount';
import { BlankText } from '@/common/components/blank-text';
import { formatMoney } from '@/common/helpers/format';
import type { ReceiptLine, ReceiptProps } from '@/common/types/components';
import type { Receipt } from '@/common/types/services';

const SALES_LINES = [
  {
    key: 'salesMinor',
    name: 'Tickets sold',
    sign: 1,
    explanation: 'Every ticket paid for through Kataar, refunded ones included.',
  },
  {
    key: 'refundedMinor',
    name: 'Refunded',
    sign: -1,
    explanation: 'Paid orders your team gave back to the buyer.',
  },
  {
    key: 'feeMinor',
    name: "Kataar's fee",
    sign: -1,
    explanation: 'What Kataar charges on each paid ticket. A refund brings it back to you.',
  },
  {
    key: 'gstMinor',
    name: 'GST on the fee',
    sign: -1,
    explanation: "The tax on Kataar's fee, which we pass on to the government.",
  },
] as const;
export const MONEY_EXPLANATIONS = {
  fee: SALES_LINES.find(({ key }) => key === 'feeMinor')!.explanation,
  gst: SALES_LINES.find(({ key }) => key === 'gstMinor')!.explanation,
};
const SALES_TOTAL: ReceiptLine = {
  key: 'yoursMinor',
  name: 'Yours',
  explanation: 'What is left of your ticket sales, and belongs to you.',
};

export const PaperSlip = ({ title, lines, total, currency, children }: ReceiptProps) => {
  const [explanation, setExplanation] = useState<string | null>(null);
  return (
    <div className="receipt">
      <div className="receipt-paper px-6 pt-7 pb-9">
        <p className="display text-2xl">{title}</p>
        <ul className="figures mt-5 text-[1.0625rem]">
          {lines.map((line) => (
            <li key={line.key}>
              <SlipLine
                explanation={line.explanation}
                onExplain={setExplanation}
                className="flex min-h-11 items-baseline gap-2 py-2.5"
              >
                <span className="min-w-0 break-words">{line.name}</span>
                <span aria-hidden className="receipt-dots grow" />
                <span className="font-bold">
                  {line.amountMinor === undefined ? (
                    <BlankText width="6ch" />
                  ) : (
                    formatMoney(line.amountMinor, currency)
                  )}
                </span>
              </SlipLine>
            </li>
          ))}
          <li className="mt-3 border-t-2 border-dashed border-current pt-3">
            <SlipLine
              explanation={total.explanation}
              onExplain={setExplanation}
              className="block py-1.5"
            >
              <SlipTotal total={total} currency={currency} />
            </SlipLine>
          </li>
        </ul>
        {total.explanation === undefined ? (
          <div className="mt-4 text-[0.9375rem] leading-snug">{children}</div>
        ) : (
          <output className="mt-4 block min-h-[4.2em] text-[0.9375rem] leading-snug">
            {explanation ?? total.explanation}
          </output>
        )}
      </div>
    </div>
  );
};

const SlipLine = ({
  explanation,
  onExplain,
  className,
  children,
}: {
  explanation: string | undefined;
  onExplain(explanation: string): void;
  className: string;
  children: ReactNode;
}) => {
  if (explanation === undefined) {
    return <span className={className}>{children}</span>;
  }
  const explain = () => onExplain(explanation);
  return (
    <button
      type="button"
      onPointerEnter={explain}
      onFocus={explain}
      onClick={explain}
      className={`receipt-line w-full text-left ${className}`}
    >
      {children}
    </button>
  );
};

const SlipTotal = ({ total, currency }: { total: ReceiptLine; currency: string }) => (
  <>
    <span className="block font-bold">{total.name}</span>
    <span className="mt-1.5 block">
      {total.amountMinor === undefined ? (
        <span className="display block text-[4.5rem]">
          <BlankText width="3em" />
        </span>
      ) : (
        <Amount minor={total.amountMinor} currency={currency} max={4.5} />
      )}
    </span>
  </>
);

export const SalesReceipt = ({ receipt, title }: { receipt: Receipt; title: string }) => {
  const lines = SALES_LINES.map(({ sign, ...line }) => {
    const amount = receipt[line.key];
    // Minus nothing is nothing
    return { ...line, amountMinor: amount === 0 ? 0 : sign * amount };
  });
  return (
    <PaperSlip
      title={title}
      lines={lines}
      total={{ ...SALES_TOTAL, amountMinor: receipt.yoursMinor }}
      currency={receipt.currency}
    />
  );
};

export const BlankSalesReceipt = ({ title }: { title: string }) => (
  <PaperSlip
    title={title}
    lines={SALES_LINES.map(({ key, name }) => ({ key, name, explanation: '' }))}
    total={SALES_TOTAL}
    currency=""
  />
);
