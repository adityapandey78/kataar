import { capitalize } from '@/common/helpers/format';
import { CallSection } from '@/modules/docs/components/call-section';
import { DocsNavigation } from '@/modules/docs/components/docs-navigation';
import {
  ErrorsGuide,
  ListsGuide,
  NeverTwiceGuide,
  StartGuide,
  WebhooksGuide,
} from '@/modules/docs/components/guides';
import { getFirstSchema, groupCalls, listFields } from '@/modules/docs/helpers/reference';
import type { ApiDocument } from '@/modules/docs/types/docs';

export const DocsPage = ({ document, apiUrl }: { document: ApiDocument; apiUrl: string }) => {
  const groups = groupCalls(document);
  const { schemas } = document.components;
  const message = getFirstSchema(document.webhooks.booking.post.requestBody?.content);
  return (
    <div className="mx-auto max-w-[84rem] px-5 pt-24 lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-16 lg:px-10 lg:pt-32">
      <DocsNavigation groups={groups} />

      <div className="min-w-0 [&_p]:max-w-[42rem]">
        <h1 className="display text-[clamp(3rem,14vw,4rem)] lg:text-[5rem]">Kataar API</h1>
        <p className="mt-5 text-xl text-mute">
          Sell tickets from your own software: a till, a website or a partner. Everything here works
          on your organization and on nobody else&apos;s.
        </p>
        <StartGuide apiUrl={apiUrl} />
        <ErrorsGuide
          problemFields={schemas.Problem ? listFields(schemas.Problem, schemas) : null}
        />
        <NeverTwiceGuide />
        <ListsGuide />
        <WebhooksGuide messageFields={message && listFields(message, schemas)} />

        {groups.map(([group, calls]) => (
          <section key={group} aria-labelledby={`group-${group}`} className="mt-20">
            <h2 id={`group-${group}`} className="display mb-8 text-5xl">
              {capitalize(group)}
            </h2>
            {calls.map((call) => (
              <CallSection key={call.operationId} call={call} schemas={schemas} />
            ))}
          </section>
        ))}
      </div>
    </div>
  );
};
