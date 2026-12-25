import { readFileSync, writeFileSync } from 'node:fs';

/** The part of OpenAPI that Kataar's own description uses. */
interface Schema {
  $ref?: string;
  type?: string;
  description?: string;
  enum?: string[];
  anyOf?: Schema[];
  items?: Schema;
  properties?: Record<string, Schema>;
  additionalProperties?: Schema;
  required?: string[];
}
interface Parameter {
  $ref?: string;
  name: string;
  in: string;
  required: boolean;
  description?: string;
  schema: Schema;
}
interface Operation {
  operationId: string;
  summary: string;
  description?: string;
  parameters: Parameter[];
  requestBody?: { required: boolean; content: Record<string, { schema: Schema }> };
  responses: Record<string, { content?: Record<string, { schema: Schema }> }>;
}
interface Document {
  paths: Record<string, Record<string, Operation>>;
  components: { schemas: Record<string, Schema> };
}

const HEADER = '// Made by scripts/generate.ts from openapi.json. Change the API, not this file.\n';
const doc = (lines: (string | undefined)[], indent = ''): string => {
  const said = lines.filter(Boolean);
  if (said.length === 0) {
    return '';
  }
  return said.length === 1
    ? `${indent}/** ${said[0]} */\n`
    : `${indent}/**\n${said.map((line) => `${indent} * ${line}\n`).join('')}${indent} */\n`;
};
const capital = (word: string) => word[0]!.toUpperCase() + word.slice(1);

const typeOf = (schema: Schema, indent = ''): string => {
  if (schema.$ref) {
    return schema.$ref.split('/').at(-1)!;
  }
  if (schema.enum) {
    return schema.enum.map((value) => `'${value}'`).join(' | ');
  }
  if (schema.anyOf) {
    return schema.anyOf.map((one) => typeOf(one, indent)).join(' | ');
  }
  switch (schema.type) {
    case 'string':
    case 'boolean':
    case 'null':
      return schema.type;
    case 'integer':
    case 'number':
      return 'number';
    case 'array': {
      const item = typeOf(schema.items!, indent);
      return /^\w+$/.test(item) || item.startsWith('{') ? `${item}[]` : `(${item})[]`;
    }
    case 'object':
      return schema.additionalProperties
        ? `Record<string, ${typeOf(schema.additionalProperties, indent)}>`
        : fields(schema, indent);
    default:
      return 'unknown';
  }
};

const fields = ({ properties = {}, required = [] }: Schema, indent: string): string => {
  const inner = `${indent}  `;
  const lines = Object.entries(properties).map(
    ([name, field]) =>
      `${doc([field.description], inner)}${inner}${name}${required.includes(name) ? '' : '?'}: ${typeOf(field, inner)};\n`,
  );
  return `{\n${lines.join('')}${indent}}`;
};

const methodOf = (
  path: string,
  verb: string,
  { operationId, summary, description, parameters, requestBody, responses }: Operation,
): string => {
  const inPath = parameters.filter((parameter) => parameter.in === 'path');
  const inQuery = parameters.filter((parameter) => parameter.in === 'query');
  const body = requestBody?.content['application/json']?.schema;
  const takes = inPath.map(({ name }) => `${name}: string`);
  if (body) {
    takes.push(`body${requestBody?.required ? '' : '?'}: ${typeOf(body, '  ')}`);
  }
  if (inQuery.length > 0) {
    const query: Schema = {
      properties: Object.fromEntries(
        inQuery.map(({ name, schema, description: about }) => [
          name,
          { ...schema, ...(about && { description: about }) },
        ]),
      ),
      required: inQuery.filter(({ required }) => required).map(({ name }) => name),
    };
    takes.push(`query: ${fields(query, '  ')}${query.required!.length === 0 ? ' = {}' : ''}`);
  }
  takes.push('options?: RequestOptions');
  const content = Object.entries(responses).find(([status]) => status.startsWith('2'))?.[1].content;
  const answer = content ? typeOf(Object.values(content)[0]!.schema, '  ') : 'void';
  const address = path.replace(/\{(\w+)\}/g, (_, name: string) => `\${part(${name})}`);
  const sent = [body && 'body', inQuery.length > 0 && 'query', '...options']
    .filter(Boolean)
    .join(', ');
  return `${doc([`${summary}.`, description], '  ')}  ${operationId.split('.')[1]}(${takes.join(', ')}): Promise<${answer}> {
    return this.#client.request('${verb.toUpperCase()}', \`${address}\`, { ${sent} });
  }\n`;
};

/** The whole of `src/generated.ts`. */
export const generate = ({ paths, components }: Document): string => {
  const types = Object.entries(components.schemas).map(([name, schema]) => {
    const declared =
      schema.type === 'object'
        ? `interface ${name} ${fields(schema, '')}`
        : `type ${name} = ${typeOf(schema)};`;
    return `${doc([schema.description])}export ${declared}\n`;
  });
  const groups = new Map<string, string[]>();
  for (const [path, operations] of Object.entries(paths)) {
    for (const [verb, operation] of Object.entries(operations)) {
      const group = operation.operationId.split('.')[0]!;
      groups.set(group, [...(groups.get(group) ?? []), methodOf(path, verb, operation)]);
    }
  }
  const classes = [...groups].map(
    ([group, methods]) => `class ${capital(group)} {
  readonly #client: Client;
  constructor(client: Client) {
    this.#client = client;
  }

${methods.join('\n')}}\n`,
  );
  const kataar = `/** Your organization's side of Kataar. */
export class Kataar {
${[...groups.keys()].map((group) => `  readonly ${group}: ${capital(group)};\n`).join('')}
  constructor(options: KataarOptions) {
    const client = new Client(options);
${[...groups.keys()].map((group) => `    this.${group} = new ${capital(group)}(client);\n`).join('')}  }
}\n`;
  return [
    HEADER,
    "import { Client, type KataarOptions, part, type RequestOptions } from './client.ts';\n",
    ...types,
    ...classes,
    kataar,
  ].join('\n');
};

const at = (path: string) => new URL(path, import.meta.url);

if (import.meta.main) {
  writeFileSync(
    at('../src/generated.ts'),
    generate(JSON.parse(readFileSync(at('../openapi.json'), 'utf8')) as Document),
  );
}
