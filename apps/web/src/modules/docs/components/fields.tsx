import type { FieldLine } from '@/modules/docs/helpers/reference';

/** Names, types and meanings. What is inside a field opens under it. */
export const Fields = ({ title, lines }: { title: string; lines: FieldLine[] }) => {
  if (lines.length === 0) {
    return null;
  }
  return (
    <details className="border-t border-line">
      <summary className="min-h-12 cursor-pointer py-3 font-semibold">{title}</summary>
      <Lines lines={lines} />
    </details>
  );
};

const Lines = ({ lines }: { lines: FieldLine[] }) => {
  return (
    <ul className="mb-4 border-l-2 border-line pl-4">
      {lines.map(({ name, type, required, description, inside }) => (
        <li key={name} className="py-1.5">
          <p className="[overflow-wrap:anywhere]">
            <code className="font-mono font-bold">{name}</code>{' '}
            <span className="text-mute">{type}</span>
            {!required && <span className="text-mute">, optional</span>}
          </p>
          {description && <p className="text-[0.9375rem] text-mute">{description}</p>}
          {inside.length > 0 && <Lines lines={inside} />}
        </li>
      ))}
    </ul>
  );
};
