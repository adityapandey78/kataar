import { RequestMethod } from '@nestjs/common';
import { HTTP_CODE_METADATA, METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants.js';
import { HTTP_METHOD, WEBHOOK_RETRY_DAYS } from '@kataar/shared';
import { ID, type Route, ROUTES } from '@/openapi/routes.js';
import { csv, namedSchemas, nothing } from '@/openapi/schema.js';
import { problem, webhookMessage } from '@/openapi/schemas.js';

type Controller = Route['controller'];

const metadata = <T>(key: string, of: object): T => Reflect.getMetadata(key, of) as T;
const handlerOf = (controller: Controller, handler: string): object =>
  (controller.prototype as Record<string, object>)[handler]!;

/** Where Nest serves a controller's method, such as `GET /v1/orders/{id}`. Null for a method that is not a route. */
export const addressOf = (
  controller: Controller,
  name: string,
): { method: string; path: string } | null => {
  const handler = handlerOf(controller, name);
  if (typeof handler !== 'function') {
    return null;
  }
  const method = metadata<RequestMethod | undefined>(METHOD_METADATA, handler);
  if (method === undefined) {
    return null;
  }
  const parts = [
    metadata<string>(PATH_METADATA, controller),
    metadata<string>(PATH_METADATA, handler),
  ]
    .flatMap((path) => path.split('/'))
    .filter(Boolean);
  return {
    method: RequestMethod[method]!,
    path: `/${parts.map((part) => part.replace(/^:(.+)/, '{$1}')).join('/')}`,
  };
};

interface ObjectJson {
  properties: Record<string, Record<string, unknown>>;
  required: string[];
}

const operation = (route: Route) => {
  const { method, path } = addressOf(route.controller, route.handler)!;
  const { properties, required } = (route.query?.schema.json ?? {
    properties: {},
    required: [],
  }) as unknown as ObjectJson;
  const query = [
    ...Object.entries(properties).map(([name, { description, ...schema }]) => ({
      name,
      in: 'query',
      required: required.includes(name),
      ...(description ? { description } : {}),
      schema,
    })),
    ...(route.queryIds ?? []).map((name) => ({ name, in: 'query', required: true, schema: ID })),
  ];
  const inPath = [...path.matchAll(/\{(\w+)\}/g)].map(([, name]) => ({
    name,
    in: 'path',
    required: true,
    schema: ID,
  }));
  const changes = method !== HTTP_METHOD.GET;
  const status =
    metadata<number | undefined>(HTTP_CODE_METADATA, handlerOf(route.controller, route.handler)) ??
    (method === HTTP_METHOD.POST ? 201 : 200);
  const answer = {
    description: route.summary,
    ...(route.answer !== nothing && {
      content: {
        [route.answer === csv ? 'text/csv' : 'application/json']: { schema: route.answer.json },
      },
    }),
  };
  return {
    path,
    method: method.toLowerCase(),
    operation: {
      operationId: route.name,
      tags: [route.name.split('.')[0]],
      summary: route.summary,
      ...(route.description && { description: route.description }),
      parameters: [
        ...inPath,
        ...query,
        ...(changes ? [{ $ref: '#/components/parameters/IdempotencyKey' }] : []),
      ],
      ...(route.body && {
        requestBody: {
          required: !route.bodyIsOptional,
          content: { 'application/json': { schema: route.body.schema.json } },
        },
      }),
      responses: {
        [status]: answer,
        ...(route.alsoStatus && { [route.alsoStatus]: answer }),
        default: { $ref: '#/components/responses/Problem' },
      },
    },
  };
};

const paths = (): Record<string, Record<string, unknown>> => {
  const found: Record<string, Record<string, unknown>> = {};
  for (const route of ROUTES) {
    const { path, method, operation: described } = operation(route);
    found[path] = { ...found[path], [method]: described };
  }
  return found;
};

/** The public API in OpenAPI 3.1. The SDK and the page at /docs are made from it. */
export const OPENAPI_DOCUMENT = {
  openapi: '3.1.0',
  info: {
    title: 'Kataar API',
    version: '1',
    description:
      'Sell tickets from your own software. Every route needs an API key, which an owner or admin makes under Settings, Developers.',
  },
  security: [{ apiKey: [] }],
  paths: paths(),
  webhooks: {
    booking: {
      post: {
        operationId: 'webhooks.booking',
        summary: 'A booking was confirmed or cancelled',
        description: `Sent to the addresses under Settings, Developers, and signed as described on standardwebhooks.com. Answer with any 2xx status within ten seconds, or it is sent again for ${WEBHOOK_RETRY_DAYS} days.`,
        requestBody: {
          required: true,
          content: { 'application/json': { schema: webhookMessage.json } },
        },
        responses: { '2XX': { description: 'Received' } },
      },
    },
  },
  components: {
    securitySchemes: { apiKey: { type: 'http', scheme: 'bearer' } },
    parameters: {
      IdempotencyKey: {
        name: 'Idempotency-Key',
        in: 'header',
        required: false,
        description:
          'Any text of up to 255 characters. Sent again with the same key within 24 hours, a request does nothing twice: it gets the first answer. While the first is still running that is 409 `idempotency.in_progress`: ask again.',
        schema: { type: 'string', minLength: 1, maxLength: 255 },
      },
    },
    responses: {
      Problem: {
        description: 'Refused, and why',
        content: { 'application/json': { schema: problem.json } },
      },
    },
    schemas: namedSchemas(),
  },
};
