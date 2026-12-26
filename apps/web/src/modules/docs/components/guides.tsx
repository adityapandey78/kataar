import type { ReactNode } from 'react';
import { WEBHOOK_RETRY_DAYS } from '@kataar/shared';
import { TextLink } from '@/common/components/text-link';
import { ROUTE } from '@/common/constants/routes';
import { Code } from '@/modules/docs/components/code';
import { Fields } from '@/modules/docs/components/fields';
import { GUIDE, type GuideId } from '@/modules/docs/constants/guide';
import type { FieldInfo } from '@/modules/docs/types/helpers';

const Guide = ({ id, children }: { id: GuideId; children: ReactNode }) => (
  <section id={id} className="mt-14 scroll-mt-8">
    <h2 className="mb-3 text-3xl font-bold tracking-[-0.02em]">{GUIDE[id]}</h2>
    {children}
  </section>
);

export const StartGuide = ({ apiUrl }: { apiUrl: string }) => (
  <Guide id="start">
    <p>
      An owner or admin makes an API key under{' '}
      <TextLink href={ROUTE.DEVELOPERS}>Settings, Developers</TextLink>. Send it with every request.
      Keep it on a server: whoever has it can sell and refund for you.
    </p>
    <Code label="A first request">{`curl ${apiUrl}/v1/events \\
  -H "Authorization: Bearer $KATAAR_API_KEY"`}</Code>
    <p>
      A sale has two steps. Hold the seats, which nobody else can take while you do the rest. Then
      confirm the hold when you took the money yourself, or start a checkout to have Kataar take it.
    </p>
    <Code label="Holding two standing places">{`curl ${apiUrl}/v1/events/$EVENT_ID/holds \\
  -H "Authorization: Bearer $KATAAR_API_KEY" \\
  -H "Idempotency-Key: till-7-sale-1042" \\
  -H "Content-Type: application/json" \\
  -d '{ "generalAdmission": [{ "sectionId": "'$SECTION_ID'", "quantity": 2 }] }'`}</Code>
    <p>
      The whole description is also there{' '}
      <a
        href={`${apiUrl}/v1/openapi.json`}
        className="font-semibold underline decoration-2 underline-offset-4"
      >
        as OpenAPI 3.1
      </a>
      , for tools that read it.
    </p>
  </Guide>
);

export const ErrorsGuide = ({ problemFields }: { problemFields: FieldInfo[] | null }) => (
  <Guide id="errors">
    <p>
      A 4xx status is a refusal. The answer says why, and when a rule was broken it has a code that
      does not change, such as hold.sold_out. Decide by the code, not by the message.
    </p>
    <p className="mt-3">
      429 means too many requests: wait for as many seconds as the Retry-After header says. After a
      5xx status, or no answer at all, you cannot know whether it worked: send the same request
      again with the same key, as below.
    </p>
    {problemFields && (
      <div className="mt-4">
        <Fields title="What an error holds" fields={problemFields} />
      </div>
    )}
  </Guide>
);

export const NeverTwiceGuide = () => (
  <Guide id="twice">
    <p>
      When an answer gets lost you cannot know whether the tickets were sold. So give every change a
      key of your own in the Idempotency-Key header, such as your sale number. Sent again with the
      same key within 24 hours, it does nothing new and gets the first answer. If the first is still
      running you get 409 with the code idempotency.in_progress: ask again a moment later.
    </p>
  </Guide>
);

export const ListsGuide = () => (
  <Guide id="lists">
    <p>
      Long lists come in pages of 50. Send nextCursor back as cursor for the next one, until it is
      null.
    </p>
    <p className="mt-3">
      Money is a whole number in the smallest unit of its currency: 250000 is ₹2,500. Times are ISO
      8601.
    </p>
  </Guide>
);

const CHECK_SIGNATURE_CODE = `const { 'webhook-id': id, 'webhook-timestamp': time, 'webhook-signature': signatures } = request.headers;
const key = Buffer.from(secret.replace('whsec_', ''), 'base64');
const expected = createHmac('sha256', key).update(\`\${id}.\${time}.\${rawBody}\`).digest();

const signed = signatures.split(' ').some((signature) => {
  const given = Buffer.from(signature.replace('v1,', ''), 'base64');
  return given.length === expected.length && timingSafeEqual(given, expected);
});
const recent = Math.abs(Date.now() / 1000 - Number(time)) < 300;
if (!signed || !recent) return response.status(400).end();`;

export const WebhooksGuide = ({ messageFields }: { messageFields: FieldInfo[] | null }) => (
  <Guide id="webhooks">
    <p>
      Add an address under <TextLink href={ROUTE.DEVELOPERS}>Settings, Developers</TextLink>, and we
      post to it the moment something is booked or cancelled. Answer with any 2xx status within ten
      seconds. Otherwise we try again, for {WEBHOOK_RETRY_DAYS} days.
    </p>
    <p className="mt-3">
      Messages can arrive twice or in another order, so remember the id of each one.
    </p>
    {messageFields && (
      <div className="mt-4">
        <Fields title="What a message holds" fields={messageFields} />
      </div>
    )}
    <p className="mt-6">
      Check the signature before you believe a message. It follows{' '}
      <a
        href="https://www.standardwebhooks.com"
        className="font-semibold underline decoration-2 underline-offset-4"
      >
        Standard Webhooks
      </a>
      , which has ready-made checks for most languages. By hand, in Node:
    </p>
    <Code label="Checking a signature">{CHECK_SIGNATURE_CODE}</Code>
  </Guide>
);
