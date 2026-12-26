import { Fields } from '@/modules/docs/components/fields';
import { PARAMETER_PLACE } from '@/modules/docs/constants/openapi';
import {
  describeType,
  getCallAnchor,
  getFirstSchema,
  listFields,
} from '@/modules/docs/helpers/reference';
import type { Parameter, Schema } from '@/modules/docs/types/docs';
import type { ApiCall, FieldInfo } from '@/modules/docs/types/helpers';

export const CallSection = ({
  call,
  schemas,
}: {
  call: ApiCall;
  schemas: Record<string, Schema>;
}) => {
  const { method, path, summary, description, parameters = [], requestBody, responses } = call;
  const body = getFirstSchema(requestBody?.content);
  const [status, response] = Object.entries(responses).find(([code]) => code.startsWith('2')) ?? [];
  const answer = getFirstSchema(response?.content);
  const anchor = getCallAnchor(call.operationId);
  return (
    <section
      id={anchor}
      aria-labelledby={`${anchor}-title`}
      className="scroll-mt-8 border-t-2 border-line pt-6 pb-4"
    >
      <h3 id={`${anchor}-title`} className="text-xl font-bold">
        {summary}
      </h3>
      <p className="mt-2 font-mono text-[0.9375rem] [overflow-wrap:anywhere]">
        <strong>{method}</strong> {path}
      </p>
      {description && (
        <p className="mt-3 mb-4 max-w-[42rem] text-mute">{renderCodeMarks(description)}</p>
      )}
      <div className="mt-4">
        <Fields title="In the address" fields={listQueryFields(parameters, schemas)} />
        {body && <Fields title="Body" fields={listFields(body, schemas)} />}
        {answer && <Fields title={`Answer, ${status}`} fields={listFields(answer, schemas)} />}
      </div>
    </section>
  );
};

const listQueryFields = (parameters: Parameter[], schemas: Record<string, Schema>): FieldInfo[] =>
  parameters
    .filter((parameter) => parameter.in === PARAMETER_PLACE.QUERY)
    .map(({ name, required, schema, description }) => ({
      name,
      type: describeType(schema, schemas),
      required,
      ...(description && { description }),
      nestedFields: [],
    }));

/** The descriptions are Markdown, of which they use only code marks. */
const renderCodeMarks = (text: string) =>
  text.split('`').map((part, index) => (index % 2 === 1 ? <code key={index}>{part}</code> : part));
