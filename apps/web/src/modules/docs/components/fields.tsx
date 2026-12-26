import type { FieldInfo } from '@/modules/docs/types/helpers';

export const Fields = ({ title, fields }: { title: string; fields: FieldInfo[] }) => {
  if (fields.length === 0) {
    return null;
  }
  return (
    <details className="border-t border-line">
      <summary className="min-h-12 cursor-pointer py-3 font-semibold">{title}</summary>
      <FieldList fields={fields} />
    </details>
  );
};

const FieldList = ({ fields }: { fields: FieldInfo[] }) => (
  <ul className="mb-4 border-l-2 border-line pl-4">
    {fields.map(({ name, type, required, description, nestedFields }) => (
      <li key={name} className="py-1.5">
        <p className="[overflow-wrap:anywhere]">
          <code className="font-mono font-bold">{name}</code>{' '}
          <span className="text-mute">{type}</span>
          {!required && <span className="text-mute">, optional</span>}
        </p>
        {description && <p className="text-[0.9375rem] text-mute">{description}</p>}
        {nestedFields.length > 0 && <FieldList fields={nestedFields} />}
      </li>
    ))}
  </ul>
);
