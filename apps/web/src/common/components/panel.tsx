import { type ReactNode, useId } from 'react';
import { BlankText } from '@/common/components/blank-text';

export const Panel = ({
  title,
  icon,
  help,
  aside,
  children,
}: {
  title: string;
  icon?: ReactNode;
  help?: ReactNode;
  aside?: ReactNode;
  children: ReactNode;
}) => {
  const id = useId();
  return (
    <section aria-labelledby={id} className="min-w-0">
      <div className="mb-3 flex items-baseline justify-between gap-4">
        <div className="flex items-center">
          {icon && <span className="mr-3">{icon}</span>}
          <h2 id={id} className="text-2xl font-bold tracking-[-0.02em]">
            {title}
          </h2>
          {help}
        </div>
        {aside && <div className="figures text-mute">{aside}</div>}
      </div>
      {children}
    </section>
  );
};

export const Rows = ({ children }: { children: ReactNode }) => {
  return <ul className="divide-y divide-line border-y border-line empty:hidden">{children}</ul>;
};

export const Row = ({
  title,
  detail,
  action,
}: {
  title: ReactNode;
  detail?: ReactNode;
  action?: ReactNode;
}) => {
  return (
    <li className="flex flex-wrap items-center gap-x-5 gap-y-1 py-3.5">
      <div className="min-w-0 grow basis-48">
        <p className="text-[1.0625rem] font-bold break-words">{title}</p>
        {detail && <p className="break-words text-mute">{detail}</p>}
      </div>
      {action && <div className="flex min-w-0 flex-wrap items-center gap-x-5">{action}</div>}
    </li>
  );
};

const WIDTHS = [
  ['17ch', '24ch'],
  ['11ch', '19ch'],
  ['21ch', '28ch'],
  ['14ch', '22ch'],
] as const;

export const BlankRows = ({ rows }: { rows: number }) => (
  <Rows>
    {Array.from({ length: rows }, (_, row) => {
      const [title, detail] = WIDTHS[row % WIDTHS.length]!;
      return (
        <Row key={row} title={<BlankText width={title} />} detail={<BlankText width={detail} />} />
      );
    })}
  </Rows>
);

export const NothingYet = ({
  title,
  children,
  action,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) => (
  <div className="border-t border-line pt-4">
    <h3 className="text-lg font-bold">{title}</h3>
    {children && <p className="max-w-xl text-mute">{children}</p>}
    {action && <div className="mt-2 flex flex-wrap items-center gap-x-7 gap-y-3">{action}</div>}
  </div>
);

export const BlankFields = ({ fields }: { fields: number }) => (
  <div className="grid gap-6">
    {Array.from({ length: fields }, (_, field) => (
      <div key={field}>
        <p className="mb-1.5 font-semibold">
          <BlankText width={WIDTHS[field % WIDTHS.length]![0]} />
        </p>
        <div className="field" />
      </div>
    ))}
  </div>
);
