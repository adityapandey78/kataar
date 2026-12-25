import { Fields } from '@/modules/docs/components/fields';
import { PARAMETER_PLACE } from '@/modules/docs/constants/openapi';
import { anchorOf, fieldLines, schemaIn, typeInWords } from '@/modules/docs/helpers/reference';
import type { Schema } from '@/modules/docs/types/docs';
import type { Call, FieldLine } from '@/modules/docs/types/helpers';

/** One call: what it is for, what it takes and what it answers. */
export const CallSection = ({ call, named }: { call: Call; named: Record<string, Schema> }) => {
  const {
    operationId,
    method,
    path,
    summary,
    description,
    parameters = [],
    requestBody,
    responses,
  } = call;
  const asked: FieldLine[] = parameters.flatMap(
    ({ name, in: place, required, schema, description: about }) =>
      place === PARAMETER_PLACE.QUERY
        ? [
            {
              name,
              type: typeInWords(schema, named),
              required,
              ...(about && { description: about }),
              inside: [],
            },
          ]
        : [],
  );
  const body = schemaIn(requestBody?.content);
  const [status, answered] = Object.entries(responses).find(([code]) => code.startsWith('2')) ?? [];
  const answer = schemaIn(answered?.content);
  return (
    <section
      id={anchorOf(operationId)}
      aria-labelledby={`${anchorOf(operationId)}-title`}
      className="scroll-mt-8 border-t-2 border-line pt-6 pb-4"
    >
      <h3 id={`${anchorOf(operationId)}-title`} className="text-xl font-bold">
        {summary}
      </h3>
      <p className="mt-2 font-mono text-[0.9375rem] [overflow-wrap:anywhere]">
        <strong>{method}</strong> {path}
      </p>
      {description && (
        <p className="mt-3 mb-4 max-w-[42rem] text-mute">{withoutMarks(description)}</p>
      )}
      <div className="mt-4">
        <Fields title="In the address" lines={asked} />
        {body && <Fields title="Body" lines={fieldLines(body, named)} />}
        {answer && <Fields title={`Answer, ${status}`} lines={fieldLines(answer, named)} />}
      </div>
    </section>
  );
};

/** The descriptions are Markdown, of which they use only code marks. */
const withoutMarks = (text: string) =>
  text.split('`').map((part, i) => (i % 2 === 1 ? <code key={i}>{part}</code> : part));
