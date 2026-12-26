import { capitalize } from '@/common/helpers/format';
import { GUIDE } from '@/modules/docs/constants/guide';
import { getCallAnchor } from '@/modules/docs/helpers/reference';
import type { ApiCall } from '@/modules/docs/types/helpers';

const LINK_CLASS = 'block py-1.5 leading-snug text-mute hover:text-ink';

export const DocsNavigation = ({ groups }: { groups: [string, ApiCall[]][] }) => (
  <nav
    aria-label="On this page"
    className="top-8 mb-12 self-start max-lg:hidden lg:sticky lg:max-h-[calc(100dvh-4rem)] lg:overflow-y-auto"
  >
    <ul className="mb-6">
      {Object.entries(GUIDE).map(([id, name]) => (
        <li key={id}>
          <a href={`#${id}`} className={LINK_CLASS}>
            {name}
          </a>
        </li>
      ))}
    </ul>
    {groups.map(([group, calls]) => (
      <div key={group} className="mb-6">
        <p className="font-bold">{capitalize(group)}</p>
        <ul>
          {calls.map(({ operationId, summary }) => (
            <li key={operationId}>
              <a href={`#${getCallAnchor(operationId)}`} className={`${LINK_CLASS} leading-tight`}>
                {summary}
              </a>
            </li>
          ))}
        </ul>
      </div>
    ))}
  </nav>
);
