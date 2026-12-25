import { WEBHOOK_RETRY_DAYS } from '@kataar/shared';
import { TextLink } from '@/common/components/text-link';
import { ROUTE } from '@/common/constants/routes';
import { CallSection } from '@/modules/docs/components/call-section';
import { Code } from '@/modules/docs/components/code';
import { Fields } from '@/modules/docs/components/fields';
import { anchorOf, fieldLines, groupCalls, schemaIn } from '@/modules/docs/helpers/reference';
import type { ApiDocument } from '@/modules/docs/types/docs';

const START = [
  { id: 'start', name: 'Start' },
  { id: 'errors', name: 'Errors' },
  { id: 'twice', name: 'Never twice' },
  { id: 'lists', name: 'Lists, money and time' },
  { id: 'webhooks', name: 'Webhooks' },
];
const HEADING = 'mb-3 text-3xl font-bold tracking-[-0.02em]';
const LINK = 'block py-1.5 leading-snug text-mute hover:text-ink';

const capital = (word: string) => word[0]!.toUpperCase() + word.slice(1);

/** The public API: how to start, then every call, from the description the API itself gives. */
export const DocsPage = ({ document, apiUrl }: { document: ApiDocument; apiUrl: string }) => {
  const groups = groupCalls(document);
  const { schemas } = document.components;
  const webhook = document.webhooks.booking.post;
  const message = schemaIn(webhook.requestBody?.content);
  const problem = schemas.Problem;
  return (
    <div className="mx-auto max-w-[84rem] px-5 pt-24 lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-16 lg:px-10 lg:pt-32">
      <nav
        aria-label="On this page"
        className="top-8 mb-12 self-start max-lg:hidden lg:sticky lg:max-h-[calc(100dvh-4rem)] lg:overflow-y-auto"
      >
        <ul className="mb-6">
          {START.map(({ id, name }) => (
            <li key={id}>
              <a href={`#${id}`} className={LINK}>
                {name}
              </a>
            </li>
          ))}
        </ul>
        {groups.map(([group, calls]) => (
          <div key={group} className="mb-6">
            <p className="font-bold">{capital(group)}</p>
            <ul>
              {calls.map(({ operationId, summary }) => (
                <li key={operationId}>
                  <a href={`#${anchorOf(operationId)}`} className={`${LINK} leading-tight`}>
                    {summary}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <div className="min-w-0 [&_p]:max-w-[42rem]">
        <h1 className="display text-[clamp(3rem,14vw,4rem)] lg:text-[5rem]">Kataar API</h1>
        <p className="mt-5 text-xl text-mute">
          Sell tickets from your own software: a till, a website or a partner. Everything here works
          on your organization and on nobody else&apos;s.
        </p>

        <section id="start" className="mt-14 scroll-mt-8">
          <h2 className={HEADING}>Start</h2>
          <p>
            An owner or admin makes an API key under{' '}
            <TextLink href={ROUTE.DEVELOPERS}>Settings, Developers</TextLink>. Send it with every
            request. Keep it on a server: whoever has it can sell and refund for you.
          </p>
          <Code label="A first request">{`curl ${apiUrl}/v1/events \\
  -H "Authorization: Bearer $KATAAR_API_KEY"`}</Code>
          <p>
            A sale has two steps. Hold the seats, which nobody else can take while you do the rest.
            Then confirm the hold when you took the money yourself, or start a checkout to have
            Kataar take it.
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
        </section>

        <section id="errors" className="mt-14 scroll-mt-8">
          <h2 className={HEADING}>Errors</h2>
          <p>
            A 4xx status is a refusal. The answer says why, and when a rule was broken it has a code
            that does not change, such as hold.sold_out. Decide by the code, not by the message.
          </p>
          <p className="mt-3">
            429 means too many requests: wait for as many seconds as the Retry-After header says.
            After a 5xx status, or no answer at all, you cannot know whether it worked: send the
            same request again with the same key, as below.
          </p>
          {problem && (
            <div className="mt-4">
              <Fields title="What an error holds" lines={fieldLines(problem, schemas)} />
            </div>
          )}
        </section>

        <section id="twice" className="mt-14 scroll-mt-8">
          <h2 className={HEADING}>Never twice</h2>
          <p>
            When an answer gets lost you cannot know whether the tickets were sold. So give every
            change a key of your own in the Idempotency-Key header, such as your sale number. Sent
            again with the same key within 24 hours, it does nothing new and gets the first answer.
            If the first is still running you get 409 with the code idempotency.in_progress: ask
            again a moment later.
          </p>
        </section>

        <section id="lists" className="mt-14 scroll-mt-8">
          <h2 className={HEADING}>Lists, money and time</h2>
          <p>
            Long lists come in pages of 50. Send nextCursor back as cursor for the next one, until
            it is null.
          </p>
          <p className="mt-3">
            Money is a whole number in the smallest unit of its currency: 250000 is ₹2,500. Times
            are ISO 8601.
          </p>
        </section>

        <section id="webhooks" className="mt-14 scroll-mt-8">
          <h2 className={HEADING}>Webhooks</h2>
          <p>
            Add an address under <TextLink href={ROUTE.DEVELOPERS}>Settings, Developers</TextLink>,
            and we post to it the moment something is booked or cancelled. Answer with any 2xx
            status within ten seconds. Otherwise we try again, for {WEBHOOK_RETRY_DAYS} days.
          </p>
          <p className="mt-3">
            Messages can arrive twice or in another order, so remember the id of each one.
          </p>
          {message && (
            <div className="mt-4">
              <Fields title="What a message holds" lines={fieldLines(message, schemas)} />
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
          <Code label="Checking a signature">{`const { 'webhook-id': id, 'webhook-timestamp': time, 'webhook-signature': signatures } = request.headers;
const key = Buffer.from(secret.replace('whsec_', ''), 'base64');
const expected = createHmac('sha256', key).update(\`\${id}.\${time}.\${rawBody}\`).digest();

const signed = signatures.split(' ').some((signature) => {
  const given = Buffer.from(signature.replace('v1,', ''), 'base64');
  return given.length === expected.length && timingSafeEqual(given, expected);
});
const recent = Math.abs(Date.now() / 1000 - Number(time)) < 300;
if (!signed || !recent) return response.status(400).end();`}</Code>
        </section>

        {groups.map(([group, calls]) => (
          <section key={group} aria-labelledby={`group-${group}`} className="mt-20">
            <h2 id={`group-${group}`} className="display mb-8 text-5xl">
              {capital(group)}
            </h2>
            {calls.map((call) => (
              <CallSection key={call.operationId} call={call} named={schemas} />
            ))}
          </section>
        ))}
      </div>
    </div>
  );
};
