import type { BatchLine } from '@/common/helpers/batch-words';

interface Props {
  label: string;
  lines: (BatchLine & { /** More about it, on a line of its own. */ detail?: string })[];
}

/** The batches of one ticket, one after the other, with the one that sells now standing out. */
export const BatchList = ({ label, lines }: Props) => (
  <ol aria-label={label} className="divide-y divide-line">
    {lines.map(({ id, name, price, state, is, detail }) => (
      <li
        key={id}
        aria-current={is === 'open' || undefined}
        className={`flex items-baseline justify-between gap-5 py-3.5 ${is === 'over' ? 'text-mute' : ''}`}
      >
        <span className="min-w-0">
          <span className="block font-bold break-words">{name}</span>
          {[state, detail].filter(Boolean).map((words) => (
            <span
              key={words}
              className={`figures block text-[0.9375rem] leading-snug ${is === 'ahead' ? 'text-mute' : ''}`}
            >
              {words}
            </span>
          ))}
        </span>
        <span
          className={`figures shrink-0 text-lg font-bold ${is === 'over' ? 'line-through' : ''}`}
        >
          {price}
        </span>
      </li>
    ))}
  </ol>
);
