import { type ReactNode, useId } from 'react';
import { Strokes } from '@/common/components/strokes';

/** Part of an organizer's page: a title, then rows straight on the ground, as the store sets its shelves. */
export const Panel = ({
  title,
  icon,
  help,
  aside,
  children,
}: {
  title: string;
  icon?: ReactNode;
  /** A `Help`, for a title that needs a sentence. */ help?: ReactNode;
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

/** One line of a panel. Whatever can be done about it sits at its end. */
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

/** Never the same length twice in a row, as names are not. */
const WIDTHS = [
  ['17ch', '24ch'],
  ['11ch', '19ch'],
  ['21ch', '28ch'],
  ['14ch', '22ch'],
] as const;

/** The place of rows that are on their way. */
export const RowsBlank = ({ rows }: { rows: number }) => (
  <Rows>
    {Array.from({ length: rows }, (_, row) => {
      const [title, detail] = WIDTHS[row % WIDTHS.length]!;
      return <Row key={row} title={<Strokes w={title} />} detail={<Strokes w={detail} />} />;
    })}
  </Rows>
);

/** A panel with nothing in it. Words only, because it stands beside panels that have something. */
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

/** Fields that are on their way: a label each, over an empty box. */
export const FieldsBlank = ({ fields }: { fields: number }) => (
  <div className="grid gap-6">
    {Array.from({ length: fields }, (_, field) => (
      <div key={field}>
        <p className="mb-1.5 font-semibold">
          <Strokes w={WIDTHS[field % WIDTHS.length]![0]} />
        </p>
        <div className="field" />
      </div>
    ))}
  </div>
);
